-- April 0017 — Sea Battle, Guess the Person, a bigger Dots and Boxes, and giving up is no longer a loss.
--
-- Giving up / quitting: the game just ends. status 'abandoned', no winner, no scoreboard point and no XP for
-- either player (UNO, XO, Rock Paper Scissors, 4 in a Row, Dots and Boxes and the two new games).
--
-- Dots and Boxes: new matches are 7x7 dots = 6x6 boxes (84 lines). The size travels in state.n so a match that
-- was already open at 4x4 still plays. Lines 0..N(N+1)-1 are horizontal (N per row), the rest vertical (N+1
-- per row); box (r, c) has top r*N+c, bottom (r+1)*N+c, left N(N+1)+r*(N+1)+c, right left+1.
--
-- Sea Battle ('sb'): 10x10, fleet 5-4-3-3-2. Each player places a fleet and presses ready; the fleets live in
-- sb_fleets (no client access; sb_mine returns only your own). Then turns fire one shot each. state.shots holds,
-- per shooter, 100 characters: '.' not shot, 'm' miss, 'h' hit. A sunk ship is revealed in state.sunk.
--
-- Guess the Person ('gp'): 24 pixel people (gp_chars lists their traits; the pictures live in the app). Each
-- player secretly picks one (gp_secrets), then on your turn you ask a trait question (the server answers
-- truthfully), or ask your own yes/no question that the other player answers, or make a final guess. A right
-- guess wins, a wrong guess loses. On the first player's turn after both have picked.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp'));

