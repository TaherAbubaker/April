-- April 0016 — Rock Paper Scissors, 4 in a Row, Dots and Boxes.
--
-- All three use the same match machinery as UNO and XO: a game invite, one row in game_matches with a
-- public state, a winner for the scoreboard. The server decides everything.
--
--   Rock Paper Scissors  best of three, first to two round wins. Picks are sealed in rps_picks (no client
--                        access) until both have picked; a drawn round is simply played again.
--   4 in a Row           7 columns x 6 rows. state.board is 42 characters, top row first, '.' 'r' 'y'.
--   Dots and Boxes       5x5 dots = 4x4 boxes. state.edges is 40 characters (0-19 horizontal lines, row by
--                        row, 4 per row; 20-39 vertical lines, row by row, 5 per row). Closing a box scores
--                        it and you go again.
-- XP per game is the same as XO: winner 28, loser 8, a draw 8 each (inside the nightly allowance).

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check check (game in ('uno', 'xo', 'rps', 'c4', 'dab'));

create table public.rps_picks (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  round    integer not null,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  pick     text not null check (pick in ('r', 'p', 's')),
  primary key (match_id, round, user_id)
);
alter table public.rps_picks enable row level security;
revoke all on public.rps_picks from public, anon, authenticated;

-- Shared finish: records the result and the XP for any of the simple games.
create or replace function public.game_finish(p_match uuid, p_winner uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.xo_finish(p_match, p_winner, p_state);
end;
$$;
revoke all on function public.game_finish(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.game_create_match(p_game text, p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_first uuid := case when random() < 0.5 then p_a else p_b end;
  v_other uuid := case when v_first = p_a then p_b else p_a end;
  v_state jsonb;
  v_turn  uuid := v_first;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  if p_game = 'rps' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'score', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'locked', '{}'::jsonb, 'rounds', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'c4' then
    v_state := jsonb_build_object('board', repeat('.', 42), 'marks', jsonb_build_object(v_first::text, 'r', v_other::text, 'y'), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'dab' then
    v_state := jsonb_build_object('edges', repeat('.', 40), 'boxes', repeat('.', 16), 'marks', jsonb_build_object(v_first::text, 'a', v_other::text, 'b'),
                                  'score', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'last', jsonb_build_object('kind', 'start'));
  else
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, p_game, p_a, p_b, v_turn, v_state) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.game_create_match(text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  r      public.requests;
  v_game text;
begin
  select * into r from public.requests where id = p_request for update;
  if not found or r.kind <> 'game_invite' or r.status <> 'pending' or r.expires_at <= now()
     or r.from_user = v_uid or not public.is_room_member(r.room_id) then
    raise exception 'request_closed' using errcode = 'P0001';
  end if;
  v_game := coalesce(r.payload ->> 'game', '');
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

-- A match of the given game that the caller is in and that is still open.
create or replace function public.game_open(p_match uuid, p_game text)
returns public.game_matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
  v_me uuid := (select auth.uid());
begin
  select * into m from public.game_matches where id = p_match and game = p_game for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  return m;
end;
$$;
revoke all on function public.game_open(uuid, text) from public, anon, authenticated;

-- Giving up hands the point to the other player (any of the simple games).
create or replace function public.game_resign(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  v_me uuid := (select auth.uid());
begin
  select * into m from public.game_matches where id = p_match and game in ('xo', 'rps', 'c4', 'dab') for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  perform public.game_finish(p_match, case when v_me = m.player_a then m.player_b else m.player_a end,
                             m.state || jsonb_build_object('last', jsonb_build_object('by', v_me, 'kind', 'resign')));
end;
$$;

-- ---------------------------------------------------------------------------
-- Rock Paper Scissors
-- ---------------------------------------------------------------------------
create or replace function public.rps_pick(p_match uuid, p_pick text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'rps');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_round integer := (m.state ->> 'round')::integer;
  v_mine  text;
  v_theirs text;
  v_win   uuid := null;
  v_state jsonb := m.state;
  v_score jsonb;
begin
  if p_pick not in ('r', 'p', 's') then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  if exists (select 1 from public.rps_picks where match_id = p_match and round = v_round and user_id = v_me) then
    raise exception 'already_picked' using errcode = 'P0001';
  end if;
  insert into public.rps_picks (match_id, round, user_id, pick) values (p_match, v_round, v_me, p_pick);
  select pick into v_theirs from public.rps_picks where match_id = p_match and round = v_round and user_id = v_opp;
  if v_theirs is null then
    update public.game_matches set state = state || jsonb_build_object('locked', coalesce(state -> 'locked', '{}'::jsonb) || jsonb_build_object(v_me::text, true)),
           seq = seq + 1, updated_at = now() where id = p_match;
    return;
  end if;

  v_mine := p_pick;
  if v_mine = v_theirs then
    v_win := null;
  elsif (v_mine = 'r' and v_theirs = 's') or (v_mine = 'p' and v_theirs = 'r') or (v_mine = 's' and v_theirs = 'p') then
    v_win := v_me;
  else
    v_win := v_opp;
  end if;

  v_score := v_state -> 'score';
  if v_win is not null then
    v_score := v_score || jsonb_build_object(v_win::text, (v_score ->> v_win::text)::integer + 1);
  end if;
  v_state := v_state || jsonb_build_object(
    'score', v_score,
    'locked', '{}'::jsonb,
    'rounds', (v_state -> 'rounds') || jsonb_build_array(jsonb_build_object('picks', jsonb_build_object(v_me::text, v_mine, v_opp::text, v_theirs), 'winner', v_win)),
    'round', v_round + 1,
    'last', jsonb_build_object('kind', 'round'));
  if v_win is not null and (v_score ->> v_win::text)::integer >= 2 then
    perform public.game_finish(p_match, v_win, v_state);
  else
    update public.game_matches set state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4 in a Row
-- ---------------------------------------------------------------------------
create or replace function public.c4_drop(p_match uuid, p_col integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'c4');
  v_me    uuid := (select auth.uid());
  v_board text := m.state ->> 'board';
  v_mark  text := m.state -> 'marks' ->> (select auth.uid())::text;
  v_row   integer := -1;
  r       integer;
  v_pos   integer;
  c       integer;
  dr      integer;
  dc      integer;
  k       integer;
  v_cells integer[];
  v_win   integer[] := null;
  v_state jsonb;
  v_next  uuid;
  c_dirs  constant integer[][] := array[[0,1],[1,0],[1,1],[1,-1]];
  d       integer;
  n       integer;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_col is null or p_col < 0 or p_col > 6 then raise exception 'bad_column' using errcode = 'P0001'; end if;
  for r in reverse 5 .. 0 loop
    if substr(v_board, r * 7 + p_col + 1, 1) = '.' then v_row := r; exit; end if;
  end loop;
  if v_row < 0 then raise exception 'column_full' using errcode = 'P0001'; end if;
  v_pos := v_row * 7 + p_col;
  v_board := overlay(v_board placing v_mark from v_pos + 1 for 1);

  -- look for four through the new disc in each of the four directions
  for d in 1 .. 4 loop
    dr := c_dirs[d][1];
    dc := c_dirs[d][2];
    v_cells := array[v_pos];
    for k in 1 .. 3 loop
      r := v_row + dr * k; c := p_col + dc * k;
      exit when r < 0 or r > 5 or c < 0 or c > 6 or substr(v_board, r * 7 + c + 1, 1) <> v_mark;
      v_cells := v_cells || (r * 7 + c);
    end loop;
    for k in 1 .. 3 loop
      r := v_row - dr * k; c := p_col - dc * k;
      exit when r < 0 or r > 5 or c < 0 or c > 6 or substr(v_board, r * 7 + c + 1, 1) <> v_mark;
      v_cells := v_cells || (r * 7 + c);
    end loop;
    n := coalesce(array_length(v_cells, 1), 0);
    if n >= 4 then v_win := v_cells; end if;
  end loop;

  v_state := (m.state - 'lines') || jsonb_build_object('board', v_board, 'last', jsonb_build_object('by', v_me, 'cell', v_pos));
  if v_win is not null then
    perform public.game_finish(p_match, v_me, v_state || jsonb_build_object('lines', to_jsonb(v_win)));
  elsif position('.' in v_board) = 0 then
    perform public.game_finish(p_match, null, v_state);
  else
    v_next := case when v_me = m.player_a then m.player_b else m.player_a end;
    update public.game_matches set turn = v_next, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Dots and Boxes
-- ---------------------------------------------------------------------------
create or replace function public.dab_line(p_match uuid, p_edge integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'dab');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_edges text := m.state ->> 'edges';
  v_boxes text := m.state ->> 'boxes';
  v_mark  text := m.state -> 'marks' ->> (select auth.uid())::text;
  v_score jsonb := m.state -> 'score';
  v_made  integer := 0;
  i       integer;
  r       integer;
  c       integer;
  v_state jsonb;
  v_a     integer;
  v_b     integer;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_edge is null or p_edge < 0 or p_edge > 39 then raise exception 'bad_edge' using errcode = 'P0001'; end if;
  if substr(v_edges, p_edge + 1, 1) <> '.' then raise exception 'edge_taken' using errcode = 'P0001'; end if;
  v_edges := overlay(v_edges placing v_mark from p_edge + 1 for 1);

  -- any box that has just got all four sides is mine
  for i in 0 .. 15 loop
    r := i / 4; c := i % 4;
    if substr(v_boxes, i + 1, 1) = '.'
       and substr(v_edges, r * 4 + c + 1, 1) <> '.'                -- top
       and substr(v_edges, (r + 1) * 4 + c + 1, 1) <> '.'          -- bottom
       and substr(v_edges, 20 + r * 5 + c + 1, 1) <> '.'           -- left
       and substr(v_edges, 20 + r * 5 + c + 2, 1) <> '.' then      -- right
      v_boxes := overlay(v_boxes placing v_mark from i + 1 for 1);
      v_made := v_made + 1;
    end if;
  end loop;
  if v_made > 0 then
    v_score := v_score || jsonb_build_object(v_me::text, (v_score ->> v_me::text)::integer + v_made);
  end if;

  v_state := m.state || jsonb_build_object('edges', v_edges, 'boxes', v_boxes, 'score', v_score,
                                           'last', jsonb_build_object('by', v_me, 'edge', p_edge, 'boxes', v_made));
  if position('.' in v_boxes) = 0 then
    v_a := (v_score ->> m.player_a::text)::integer;
    v_b := (v_score ->> m.player_b::text)::integer;
    perform public.game_finish(p_match, case when v_a > v_b then m.player_a when v_b > v_a then m.player_b else null end, v_state);
  else
    update public.game_matches
       set turn = case when v_made > 0 then v_me else v_opp end, state = v_state, seq = seq + 1, updated_at = now()
     where id = p_match;
  end if;
end;
$$;

revoke all on function public.rps_pick(uuid, text), public.c4_drop(uuid, integer), public.dab_line(uuid, integer),
  public.game_resign(uuid), public.game_accept_invite(uuid) from public, anon;
grant execute on function public.rps_pick(uuid, text), public.c4_drop(uuid, integer), public.dab_line(uuid, integer),
  public.game_resign(uuid), public.game_accept_invite(uuid) to authenticated;
