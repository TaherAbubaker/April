-- April 0015 — XO (noughts and crosses).
--
-- XO uses the same match machinery as UNO: a game invite, one row in game_matches whose public state
-- everybody in the room may read, a turn, a winner for the scoreboard. There is nothing secret in XO,
-- so no hands or secrets are needed. The server places the marks and decides the result.
--
--   state = { board: "........." (9 cells, '.' empty, 'x' or 'o'), marks: { <player>: 'x'|'o' },
--             lines: [a,b,c] the winning line, last: { by, cell }, xp: { <player>: {got, night, cap} } }
-- Playing earns +8 XP, winning +20 more (inside each player's nightly allowance); a draw is +8 each
-- and no scoreboard point.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check check (game in ('uno', 'xo'));

create or replace function public.xo_create_match(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_first uuid := case when random() < 0.5 then p_a else p_b end;
  v_other uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  v_other := case when v_first = p_a then p_b else p_a end;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'xo', p_a, p_b, v_first, jsonb_build_object(
    'board', '.........',
    'marks', jsonb_build_object(v_first::text, 'x', v_other::text, 'o'),
    'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.xo_create_match(uuid, uuid, uuid) from public, anon, authenticated;

-- One entry point for accepting any game invite.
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
  if v_game not in ('uno', 'xo') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then
    return public.xo_create_match(r.room_id, r.from_user, v_uid);
  end if;
  return public.uno_create_match(r.room_id, r.from_user, v_uid);
end;
$$;

create or replace function public.xo_finish(p_match uuid, p_winner uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m   public.game_matches;
  v_x jsonb;
begin
  select * into m from public.game_matches where id = p_match for update;
  if p_winner is null then
    v_x := jsonb_build_object(m.player_a::text, public.grant_game_xp(m.room_id, m.player_a, 8),
                              m.player_b::text, public.grant_game_xp(m.room_id, m.player_b, 8));
  else
    v_x := jsonb_build_object(
      p_winner::text, public.grant_game_xp(m.room_id, p_winner, 28),
      (case when p_winner = m.player_a then m.player_b else m.player_a end)::text,
      public.grant_game_xp(m.room_id, case when p_winner = m.player_a then m.player_b else m.player_a end, 8));
  end if;
  update public.game_matches
     set status = 'finished', winner = p_winner, turn = null,
         state = p_state || jsonb_build_object('xp', v_x), seq = seq + 1,
         updated_at = now(), finished_at = now()
   where id = p_match;
end;
$$;
revoke all on function public.xo_finish(uuid, uuid, jsonb) from public, anon, authenticated;

-- Place your mark. cell is 0 to 8, left to right, top to bottom.
create or replace function public.xo_play(p_match uuid, p_cell integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_board text;
  v_mark  text;
  v_line  integer[];
  v_win   integer[] := null;
  c_lines constant integer[][] := array[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  i       integer;
  v_next  uuid;
  v_state jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'xo' for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 8 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  v_board := m.state ->> 'board';
  if substr(v_board, p_cell + 1, 1) <> '.' then raise exception 'cell_taken' using errcode = 'P0001'; end if;
  v_mark := m.state -> 'marks' ->> v_me::text;
  v_board := overlay(v_board placing v_mark from p_cell + 1 for 1);

  for i in 1 .. 8 loop
    if substr(v_board, c_lines[i][1] + 1, 1) = v_mark
       and substr(v_board, c_lines[i][2] + 1, 1) = v_mark
       and substr(v_board, c_lines[i][3] + 1, 1) = v_mark then
      v_win := array[c_lines[i][1], c_lines[i][2], c_lines[i][3]];
    end if;
  end loop;

  v_state := (m.state - 'lines') || jsonb_build_object('board', v_board, 'last', jsonb_build_object('by', v_me, 'cell', p_cell));
  if v_win is not null then
    perform public.xo_finish(p_match, v_me, v_state || jsonb_build_object('lines', to_jsonb(v_win)));
  elsif position('.' in v_board) = 0 then
    perform public.xo_finish(p_match, null, v_state);
  else
    v_next := case when v_me = m.player_a then m.player_b else m.player_a end;
    update public.game_matches set turn = v_next, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

create or replace function public.xo_resign(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  v_me uuid := (select auth.uid());
begin
  select * into m from public.game_matches where id = p_match and game = 'xo' for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  perform public.xo_finish(p_match, case when v_me = m.player_a then m.player_b else m.player_a end,
                           m.state || jsonb_build_object('last', jsonb_build_object('by', v_me, 'kind', 'resign')));
end;
$$;

revoke all on function public.xo_play(uuid, integer), public.xo_resign(uuid), public.game_accept_invite(uuid) from public, anon;
grant execute on function public.xo_play(uuid, integer), public.xo_resign(uuid), public.game_accept_invite(uuid) to authenticated;
