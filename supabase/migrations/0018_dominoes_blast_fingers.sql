-- April 0018 — Dominoes ('dom'), Block Blast Battle ('bb') and Light Fingers ('lf').
--
-- Dominoes: double six, 7 tiles each, 14 in the yard. A tile is the text 'ab' (a <= b). On your turn play a tile
-- to the left or right end of the chain; with nothing playable you draw (one at a time) until you can, and with
-- an empty yard you pass. First to empty their hand wins; if both players pass in a row the lighter hand wins.
-- Hands and yard are in dom_secrets (no client access); dom_hand returns only your own.
--
-- Block Blast Battle: each player has an 8x8 board and three pieces, the same piece sequence for both. Place a
-- piece anywhere it fits (server checks), full rows/columns clear and score; clearing 2+ lines drops junk blocks
-- onto the other board. 150 seconds, or until both boards are stuck. Higher score wins.
--
-- Light Fingers: a diamond under a glass lid. The server picks when the lid lifts (state.lift_at, epoch ms) and
-- the first lf_grab after that wins the round; grabbing early loses it. First to 3. lf_next starts the next round.
-- server_time_ms() lets clients line their clocks up with the server.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf'));

create table public.dom_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  hands    jsonb not null,
  yard     text[] not null
);
alter table public.dom_secrets enable row level security;
revoke all on public.dom_secrets from public, anon, authenticated;

create or replace function public.server_time_ms()
returns bigint
language sql
volatile
set search_path = ''
as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;
grant execute on function public.server_time_ms() to authenticated;

-- ---------------------------------------------------------------------------
-- Block Blast shapes and helpers
-- ---------------------------------------------------------------------------
create or replace function public.bb_shapes()
returns jsonb
language sql
immutable
set search_path = ''
as $$ select '[
  [[0,0]],
  [[0,0],[0,1]], [[0,0],[1,0]],
  [[0,0],[0,1],[0,2]], [[0,0],[1,0],[2,0]],
  [[0,0],[0,1],[0,2],[0,3]], [[0,0],[1,0],[2,0],[3,0]],
  [[0,0],[0,1],[0,2],[0,3],[0,4]], [[0,0],[1,0],[2,0],[3,0],[4,0]],
  [[0,0],[0,1],[1,0],[1,1]],
  [[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[2,0],[2,1],[2,2]],
  [[0,0],[1,0],[1,1]], [[0,0],[0,1],[1,0]], [[0,0],[0,1],[1,1]], [[0,1],[1,0],[1,1]],
  [[0,0],[1,0],[2,0],[2,1],[2,2]], [[0,2],[1,2],[2,2],[2,1],[2,0]],
  [[0,0],[0,1],[0,2],[1,0],[2,0]], [[0,0],[0,1],[0,2],[1,2],[2,2]],
  [[0,0],[0,1],[1,1],[1,2]], [[0,1],[0,2],[1,0],[1,1]]
]'::jsonb $$;