-- ---------------------------------------------------------------------------
-- Giving up ends the game with nobody losing
-- ---------------------------------------------------------------------------
create or replace function public.game_close(p_match uuid, p_by uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.game_matches
     set status = 'abandoned', winner = null, turn = null, seq = seq + 1, updated_at = now(), finished_at = now(),
         state = state || jsonb_build_object('last', jsonb_build_object('by', p_by, 'kind', 'resign'))
   where id = p_match and status = 'active';
end;
$$;
revoke all on function public.game_close(uuid, uuid) from public, anon, authenticated;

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
  select * into m from public.game_matches where id = p_match and game in ('xo', 'rps', 'c4', 'dab', 'sb', 'gp') for update;
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  perform public.game_close(p_match, v_me);
end;
$$;

create or replace function public.xo_resign(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.game_resign(p_match);
end;
$$;

create or replace function public.uno_resign(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  m := public.uno_load(p_match);
  perform public.game_close(p_match, (select auth.uid()));
end;
$$;

-- ---------------------------------------------------------------------------
-- New tables
-- ---------------------------------------------------------------------------
create table public.sb_fleets (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  ships    jsonb not null,
  primary key (match_id, user_id)
);
alter table public.sb_fleets enable row level security;
revoke all on public.sb_fleets from public, anon, authenticated;

create table public.gp_secrets (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  person   integer not null check (person between 0 and 23),
  primary key (match_id, user_id)
);
alter table public.gp_secrets enable row level security;
revoke all on public.gp_secrets from public, anon, authenticated;

create table public.gp_chars (
  id     integer primary key check (id between 0 and 23),
  traits text[] not null
);
alter table public.gp_chars enable row level security;
revoke all on public.gp_chars from public, anon, authenticated;
insert into public.gp_chars (id, traits) values
  (0, array['hair_black', 'short', 'eyes_brown', 'glasses', 'smile']),
  (1, array['hair_brown', 'long', 'eyes_brown', 'bow', 'smile']),
  (2, array['hair_black', 'curly', 'eyes_brown', 'beard']),
  (3, array['hair_blond', 'long', 'eyes_blue', 'earrings', 'smile']),
  (4, array['bald', 'eyes_brown', 'beard', 'mustache']),
  (5, array['hair_red', 'curly', 'eyes_green', 'freckles', 'smile']),
  (6, array['hair_brown', 'short', 'eyes_blue', 'hat']),
  (7, array['hair_black', 'long', 'eyes_brown', 'glasses', 'scarf']),
  (8, array['hair_grey', 'short', 'eyes_brown', 'mustache', 'glasses']),
  (9, array['hair_blond', 'short', 'eyes_green', 'freckles', 'earrings']),
  (10, array['hair_red', 'short', 'eyes_blue', 'beard', 'hat']),
  (11, array['hair_brown', 'curly', 'eyes_green', 'bow', 'smile']),
  (12, array['hair_black', 'short', 'eyes_blue', 'scarf', 'smile']),
  (13, array['hair_grey', 'long', 'eyes_brown', 'glasses', 'earrings']),
  (14, array['bald', 'eyes_blue', 'glasses', 'smile']),
  (15, array['hair_brown', 'long', 'eyes_green', 'hat', 'freckles']),
  (16, array['hair_black', 'curly', 'eyes_brown', 'mustache', 'hat']),
  (17, array['hair_blond', 'curly', 'eyes_blue', 'bow', 'freckles']),
  (18, array['hair_brown', 'short', 'eyes_brown', 'beard', 'smile']),
  (19, array['hair_red', 'long', 'eyes_green', 'scarf', 'earrings']),
  (20, array['hair_grey', 'short', 'eyes_blue', 'beard', 'smile']),
  (21, array['hair_black', 'long', 'eyes_green', 'bow', 'glasses']),
  (22, array['hair_blond', 'short', 'eyes_blue', 'mustache', 'scarf']),
  (23, array['hair_red', 'short', 'eyes_brown', 'glasses', 'hat']);

-- ---------------------------------------------------------------------------
-- Creating matches (adds sb, gp and the 6x6 Dots and Boxes)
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
  else
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, p_game, p_a, p_b, v_turn, v_state) returning id into v_id;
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

-- ---------------------------------------------------------------------------
-- Dots and Boxes, any size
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
  v_n     integer := coalesce((m.state ->> 'n')::integer, 4);
  v_h     integer := v_n * (v_n + 1);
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
  if p_edge is null or p_edge < 0 or p_edge >= 2 * v_h then raise exception 'bad_edge' using errcode = 'P0001'; end if;
  if substr(v_edges, p_edge + 1, 1) <> '.' then raise exception 'edge_taken' using errcode = 'P0001'; end if;
  v_edges := overlay(v_edges placing v_mark from p_edge + 1 for 1);

  for i in 0 .. v_n * v_n - 1 loop
    r := i / v_n; c := i % v_n;
    if substr(v_boxes, i + 1, 1) = '.'
       and substr(v_edges, r * v_n + c + 1, 1) <> '.'
       and substr(v_edges, (r + 1) * v_n + c + 1, 1) <> '.'
       and substr(v_edges, v_h + r * (v_n + 1) + c + 1, 1) <> '.'
       and substr(v_edges, v_h + r * (v_n + 1) + c + 2, 1) <> '.' then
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

-- ---------------------------------------------------------------------------
-- Sea Battle
-- ---------------------------------------------------------------------------
-- A fleet is [[cell, ...], ...]: five ships of length 5, 4, 3, 3 and 2, each a straight unbroken line on the
-- 10x10 grid (cell = row * 10 + column), none overlapping.
create or replace function public.sb_fleet_ok(p_ships jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_ship  jsonb;
  v_cells integer[];
  v_all   integer[] := '{}';
  v_lens  integer[] := '{}';
  v_prev  integer;
  v_cur   integer;
  v_row   boolean;
  v_col   boolean;
  v_step  integer;
  i       integer;
begin
  if p_ships is null or jsonb_typeof(p_ships) <> 'array' or jsonb_array_length(p_ships) <> 5 then return false; end if;
  for v_ship in select value from jsonb_array_elements(p_ships) loop
    if jsonb_typeof(v_ship) <> 'array' or jsonb_array_length(v_ship) not between 2 and 5 then return false; end if;
    select array_agg((x)::integer order by (x)::integer) into v_cells from jsonb_array_elements_text(v_ship) x;
    if exists (select 1 from unnest(v_cells) c where c < 0 or c > 99) then return false; end if;
    v_row := (select count(distinct c / 10) = 1 from unnest(v_cells) c);
    v_col := (select count(distinct c % 10) = 1 from unnest(v_cells) c);
    if not (v_row or v_col) then return false; end if;
    v_step := case when v_row then 1 else 10 end;
    for i in 2 .. array_length(v_cells, 1) loop
      if v_cells[i] - v_cells[i - 1] <> v_step then return false; end if;
    end loop;
    v_all := v_all || v_cells;
    v_lens := v_lens || array_length(v_cells, 1);
  end loop;
  if (select count(distinct c) from unnest(v_all) c) <> 17 then return false; end if;
  return (select array_agg(l order by l) from unnest(v_lens) l) = array[2, 3, 3, 4, 5];
end;
$$;

create or replace function public.sb_ready(p_match uuid, p_ships jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'sb');
  v_me    uuid := (select auth.uid());
  v_ready jsonb;
begin
  if m.state ->> 'phase' <> 'place' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if coalesce((m.state -> 'ready' ->> v_me::text)::boolean, false) then raise exception 'already_ready' using errcode = 'P0001'; end if;
  if not public.sb_fleet_ok(p_ships) then raise exception 'bad_fleet' using errcode = 'P0001'; end if;
  insert into public.sb_fleets (match_id, user_id, ships) values (p_match, v_me, p_ships);
  v_ready := (m.state -> 'ready') || jsonb_build_object(v_me::text, true);
  if (select count(*) from jsonb_object_keys(v_ready)) = 2 then
    update public.game_matches
       set state = m.state || jsonb_build_object('ready', v_ready, 'phase', 'battle'),
           turn = case when random() < 0.5 then m.player_a else m.player_b end, seq = seq + 1, updated_at = now()
     where id = p_match;
  else
    update public.game_matches set state = m.state || jsonb_build_object('ready', v_ready), seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

create or replace function public.sb_mine(p_match uuid)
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
  return (select ships from public.sb_fleets where match_id = p_match and user_id = v_me);
end;
$$;

create or replace function public.sb_fire(p_match uuid, p_cell integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'sb');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_shots text;
  v_ships jsonb;
  v_ship  jsonb;
  v_hit   jsonb := null;
  v_res   text := 'miss';
  v_sunk  jsonb := m.state -> 'sunk' -> v_me::text;
  v_all   boolean;
  v_state jsonb;
  e       text;
begin
  if m.state ->> 'phase' <> 'battle' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 99 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  v_shots := m.state -> 'shots' ->> v_me::text;
  if substr(v_shots, p_cell + 1, 1) <> '.' then raise exception 'cell_taken' using errcode = 'P0001'; end if;
  select ships into v_ships from public.sb_fleets where match_id = p_match and user_id = v_opp;

  for v_ship in select value from jsonb_array_elements(v_ships) loop
    if v_ship @> to_jsonb(p_cell) then v_hit := v_ship; end if;
  end loop;
  if v_hit is null then
    v_shots := overlay(v_shots placing 'm' from p_cell + 1 for 1);
  else
    v_shots := overlay(v_shots placing 'h' from p_cell + 1 for 1);
    v_res := 'hit';
    v_all := true;
    for e in select jsonb_array_elements_text(v_hit) loop
      if substr(v_shots, e::integer + 1, 1) <> 'h' then v_all := false; end if;
    end loop;
    if v_all then
      v_res := 'sunk';
      v_sunk := v_sunk || jsonb_build_array(v_hit);
    end if;
  end if;

  v_state := m.state || jsonb_build_object(
    'shots', (m.state -> 'shots') || jsonb_build_object(v_me::text, v_shots),
    'sunk', (m.state -> 'sunk') || jsonb_build_object(v_me::text, v_sunk),
    'last', jsonb_build_object('by', v_me, 'cell', p_cell, 'res', v_res));
  if jsonb_array_length(v_sunk) = 5 then
    perform public.game_finish(p_match, v_me, v_state || jsonb_build_object('fleets', (
      select jsonb_object_agg(user_id::text, ships) from public.sb_fleets where match_id = p_match)));
  else
    update public.game_matches set turn = v_opp, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Guess the Person
-- ---------------------------------------------------------------------------
create or replace function public.gp_pick(p_match uuid, p_person integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m        public.game_matches := public.game_open(p_match, 'gp');
  v_me     uuid := (select auth.uid());
  v_picked jsonb;
begin
  if m.state ->> 'phase' <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_person is null or p_person < 0 or p_person > 23 then raise exception 'bad_person' using errcode = 'P0001'; end if;
  if exists (select 1 from public.gp_secrets where match_id = p_match and user_id = v_me) then raise exception 'already_picked' using errcode = 'P0001'; end if;
  insert into public.gp_secrets (match_id, user_id, person) values (p_match, v_me, p_person);
  v_picked := (m.state -> 'picked') || jsonb_build_object(v_me::text, true);
  if (select count(*) from jsonb_object_keys(v_picked)) = 2 then
    update public.game_matches
       set state = m.state || jsonb_build_object('picked', v_picked, 'phase', 'play'),
           turn = case when random() < 0.5 then m.player_a else m.player_b end, seq = seq + 1, updated_at = now()
     where id = p_match;
  else
    update public.game_matches set state = m.state || jsonb_build_object('picked', v_picked), seq = seq + 1, updated_at = now() where id = p_match;
  end if;
end;
$$;

-- Your turn: ask about a trait. The server answers truthfully and the turn passes.
create or replace function public.gp_ask(p_match uuid, p_trait text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'gp');
  v_me  uuid := (select auth.uid());
  v_opp uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_yes boolean;
begin
  if m.state ->> 'phase' <> 'play' or (m.state ->> 'pending')::boolean then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.gp_chars where p_trait = any (traits)) then raise exception 'bad_trait' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(m.state -> 'log') l where l ->> 'by' = v_me::text and l ->> 'trait' = p_trait) then
    raise exception 'already_asked' using errcode = 'P0001';
  end if;
  select p_trait = any (c.traits) into v_yes
    from public.gp_secrets s join public.gp_chars c on c.id = s.person where s.match_id = p_match and s.user_id = v_opp;
  update public.game_matches
     set state = m.state || jsonb_build_object('log', (m.state -> 'log') || jsonb_build_array(jsonb_build_object('by', v_me, 'kind', 'trait', 'trait', p_trait, 'yes', v_yes))),
         turn = v_opp, seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

-- Your turn: ask your own yes/no question. The other player answers it, then it is their turn.
create or replace function public.gp_ask_custom(p_match uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'gp');
  v_me  uuid := (select auth.uid());
  v_opp uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_t   text := btrim(coalesce(p_text, ''));
begin
  if m.state ->> 'phase' <> 'play' or (m.state ->> 'pending')::boolean then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if char_length(v_t) < 3 or char_length(v_t) > 140 then raise exception 'bad_question' using errcode = 'P0001'; end if;
  update public.game_matches
     set state = m.state || jsonb_build_object('pending', true, 'log', (m.state -> 'log') || jsonb_build_array(jsonb_build_object('by', v_me, 'kind', 'custom', 'text', v_t, 'yes', null))),
         turn = v_opp, seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

create or replace function public.gp_answer(p_match uuid, p_yes boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'gp');
  v_me  uuid := (select auth.uid());
  v_log jsonb := m.state -> 'log';
  v_n   integer := jsonb_array_length(m.state -> 'log');
begin
  if not (m.state ->> 'pending')::boolean or m.turn <> v_me or p_yes is null then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  v_log := jsonb_set(v_log, array[(v_n - 1)::text, 'yes'], to_jsonb(p_yes));
  update public.game_matches
     set state = m.state || jsonb_build_object('pending', false, 'log', v_log), seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

-- Your turn: the final guess. Right wins, wrong loses.
create or replace function public.gp_guess(p_match uuid, p_person integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'gp');
  v_me   uuid := (select auth.uid());
  v_opp  uuid := case when (select auth.uid()) = m.player_a then m.player_b else m.player_a end;
  v_real integer;
  v_ok   boolean;
  v_state jsonb;
begin
  if m.state ->> 'phase' <> 'play' or (m.state ->> 'pending')::boolean then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_person is null or p_person < 0 or p_person > 23 then raise exception 'bad_person' using errcode = 'P0001'; end if;
  select person into v_real from public.gp_secrets where match_id = p_match and user_id = v_opp;
  v_ok := v_real = p_person;
  v_state := m.state || jsonb_build_object(
    'log', (m.state -> 'log') || jsonb_build_array(jsonb_build_object('by', v_me, 'kind', 'guess', 'person', p_person, 'right', v_ok)),
    'reveal', (select jsonb_object_agg(user_id::text, person) from public.gp_secrets where match_id = p_match),
    'last', jsonb_build_object('by', v_me, 'kind', 'guess', 'right', v_ok));
  perform public.game_finish(p_match, case when v_ok then v_me else v_opp end, v_state);
end;
$$;

-- Who you picked (so a reload, or your other device, can still show it).
create or replace function public.gp_mine(p_match uuid)
returns integer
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
  return (select person from public.gp_secrets where match_id = p_match and user_id = v_me);
end;
$$;

revoke all on function public.gp_mine(uuid), public.sb_ready(uuid, jsonb), public.sb_mine(uuid), public.sb_fire(uuid, integer), public.sb_fleet_ok(jsonb),
  public.gp_pick(uuid, integer), public.gp_ask(uuid, text), public.gp_ask_custom(uuid, text), public.gp_answer(uuid, boolean), public.gp_guess(uuid, integer),
  public.dab_line(uuid, integer), public.game_resign(uuid), public.xo_resign(uuid), public.uno_resign(uuid), public.game_accept_invite(uuid) from public, anon;
grant execute on function public.gp_mine(uuid), public.sb_ready(uuid, jsonb), public.sb_mine(uuid), public.sb_fire(uuid, integer),
  public.gp_pick(uuid, integer), public.gp_ask(uuid, text), public.gp_ask_custom(uuid, text), public.gp_answer(uuid, boolean), public.gp_guess(uuid, integer),
  public.dab_line(uuid, integer), public.game_resign(uuid), public.xo_resign(uuid), public.uno_resign(uuid), public.game_accept_invite(uuid) to authenticated;
