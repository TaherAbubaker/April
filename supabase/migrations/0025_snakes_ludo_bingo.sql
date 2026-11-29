-- April 0025 — Snakes and Ladders, Ludo, Bingo.
--
--   sl  Snakes and Ladders  10x10 board, the server rolls. Exact roll to land on 100. A six rolls again.
--   ld  Ludo                two players sit opposite, four tokens each. A six brings a token out and rolls again.
--                           Landing on a lone opposing token off a safe square sends it home (and rolls again).
--                           Token progress p: -1 yard, 0..51 round the 52-square track, 52..56 home column, 57 home.
--   bg  Bingo               each of you has a private 5x5 card. A ball is called every few seconds; the server
--                           marks nothing for you, but only a real line wins when you shout Bingo.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg'));

create table public.bg_secrets (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  card     jsonb not null,
  primary key (match_id, user_id)
);
alter table public.bg_secrets enable row level security;
revoke all on public.bg_secrets from public, anon, authenticated;

-- Same as gm_set, and also hands the turn over.
create or replace function public.gm_set_turn(p_match uuid, p_state jsonb, p_turn uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.game_matches set state = p_state, turn = p_turn, seq = seq + 1, updated_at = now() where id = p_match;
$$;
revoke all on function public.gm_set_turn(uuid, jsonb, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Snakes and Ladders
-- ---------------------------------------------------------------------------
create or replace function public.sl_jump(p_sq integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_sq
    when 1 then 38 when 4 then 14 when 9 then 31 when 21 then 42 when 28 then 84 when 36 then 44 when 51 then 67 when 71 then 91 when 80 then 100
    when 16 then 6 when 47 then 26 when 49 then 11 when 56 then 53 when 62 then 19 when 64 then 60 when 87 then 24 when 93 then 73 when 95 then 75 when 98 then 78
    else p_sq end;
$$;

create or replace function public.sl_roll(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'sl');
  v_me  uuid := (select auth.uid());
  v_opp uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_pos integer := (m.state -> 'pos' ->> v_me::text)::integer;
  v_r   integer := 1 + floor(random() * 6)::integer;
  v_to  integer;
  v_end integer;
  v_st  jsonb;
  v_kind text := 'move';
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  v_to := v_pos + v_r;
  if v_to > 100 then
    v_to := v_pos;
    v_kind := 'bounce';
  end if;
  v_end := public.sl_jump(v_to);
  if v_kind = 'move' and v_end > v_to then v_kind := 'ladder'; elsif v_kind = 'move' and v_end < v_to then v_kind := 'snake'; end if;
  v_st := jsonb_set(m.state, array['pos', v_me::text], to_jsonb(v_end))
          || jsonb_build_object('last', jsonb_build_object('kind', v_kind, 'by', v_me, 'roll', v_r, 'from', v_pos, 'land', v_to, 'to', v_end));
  if v_end = 100 then
    perform public.game_finish(p_match, v_me, v_st);
    return;
  end if;
  perform public.gm_set_turn(p_match, v_st, case when v_r = 6 then v_me else v_opp end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Ludo
-- ---------------------------------------------------------------------------
create or replace function public.ld_safe(p_cell integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_cell in (0, 8, 13, 21, 26, 34, 39, 47);
$$;

-- The token numbers (0 to 3) that can move with this roll.
create or replace function public.ld_legal(p_tokens jsonb, p_roll integer)
returns integer[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  i integer;
  p integer;
  out integer[] := '{}';
begin
  for i in 0..3 loop
    p := (p_tokens ->> i)::integer;
    if (p = -1 and p_roll = 6) or (p >= 0 and p < 57 and p + p_roll <= 57) then out := out || i; end if;
  end loop;
  return out;
end;
$$;

create or replace function public.ld_roll(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'ld');
  v_me  uuid := (select auth.uid());
  v_opp uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_r   integer := 1 + floor(random() * 6)::integer;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'roll' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if cardinality(public.ld_legal(m.state -> 'tokens' -> v_me::text, v_r)) = 0 then
    perform public.gm_set_turn(p_match, m.state || jsonb_build_object('phase', 'roll', 'roll', null, 'last', jsonb_build_object('kind', 'nomove', 'by', v_me, 'roll', v_r)), v_opp);
  else
    perform public.gm_set(p_match, m.state || jsonb_build_object('phase', 'move', 'roll', v_r, 'last', jsonb_build_object('kind', 'rolled', 'by', v_me, 'roll', v_r)));
  end if;
end;
$$;

create or replace function public.ld_move(p_match uuid, p_token integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'ld');
  v_me   uuid := (select auth.uid());
  v_opp  uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_roll integer := (m.state ->> 'roll')::integer;
  v_mine jsonb := m.state -> 'tokens' -> v_me::text;
  v_theirs jsonb := m.state -> 'tokens' -> v_opp::text;
  v_from integer;
  v_to   integer;
  v_side integer := (m.state -> 'sides' ->> v_me::text)::integer;
  v_oside integer := (m.state -> 'sides' ->> v_opp::text)::integer;
  v_cell integer;
  v_caps integer := 0;
  j      integer;
  q      integer;
  v_st   jsonb;
  v_all  boolean;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'move' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_token is null or p_token not between 0 and 3 or not (p_token = any (public.ld_legal(v_mine, v_roll))) then raise exception 'no_fit' using errcode = 'P0001'; end if;
  v_from := (v_mine ->> p_token)::integer;
  v_to := case when v_from = -1 then 0 else v_from + v_roll end;
  v_mine := jsonb_set(v_mine, array[p_token::text], to_jsonb(v_to));
  if v_to between 0 and 51 then
    v_cell := (v_side * 26 + v_to) % 52;
    if not public.ld_safe(v_cell) then
      for j in 0..3 loop
        q := (v_theirs ->> j)::integer;
        if q between 0 and 51 and (v_oside * 26 + q) % 52 = v_cell then
          v_theirs := jsonb_set(v_theirs, array[j::text], to_jsonb(-1));
          v_caps := v_caps + 1;
        end if;
      end loop;
    end if;
  end if;
  v_st := m.state || jsonb_build_object(
    'tokens', jsonb_build_object(v_me::text, v_mine, v_opp::text, v_theirs),
    'phase', 'roll', 'roll', null,
    'last', jsonb_build_object('kind', 'moved', 'by', v_me, 'token', p_token, 'roll', v_roll, 'from', v_from, 'to', v_to, 'captured', v_caps));
  select bool_and((t.v)::integer = 57) into v_all from jsonb_array_elements_text(v_mine) t(v);
  if v_all then
    perform public.game_finish(p_match, v_me, v_st);
    return;
  end if;
  perform public.gm_set_turn(p_match, v_st, case when v_roll = 6 or v_caps > 0 then v_me else v_opp end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Bingo
-- ---------------------------------------------------------------------------
-- A card is 25 numbers read row by row; columns B I N G O hold 1-15, 16-30, 31-45, 46-60, 61-75; the middle is 0 (free).
create or replace function public.bg_card_new()
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  cols integer[][];
  c    integer;
  r    integer;
  col  integer[];
  card integer[] := array_fill(0, array[25]);
begin
  for c in 0..4 loop
    select array_agg(n) into col from (select n from generate_series(c * 15 + 1, c * 15 + 15) n order by random() limit 5) s;
    for r in 0..4 loop
      card[r * 5 + c + 1] := col[r + 1];
    end loop;
  end loop;
  card[13] := 0;
  return to_jsonb(card);
end;
$$;

create or replace function public.bg_card(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'bg';
  if not found or (select auth.uid()) not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return (select card from public.bg_secrets where match_id = p_match and user_id = (select auth.uid()));
end;
$$;

-- Calls the next ball when it is due. Either screen can ask; the server only lets it through once per ball.
create or replace function public.bg_draw(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'bg');
  v_n  integer;
  v_now double precision := extract(epoch from clock_timestamp());
begin
  if v_now < (m.state ->> 'next_at')::double precision or jsonb_array_length(m.state -> 'called') >= 75 then return; end if;
  select n into v_n from generate_series(1, 75) n
   where not (m.state -> 'called') @> to_jsonb(n) order by random() limit 1;
  perform public.gm_set(p_match, m.state || jsonb_build_object('called', (m.state -> 'called') || to_jsonb(v_n), 'next_at', v_now + 4,
    'last', jsonb_build_object('kind', 'ball', 'n', v_n)));
end;
$$;

create or replace function public.bg_has_line(p_card jsonb, p_called jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_hit boolean[] := array_fill(false, array[25]);
  i integer;
  n integer;
  l integer[];
  lines integer[][] := array[
    array[1,2,3,4,5], array[6,7,8,9,10], array[11,12,13,14,15], array[16,17,18,19,20], array[21,22,23,24,25],
    array[1,6,11,16,21], array[2,7,12,17,22], array[3,8,13,18,23], array[4,9,14,19,24], array[5,10,15,20,25],
    array[1,7,13,19,25], array[5,9,13,17,21]];
  k integer;
begin
  for i in 1..25 loop
    n := (p_card ->> (i - 1))::integer;
    v_hit[i] := n = 0 or p_called @> to_jsonb(n);
  end loop;
  for k in 1..12 loop
    if v_hit[lines[k][1]] and v_hit[lines[k][2]] and v_hit[lines[k][3]] and v_hit[lines[k][4]] and v_hit[lines[k][5]] then return true; end if;
  end loop;
  return false;
end;
$$;

create or replace function public.bg_claim(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'bg');
  v_me uuid := (select auth.uid());
  v_card jsonb := (select card from public.bg_secrets where match_id = p_match and user_id = v_me);
begin
  if not public.bg_has_line(v_card, m.state -> 'called') then raise exception 'not_yet' using errcode = 'P0001'; end if;
  perform public.game_finish(p_match, v_me, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'bingo', 'by', v_me), 'card', v_card));
end;
$$;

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
  v_word  text;
  v_lm    jsonb;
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
  elsif p_game = 'dt' then
    v_turn := null;
    v_word := (public.dt_words())[1 + floor(random() * cardinality(public.dt_words()))::integer];
    v_state := jsonb_build_object('round', 1, 'rounds', 6, 'phase', 'draw', 'drawer', v_first, 'strokes', '[]'::jsonb, 'guesses', '[]'::jsonb,
                                  'word_len', char_length(v_word), 'hint', regexp_replace(v_word, '[a-z]', '_', 'g'),
                                  'ends_at', extract(epoch from clock_timestamp()) + 75,
                                  'score', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'ff' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'rounds', 2, 'phase', 'top', 'top', v_first, 'names', '{}'::jsonb, 'creatures', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'lm' then
    v_turn := null;
    v_state := jsonb_build_object('level', 1, 'levels', 3, 'w', 11, 'walker', v_first, 'pos', 12, 'hearts', 5, 'has_key', false, 'moves', 0, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'sl' then
    v_state := jsonb_build_object('pos', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'ld' then
    v_state := jsonb_build_object('phase', 'roll', 'roll', null, 'sides', jsonb_build_object(p_a::text, 0, p_b::text, 1),
                                  'tokens', jsonb_build_object(p_a::text, '[-1,-1,-1,-1]'::jsonb, p_b::text, '[-1,-1,-1,-1]'::jsonb),
                                  'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'bg' then
    v_turn := null;
    v_state := jsonb_build_object('called', '[]'::jsonb, 'next_at', extract(epoch from clock_timestamp()) + 5, 'last', jsonb_build_object('kind', 'start'));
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
  elsif p_game = 'bg' then
    insert into public.bg_secrets (match_id, user_id, card) values (v_id, p_a, public.bg_card_new()), (v_id, p_b, public.bg_card_new());
  elsif p_game = 'dt' then
    insert into public.dt_secrets (match_id, word, used) values (v_id, v_word, array[v_word]);
  elsif p_game = 'lm' then
    v_lm := public.lm_setup(v_id, 1);
    update public.game_matches set state = state || jsonb_build_object('w', (v_lm ->> 'w')::integer, 'pos', (v_lm ->> 'start')::integer) where id = v_id;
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.sl_roll(uuid), public.ld_roll(uuid), public.ld_move(uuid, integer), public.bg_card(uuid), public.bg_draw(uuid), public.bg_claim(uuid) from public, anon, authenticated;
grant execute on function public.sl_roll(uuid), public.ld_roll(uuid), public.ld_move(uuid, integer), public.bg_card(uuid), public.bg_draw(uuid), public.bg_claim(uuid) to authenticated;