-- A piece as the clients see it: its id, its cells and a colour 1..6.
create or replace function public.bb_piece(p_id integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$ select jsonb_build_object('id', p_id, 'cells', public.bb_shapes() -> p_id, 'color', p_id % 6 + 1) $$;

create or replace function public.bb_fits(p_board text, p_pieces jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_piece jsonb;
  v_cell  jsonb;
  r integer; c integer; ok boolean;
begin
  for v_piece in select value from jsonb_array_elements(p_pieces) loop
    if jsonb_typeof(v_piece) = 'null' then continue; end if;
    for r in 0 .. 7 loop
      for c in 0 .. 7 loop
        ok := true;
        for v_cell in select value from jsonb_array_elements(v_piece -> 'cells') loop
          if r + (v_cell ->> 0)::integer > 7 or c + (v_cell ->> 1)::integer > 7
             or substr(p_board, (r + (v_cell ->> 0)::integer) * 8 + c + (v_cell ->> 1)::integer + 1, 1) <> '.' then
            ok := false; exit;
          end if;
        end loop;
        if ok then return true; end if;
      end loop;
    end loop;
  end loop;
  return false;
end;
$$;

create or replace function public.bb_finish(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
  v_a integer;
  v_b integer;
begin
  select * into m from public.game_matches where id = p_match and status = 'active' for update;
  if not found then return; end if;
  v_a := (m.state -> 'score' ->> m.player_a::text)::integer;
  v_b := (m.state -> 'score' ->> m.player_b::text)::integer;
  perform public.game_finish(p_match, case when v_a > v_b then m.player_a when v_b > v_a then m.player_b else null end, m.state);
end;
$$;
revoke all on function public.bb_finish(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Creating matches
-- ---------------------------------------------------------------------------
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
  v_tiles text[];
  v_queue jsonb;
  v_now   bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  if p_game = 'rps' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'score', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'locked', '{}'::jsonb, 'rounds', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'c4' then
    v_state := jsonb_build_object('board', repeat('.', 42), 'marks', jsonb_build_object(v_first::text, 'r', v_other::text, 'y'), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'dab' then
    v_state := jsonb_build_object('n', 6, 'edges', repeat('.', 84), 'boxes', repeat('.', 36), 'marks', jsonb_build_object(v_first::text, 'a', v_other::text, 'b'),
                                  'score', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'sb' then
    v_turn := null;
    v_state := jsonb_build_object('phase', 'place', 'ready', '{}'::jsonb,
                                  'shots', jsonb_build_object(p_a::text, repeat('.', 100), p_b::text, repeat('.', 100)),
                                  'sunk', jsonb_build_object(p_a::text, '[]'::jsonb, p_b::text, '[]'::jsonb), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'gp' then
    v_turn := null;
    v_state := jsonb_build_object('phase', 'pick', 'picked', '{}'::jsonb, 'pending', false, 'log', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'dom' then
    select array_agg(a::text || b::text order by random()) into v_tiles
      from generate_series(0, 6) a, lateral generate_series(a, 6) b;
    v_state := jsonb_build_object('chain', '[]'::jsonb, 'left', null, 'right', null,
                                  'counts', jsonb_build_object(p_a::text, 7, p_b::text, 7), 'yard', 14, 'passes', 0, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'bb' then
    v_turn := null;
    select jsonb_agg(floor(random() * 21)::integer) into v_queue from generate_series(1, 150);
    v_state := jsonb_build_object(
      'ends_at', extract(epoch from clock_timestamp()) + 150,
      'queue', v_queue,
      'boards', jsonb_build_object(p_a::text, repeat('.', 64), p_b::text, repeat('.', 64)),
      'pieces', jsonb_build_object(p_a::text, jsonb_build_array(public.bb_piece((v_queue ->> 0)::integer), public.bb_piece((v_queue ->> 1)::integer), public.bb_piece((v_queue ->> 2)::integer)),
                                   p_b::text, jsonb_build_array(public.bb_piece((v_queue ->> 0)::integer), public.bb_piece((v_queue ->> 1)::integer), public.bb_piece((v_queue ->> 2)::integer))),
      'idx', jsonb_build_object(p_a::text, 3, p_b::text, 3),
      'score', jsonb_build_object(p_a::text, 0, p_b::text, 0),
      'lines', jsonb_build_object(p_a::text, 0, p_b::text, 0),
      'stuck', jsonb_build_object(p_a::text, false, p_b::text, false),
      'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'lf' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'phase', 'wait', 'score', jsonb_build_object(p_a::text, 0, p_b::text, 0),
                                  'lift_at', v_now + 3000 + floor(random() * 3500)::bigint, 'next_at', null, 'last', jsonb_build_object('kind', 'start'));
  else
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, p_game, p_a, p_b, v_turn, v_state) returning id into v_id;
  if p_game = 'dom' then
    insert into public.dom_secrets (match_id, hands, yard) values (v_id,
      jsonb_build_object(p_a::text, (select jsonb_agg(t order by t) from unnest(v_tiles[1:7]) t),
                         p_b::text, (select jsonb_agg(t order by t) from unnest(v_tiles[8:14]) t)),
      v_tiles[15:28]);
  end if;
  return v_id;
end;
$$;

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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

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
  select * into m from public.game_matches where id = p_match and game <> 'uno' for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  perform public.game_close(p_match, v_me);
end;
$$;

-- ---------------------------------------------------------------------------
-- Dominoes
-- ---------------------------------------------------------------------------
create or replace function public.dom_can(p_hand jsonb, p_left integer, p_right integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_array_length(p_hand) > 0 and (p_left is null or exists (
    select 1 from jsonb_array_elements_text(p_hand) t
     where substr(t, 1, 1)::integer in (p_left, p_right) or substr(t, 2, 1)::integer in (p_left, p_right)))
$$;

create or replace function public.dom_hand(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.game_matches where id = p_match and v_me in (player_a, player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  return (select hands -> v_me::text from public.dom_secrets where match_id = p_match);
end;
$$;

create or replace function public.dom_finish(p_match uuid, p_winner uuid, p_state jsonb, p_hands jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.game_finish(p_match, p_winner, p_state || jsonb_build_object('reveal', p_hands));
end;
$$;
revoke all on function public.dom_finish(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.dom_play(p_match uuid, p_tile text, p_side text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'dom');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  s       public.dom_secrets;
  v_hand  jsonb;
  v_a     integer;
  v_b     integer;
  v_left  integer := (m.state ->> 'left')::integer;
  v_right integer := (m.state ->> 'right')::integer;
  v_x     integer;
  v_y     integer;
  v_chain jsonb := m.state -> 'chain';
  v_state jsonb;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into s from public.dom_secrets where match_id = p_match for update;
  v_hand := s.hands -> v_me::text;
  if p_tile is null or not (v_hand ? p_tile) then raise exception 'not_in_hand' using errcode = 'P0001'; end if;
  v_a := substr(p_tile, 1, 1)::integer;
  v_b := substr(p_tile, 2, 1)::integer;

  if v_left is null then
    v_x := v_a; v_y := v_b;
    v_chain := jsonb_build_array(v_x::text || v_y::text);
    v_left := v_x; v_right := v_y;
  elsif p_side = 'l' then
    if v_b = v_left then v_x := v_a; v_y := v_b;
    elsif v_a = v_left then v_x := v_b; v_y := v_a;
    else raise exception 'no_fit' using errcode = 'P0001'; end if;
    v_chain := jsonb_build_array(v_x::text || v_y::text) || v_chain;
    v_left := v_x;
  elsif p_side = 'r' then
    if v_a = v_right then v_x := v_a; v_y := v_b;
    elsif v_b = v_right then v_x := v_b; v_y := v_a;
    else raise exception 'no_fit' using errcode = 'P0001'; end if;
    v_chain := v_chain || jsonb_build_array(v_x::text || v_y::text);
    v_right := v_y;
  else
    raise exception 'no_fit' using errcode = 'P0001';
  end if;

  v_hand := (select coalesce(jsonb_agg(t order by t), '[]'::jsonb) from jsonb_array_elements_text(v_hand) t where t <> p_tile);
  s.hands := s.hands || jsonb_build_object(v_me::text, v_hand);
  update public.dom_secrets set hands = s.hands where match_id = p_match;
  v_state := m.state || jsonb_build_object('chain', v_chain, 'left', v_left, 'right', v_right, 'passes', 0,
    'counts', (m.state -> 'counts') || jsonb_build_object(v_me::text, jsonb_array_length(v_hand)),
    'last', jsonb_build_object('by', v_me, 'kind', 'play', 'tile', v_x::text || v_y::text));
  if jsonb_array_length(v_hand) = 0 then
    perform public.dom_finish(p_match, v_me, v_state, s.hands);
  else
    update public.game_matches set turn = v_opp, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

create or replace function public.dom_draw(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'dom');
  v_me   uuid := (select auth.uid());
  s      public.dom_secrets;
  v_hand jsonb;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into s from public.dom_secrets where match_id = p_match for update;
  v_hand := s.hands -> v_me::text;
  if public.dom_can(v_hand, (m.state ->> 'left')::integer, (m.state ->> 'right')::integer) then raise exception 'must_play' using errcode = 'P0001'; end if;
  if coalesce(array_length(s.yard, 1), 0) = 0 then raise exception 'yard_empty' using errcode = 'P0001'; end if;
  v_hand := (select jsonb_agg(t order by t) from (select jsonb_array_elements_text(v_hand) t union all select s.yard[1]) x);
  update public.dom_secrets set hands = hands || jsonb_build_object(v_me::text, v_hand), yard = s.yard[2:array_length(s.yard, 1)] where match_id = p_match;
  update public.game_matches
     set state = m.state || jsonb_build_object('yard', coalesce(array_length(s.yard, 1), 0) - 1,
           'counts', (m.state -> 'counts') || jsonb_build_object(v_me::text, jsonb_array_length(v_hand)),
           'last', jsonb_build_object('by', v_me, 'kind', 'draw')),
         seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

create or replace function public.dom_pass(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'dom');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  s       public.dom_secrets;
  v_passes integer := (m.state ->> 'passes')::integer + 1;
  v_state jsonb;
  v_pa    integer;
  v_pb    integer;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into s from public.dom_secrets where match_id = p_match for update;
  if public.dom_can(s.hands -> v_me::text, (m.state ->> 'left')::integer, (m.state ->> 'right')::integer) then raise exception 'must_play' using errcode = 'P0001'; end if;
  if coalesce(array_length(s.yard, 1), 0) > 0 then raise exception 'must_draw' using errcode = 'P0001'; end if;
  v_state := m.state || jsonb_build_object('passes', v_passes, 'last', jsonb_build_object('by', v_me, 'kind', 'pass'));
  if v_passes >= 2 then
    select coalesce(sum(substr(t, 1, 1)::integer + substr(t, 2, 1)::integer), 0) into v_pa from jsonb_array_elements_text(s.hands -> m.player_a::text) t;
    select coalesce(sum(substr(t, 1, 1)::integer + substr(t, 2, 1)::integer), 0) into v_pb from jsonb_array_elements_text(s.hands -> m.player_b::text) t;
    perform public.dom_finish(p_match, case when v_pa < v_pb then m.player_a when v_pb < v_pa then m.player_b else null end,
                              v_state || jsonb_build_object('blocked', true), s.hands);
  else
    update public.game_matches set turn = v_opp, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Block Blast Battle
-- ---------------------------------------------------------------------------
create or replace function public.bb_place(p_match uuid, p_slot integer, p_row integer, p_col integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'bb');
  v_me    uuid := (select auth.uid())::uuid;
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_board text;
  v_obrd  text;
  v_pieces jsonb;
  v_piece jsonb;
  v_cell  jsonb;
  v_color text;
  v_placed integer := 0;
  v_rows  integer[] := '{}';
  v_cols  integer[] := '{}';
  v_lines integer;
  v_score integer;
  v_idx   integer;
  v_queue jsonb := m.state -> 'queue';
  v_junk  integer := 0;
  v_free  integer[];
  v_pick  integer;
  i integer; r integer; c integer;
  v_state jsonb;
  v_stuck jsonb := m.state -> 'stuck';
begin
  if extract(epoch from clock_timestamp()) >= (m.state ->> 'ends_at')::double precision then
    perform public.bb_finish(p_match);
    return;
  end if;
  if (v_stuck ->> v_me::text)::boolean then raise exception 'stuck' using errcode = 'P0001'; end if;
  if p_slot is null or p_slot not between 0 and 2 then raise exception 'bad_piece' using errcode = 'P0001'; end if;
  v_pieces := m.state -> 'pieces' -> v_me::text;
  v_piece := v_pieces -> p_slot;
  if v_piece is null or jsonb_typeof(v_piece) = 'null' then raise exception 'bad_piece' using errcode = 'P0001'; end if;
  v_board := m.state -> 'boards' ->> v_me::text;
  v_color := (v_piece ->> 'color');

  for v_cell in select value from jsonb_array_elements(v_piece -> 'cells') loop
    r := p_row + (v_cell ->> 0)::integer; c := p_col + (v_cell ->> 1)::integer;
    if p_row is null or p_col is null or r < 0 or r > 7 or c < 0 or c > 7 or substr(v_board, r * 8 + c + 1, 1) <> '.' then
      raise exception 'cant_place' using errcode = 'P0001';
    end if;
    v_board := overlay(v_board placing v_color from r * 8 + c + 1 for 1);
    v_placed := v_placed + 1;
  end loop;

  for r in 0 .. 7 loop
    if substr(v_board, r * 8 + 1, 8) !~ '\.' then v_rows := v_rows || r; end if;
  end loop;
  for c in 0 .. 7 loop
    if (select count(*) from generate_series(0, 7) rr where substr(v_board, rr * 8 + c + 1, 1) <> '.') = 8 then v_cols := v_cols || c; end if;
  end loop;
  v_lines := coalesce(array_length(v_rows, 1), 0) + coalesce(array_length(v_cols, 1), 0);
  for i in 0 .. 63 loop
    if (i / 8) = any (v_rows) or (i % 8) = any (v_cols) then v_board := overlay(v_board placing '.' from i + 1 for 1); end if;
  end loop;

  v_score := (m.state -> 'score' ->> v_me::text)::integer + v_placed + 10 * v_lines * v_lines;
  if v_board = repeat('.', 64) then v_score := v_score + 50; end if;

  v_pieces := jsonb_set(v_pieces, array[p_slot::text], 'null'::jsonb);
  v_idx := (m.state -> 'idx' ->> v_me::text)::integer;
  if not exists (select 1 from jsonb_array_elements(v_pieces) e where jsonb_typeof(e) <> 'null') then
    v_pieces := jsonb_build_array(public.bb_piece((v_queue ->> v_idx)::integer), public.bb_piece((v_queue ->> (v_idx + 1))::integer), public.bb_piece((v_queue ->> (v_idx + 2))::integer));
    v_idx := v_idx + 3;
  end if;

  v_obrd := m.state -> 'boards' ->> v_opp::text;
  if v_lines >= 2 then
    select array_agg(g) into v_free from generate_series(0, 63) g where substr(v_obrd, g + 1, 1) = '.';
    v_junk := least((v_lines - 1) * 2, coalesce(array_length(v_free, 1), 0));
    for i in 1 .. v_junk loop
      v_pick := 1 + floor(random() * array_length(v_free, 1))::integer;
      v_obrd := overlay(v_obrd placing 'x' from v_free[v_pick] + 1 for 1);
      v_free := v_free[1:v_pick - 1] || v_free[v_pick + 1:array_length(v_free, 1)];
    end loop;
  end if;

  v_stuck := v_stuck || jsonb_build_object(v_me::text, not public.bb_fits(v_board, v_pieces));
  if v_junk > 0 then
    v_stuck := v_stuck || jsonb_build_object(v_opp::text, not public.bb_fits(v_obrd, m.state -> 'pieces' -> v_opp::text));
  end if;

  v_state := m.state || jsonb_build_object(
    'boards', (m.state -> 'boards') || jsonb_build_object(v_me::text, v_board, v_opp::text, v_obrd),
    'pieces', (m.state -> 'pieces') || jsonb_build_object(v_me::text, v_pieces),
    'idx', (m.state -> 'idx') || jsonb_build_object(v_me::text, v_idx),
    'score', (m.state -> 'score') || jsonb_build_object(v_me::text, v_score),
    'lines', (m.state -> 'lines') || jsonb_build_object(v_me::text, (m.state -> 'lines' ->> v_me::text)::integer + v_lines),
    'stuck', v_stuck,
    'last', jsonb_build_object('by', v_me, 'lines', v_lines, 'junk', v_junk, 'seq', m.seq + 1));
  update public.game_matches set state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  if (v_stuck ->> m.player_a::text)::boolean and (v_stuck ->> m.player_b::text)::boolean then
    perform public.bb_finish(p_match);
  end if;
end;
$$;

-- Anyone in the match can call this when the clock has run out.
create or replace function public.bb_check(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'bb');
begin
  if extract(epoch from clock_timestamp()) >= (m.state ->> 'ends_at')::double precision then
    perform public.bb_finish(p_match);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Light Fingers
-- ---------------------------------------------------------------------------
create or replace function public.lf_grab(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'lf');
  v_me   uuid := (select auth.uid());
  v_opp  uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_now  bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_lift bigint := (m.state ->> 'lift_at')::bigint;
  v_win  uuid;
  v_kind text;
  v_ms   bigint := null;
  v_score jsonb;
  v_state jsonb;
begin
  if m.state ->> 'phase' <> 'wait' then raise exception 'too_late' using errcode = 'P0001'; end if;
  if v_now < v_lift then
    v_win := v_opp; v_kind := 'false';
  else
    v_win := v_me; v_kind := 'grab'; v_ms := v_now - v_lift;
  end if;
  v_score := (m.state -> 'score') || jsonb_build_object(v_win::text, (m.state -> 'score' ->> v_win::text)::integer + 1);
  v_state := m.state || jsonb_build_object('phase', 'result', 'score', v_score, 'next_at', v_now + 2600,
    'last', jsonb_build_object('by', v_win, 'kind', v_kind, 'ms', v_ms, 'round', (m.state ->> 'round')::integer, 'grabber', v_me));
  if (v_score ->> v_win::text)::integer >= 3 then
    perform public.game_finish(p_match, v_win, v_state);
  else
    update public.game_matches set state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- Starts the next round once the result has been shown (or voids a round nobody grabbed). Safe to call twice.
create or replace function public.lf_next(p_match uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'lf');
  v_now  bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_kind text;
begin
  if m.state ->> 'phase' = 'result' and v_now >= (m.state ->> 'next_at')::bigint then
    v_kind := 'next';
  elsif m.state ->> 'phase' = 'wait' and v_now > (m.state ->> 'lift_at')::bigint + 8000 then
    v_kind := 'void';
  else
    return false;
  end if;
  update public.game_matches
     set state = m.state || jsonb_build_object('phase', 'wait', 'round', (m.state ->> 'round')::integer + 1, 'next_at', null,
           'lift_at', v_now + 1200 + floor(random() * 3800)::bigint,
           'last', case when v_kind = 'void' then jsonb_build_object('kind', 'void', 'round', (m.state ->> 'round')::integer) else m.state -> 'last' end),
         seq = seq + 1, updated_at = now()
   where id = p_match;
  return true;
end;
$$;

revoke all on function public.bb_shapes(), public.bb_piece(integer), public.bb_fits(text, jsonb), public.dom_can(jsonb, integer, integer),
  public.dom_hand(uuid), public.dom_play(uuid, text, text), public.dom_draw(uuid), public.dom_pass(uuid),
  public.bb_place(uuid, integer, integer, integer), public.bb_check(uuid), public.lf_grab(uuid), public.lf_next(uuid),
  public.game_create_match(text, uuid, uuid, uuid), public.game_accept_invite(uuid), public.game_resign(uuid) from public, anon;
grant execute on function public.dom_hand(uuid), public.dom_play(uuid, text, text), public.dom_draw(uuid), public.dom_pass(uuid),
  public.bb_place(uuid, integer, integer, integer), public.bb_check(uuid), public.lf_grab(uuid), public.lf_next(uuid),
  public.game_accept_invite(uuid), public.game_resign(uuid) to authenticated;
