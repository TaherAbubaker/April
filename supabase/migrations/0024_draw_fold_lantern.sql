-- April 0024 — Draw Together, Folded Friends, Lantern and Map.
--
--   dt  Draw Together   six rounds, you take turns drawing a secret word. The other guesses by typing.
--                       Most correct guesses wins. The word lives in dt_secrets and only the drawer can read it.
--   ff  Folded Friends  co-op. One draws a head, then folds the paper, and the other draws a body seeing only
--                       the neck line. Unfold, name the creature together, swap roles, do it again.
--   lm  Lantern and Map co-op. The Walker moves through a maze seeing only what the lantern lit; the Navigator
--                       sees the whole map (keys, door, traps) but cannot move. Three levels, roles swap each level.
-- Both co-op games end with no winner. They grant co-op XP (20 each for finishing, 6 for failing).

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm'));

create table public.dt_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  word     text not null,
  used     text[] not null default '{}'
);
create table public.ff_secrets (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  round    integer not null,
  part     text not null check (part in ('top', 'bottom')),
  pixels   text not null,
  primary key (match_id, round, part)
);
create table public.lm_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  w        integer not null,
  grid     text not null,
  traps    jsonb not null default '[]'::jsonb,
  burnt    jsonb not null default '[]'::jsonb,
  key_idx  integer,
  exit_idx integer not null,
  seen     text not null
);
alter table public.dt_secrets enable row level security;
alter table public.ff_secrets enable row level security;
alter table public.lm_secrets enable row level security;
revoke all on public.dt_secrets, public.ff_secrets, public.lm_secrets from public, anon, authenticated;

-- Writes a new public state (and bumps seq so both screens pick it up).
create or replace function public.gm_set(p_match uuid, p_state jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.game_matches set state = p_state, seq = seq + 1, updated_at = now() where id = p_match;
$$;
revoke all on function public.gm_set(uuid, jsonb) from public, anon, authenticated;

-- Finish for the co-op games: nobody wins, both get XP.
create or replace function public.coop_finish(p_match uuid, p_state jsonb, p_ok boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m   public.game_matches;
  v_x jsonb;
  v_n integer := case when p_ok then 20 else 6 end;
begin
  select * into m from public.game_matches where id = p_match for update;
  v_x := jsonb_build_object(m.player_a::text, public.grant_game_xp(m.room_id, m.player_a, v_n),
                            m.player_b::text, public.grant_game_xp(m.room_id, m.player_b, v_n));
  update public.game_matches
     set status = 'finished', winner = null, turn = null,
         state = p_state || jsonb_build_object('xp', v_x, 'ok', p_ok), seq = seq + 1, updated_at = now(), finished_at = now()
   where id = p_match;
end;
$$;
revoke all on function public.coop_finish(uuid, jsonb, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Draw Together
-- ---------------------------------------------------------------------------
create or replace function public.dt_words()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array['cat','heart','sun','moon','house','tree','flower','coffee','pizza','cake','umbrella','rainbow','guitar','bicycle',
    'phone','book','key','star','ice cream','balloon','ring','camera','fish','bird','butterfly','snowman','car','boat','plane','hat',
    'glasses','shoe','sock','candle','gift','rose','dog','tortoise','lamp','sofa','bed','pillow','blanket','teapot','strawberry',
    'watermelon','banana','apple','popcorn','controller','laptop','headphones','clock','mountain','beach','wave','cloud','lightning',
    'snowflake','fireworks','tent','campfire','ladder','bridge','castle','crown','dragon','ghost','robot','rocket','alien','spider',
    'dinosaur','mirror','toothbrush','hamburger','donut','cupcake','piano','bell','kite','whale','owl','pumpkin'];
$$;

create or replace function public.dt_norm(p text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(regexp_replace(lower(coalesce(p, '')), '[^a-z ]', '', 'g'));
$$;

create or replace function public.dt_new_word(p_match uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_used text[];
  v_word text;
begin
  select used into v_used from public.dt_secrets where match_id = p_match;
  select w into v_word from unnest(public.dt_words()) w where not (w = any (coalesce(v_used, '{}'))) order by random() limit 1;
  if v_word is null then v_word := (public.dt_words())[1 + floor(random() * 80)::integer]; end if;
  insert into public.dt_secrets (match_id, word, used) values (p_match, v_word, array[v_word])
    on conflict (match_id) do update set word = excluded.word, used = public.dt_secrets.used || array[excluded.word];
  return v_word;
end;
$$;
revoke all on function public.dt_new_word(uuid) from public, anon, authenticated;

create or replace function public.dt_word(p_match uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'dt';
  if not found or (select auth.uid()) not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' or m.state ->> 'phase' <> 'draw' or (m.state ->> 'drawer')::uuid <> (select auth.uid()) then return null; end if;
  return (select word from public.dt_secrets where match_id = p_match);
end;
$$;

create or replace function public.dt_stroke(p_match uuid, p_color integer, p_size integer, p_points text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'dt');
begin
  if (select auth.uid()) <> (m.state ->> 'drawer')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'draw' or extract(epoch from clock_timestamp()) >= (m.state ->> 'ends_at')::double precision then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_color not between 0 and 11 or p_size not between 1 and 3 or char_length(p_points) > 2400 or p_points !~ '^[0-9]{1,2}\.[0-9]{1,2}(;[0-9]{1,2}\.[0-9]{1,2})*$' then raise exception 'bad_stroke' using errcode = 'P0001'; end if;
  if jsonb_array_length(m.state -> 'strokes') >= 300 then raise exception 'bad_stroke' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, jsonb_set(m.state, '{strokes}', (m.state -> 'strokes') || jsonb_build_array(jsonb_build_object('c', p_color, 's', p_size, 'p', p_points))));
end;
$$;

create or replace function public.dt_undo(p_match uuid, p_all boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'dt');
  n integer := jsonb_array_length(m.state -> 'strokes');
begin
  if (select auth.uid()) <> (m.state ->> 'drawer')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'draw' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, jsonb_set(m.state, '{strokes}', case when p_all or n <= 1 then '[]'::jsonb else (m.state -> 'strokes') - (n - 1) end));
end;
$$;

create or replace function public.dt_guess(p_match uuid, p_text text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'dt');
  v_me   uuid := (select auth.uid());
  v_word text;
  v_g    text := public.dt_norm(p_text);
  v_st   jsonb := m.state;
begin
  if v_me = (m.state ->> 'drawer')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'draw' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_g = '' or char_length(v_g) > 30 then raise exception 'bad_guess' using errcode = 'P0001'; end if;
  select word into v_word from public.dt_secrets where match_id = p_match;
  if extract(epoch from clock_timestamp()) >= (m.state ->> 'ends_at')::double precision then
    perform public.dt_check(p_match);
    return;
  end if;
  if v_g = v_word or v_g || 's' = v_word or v_g = v_word || 's' then
    v_st := jsonb_set(v_st, array['score', v_me::text], to_jsonb(coalesce((v_st -> 'score' ->> v_me::text)::integer, 0) + 1));
    v_st := v_st || jsonb_build_object('phase', 'result', 'last', jsonb_build_object('kind', 'guessed', 'by', v_me, 'word', v_word));
  else
    v_st := jsonb_set(v_st, '{guesses}', (case when jsonb_array_length(v_st -> 'guesses') >= 12 then (v_st -> 'guesses') - 0 else v_st -> 'guesses' end)
                                         || jsonb_build_array(jsonb_build_object('by', v_me, 'text', left(btrim(p_text), 30))));
    v_st := v_st || jsonb_build_object('last', jsonb_build_object('kind', 'guess', 'by', v_me));
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

create or replace function public.dt_check(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'dt');
begin
  if m.state ->> 'phase' = 'draw' and extract(epoch from clock_timestamp()) >= (m.state ->> 'ends_at')::double precision then
    perform public.gm_set(p_match, m.state || jsonb_build_object('phase', 'result',
      'last', jsonb_build_object('kind', 'timeout', 'word', (select word from public.dt_secrets where match_id = p_match))));
  end if;
end;
$$;

create or replace function public.dt_next(p_match uuid, p_round integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'dt');
  v_a    integer;
  v_b    integer;
  v_word text;
  v_next uuid;
begin
  if m.state ->> 'phase' <> 'result' or (m.state ->> 'round')::integer <> p_round then return; end if;
  if p_round >= (m.state ->> 'rounds')::integer then
    v_a := coalesce((m.state -> 'score' ->> m.player_a::text)::integer, 0);
    v_b := coalesce((m.state -> 'score' ->> m.player_b::text)::integer, 0);
    perform public.game_finish(p_match, case when v_a > v_b then m.player_a when v_b > v_a then m.player_b else null end, m.state);
    return;
  end if;
  v_next := case when (m.state ->> 'drawer')::uuid = m.player_a then m.player_b else m.player_a end;
  v_word := public.dt_new_word(p_match);
  perform public.gm_set(p_match, m.state || jsonb_build_object(
    'round', p_round + 1, 'phase', 'draw', 'drawer', v_next, 'strokes', '[]'::jsonb, 'guesses', '[]'::jsonb,
    'word_len', char_length(v_word), 'hint', regexp_replace(v_word, '[a-z]', '_', 'g'),
    'ends_at', extract(epoch from clock_timestamp()) + 75, 'last', jsonb_build_object('kind', 'round')));
end;
$$;

-- ---------------------------------------------------------------------------
-- Folded Friends (32 x 20 pixels per half; characters '.' and '0'-'9','a','b' are palette colours)
-- ---------------------------------------------------------------------------
create or replace function public.ff_submit(p_match uuid, p_pixels text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'ff');
  v_me   uuid := (select auth.uid());
  v_top  uuid := (m.state ->> 'top')::uuid;
  v_r    integer := (m.state ->> 'round')::integer;
  v_t    text;
begin
  if char_length(p_pixels) <> 640 or p_pixels !~ '^[.0-9ab]+$' then raise exception 'bad_pixels' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' = 'top' then
    if v_me <> v_top then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    insert into public.ff_secrets (match_id, round, part, pixels) values (p_match, v_r, 'top', p_pixels) on conflict do nothing;
    perform public.gm_set(p_match, m.state || jsonb_build_object('phase', 'bottom', 'last', jsonb_build_object('kind', 'fold')));
  elsif m.state ->> 'phase' = 'bottom' then
    if v_me = v_top then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    insert into public.ff_secrets (match_id, round, part, pixels) values (p_match, v_r, 'bottom', p_pixels) on conflict do nothing;
    select pixels into v_t from public.ff_secrets where match_id = p_match and round = v_r and part = 'top';
    perform public.gm_set(p_match, m.state || jsonb_build_object(
      'phase', 'name', 'names', '{}'::jsonb,
      'creatures', (m.state -> 'creatures') || jsonb_build_array(jsonb_build_object('top', v_t, 'bottom', p_pixels, 'topBy', v_top, 'names', '{}'::jsonb)),
      'last', jsonb_build_object('kind', 'unfold')));
  else
    raise exception 'wrong_phase' using errcode = 'P0001';
  end if;
end;
$$;

-- The bottom artist sees just the last row of the head: where the neck comes out.
create or replace function public.ff_hint(p_match uuid)
returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'ff';
  if not found or (select auth.uid()) not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' or m.state ->> 'phase' <> 'bottom' or (select auth.uid()) = (m.state ->> 'top')::uuid then return null; end if;
  return (select substr(pixels, 609, 32) from public.ff_secrets where match_id = p_match and round = (m.state ->> 'round')::integer and part = 'top');
end;
$$;

create or replace function public.ff_name(p_match uuid, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'ff');
  v_me  uuid := (select auth.uid());
  v_n   text := left(btrim(coalesce(p_name, '')), 30);
  v_st  jsonb := m.state;
  v_cs  jsonb;
begin
  if m.state ->> 'phase' <> 'name' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_n = '' then raise exception 'bad_name' using errcode = 'P0001'; end if;
  v_st := jsonb_set(v_st, array['names', v_me::text], to_jsonb(v_n));
  if (select count(*) from jsonb_object_keys(v_st -> 'names')) >= 2 then
    v_cs := jsonb_set(v_st -> 'creatures', array[(jsonb_array_length(v_st -> 'creatures') - 1)::text, 'names'], v_st -> 'names');
    v_st := v_st || jsonb_build_object('phase', 'named', 'creatures', v_cs);
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

create or replace function public.ff_next(p_match uuid, p_round integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'ff');
begin
  if m.state ->> 'phase' <> 'named' or (m.state ->> 'round')::integer <> p_round then return; end if;
  if p_round >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state, true);
    return;
  end if;
  perform public.gm_set(p_match, m.state || jsonb_build_object('round', p_round + 1, 'phase', 'top', 'names', '{}'::jsonb,
    'top', case when (m.state ->> 'top')::uuid = m.player_a then m.player_b else m.player_a end, 'last', jsonb_build_object('kind', 'round')));
end;
$$;

-- ---------------------------------------------------------------------------
-- Lantern and Map. Tiles are indexed y * w + x (0-based); '#' wall, '.' floor.
-- ---------------------------------------------------------------------------
create or replace function public.lm_path(p_grid text, p_w integer, p_from integer, p_to integer)
returns integer[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_par integer[] := array_fill(-1, array[p_w * p_w]);
  v_q   integer[] := array[p_from];
  v_h   integer := 1;
  v_cur integer;
  v_nb  integer;
  v_d   integer;
  v_x   integer;
  v_path integer[] := '{}';
begin
  v_par[p_from + 1] := p_from;
  while v_h <= cardinality(v_q) loop
    v_cur := v_q[v_h];
    v_h := v_h + 1;
    exit when v_cur = p_to;
    foreach v_d in array array[-1, 1, -p_w, p_w] loop
      v_nb := v_cur + v_d;
      v_x := v_cur % p_w;
      if v_nb < 0 or v_nb >= p_w * p_w then continue; end if;
      if v_d = -1 and v_x = 0 then continue; end if;
      if v_d = 1 and v_x = p_w - 1 then continue; end if;
      if substr(p_grid, v_nb + 1, 1) = '#' or v_par[v_nb + 1] <> -1 then continue; end if;
      v_par[v_nb + 1] := v_cur;
      v_q := v_q || v_nb;
    end loop;
  end loop;
  if v_par[p_to + 1] = -1 then return '{}'; end if;
  v_cur := p_to;
  loop
    v_path := v_cur || v_path;
    exit when v_cur = p_from;
    v_cur := v_par[v_cur + 1];
  end loop;
  return v_path;
end;
$$;

-- A fresh maze for a level: cells n x n with n = 4 + level, a few extra openings so there are loops,
-- one key far from the start, a door in the far corner, and traps that are never on the shortest routes.
create or replace function public.lm_gen(p_level integer)
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  n      integer := 4 + p_level;
  w      integer := 2 * n + 1;
  g      text[] := array_fill('#'::text, array[w * w]);
  vis    boolean[] := array_fill(false, array[n * n]);
  stack  integer[] := array[0];
  cur    integer;
  cx     integer;
  cy     integer;
  opts   integer[];
  pick   integer;
  dx     integer;
  dy     integer;
  nx     integer;
  ny     integer;
  i      integer;
  v_start  integer := w + 1;
  v_exit integer := (w - 2) * w + (w - 2);
  v_key  integer;
  v_grid text;
  v_safe integer[];
  v_trap integer[] := '{}';
  v_t    integer;
  tries  integer := 0;
  want   integer := 2 + p_level * 2;
begin
  vis[1] := true;
  g[v_start + 1] := '.';
  while cardinality(stack) > 0 loop
    cur := stack[cardinality(stack)];
    cx := cur % n;
    cy := cur / n;
    opts := '{}';
    if cx > 0 and not vis[cur - 1 + 1] then opts := opts || 0; end if;
    if cx < n - 1 and not vis[cur + 1 + 1] then opts := opts || 1; end if;
    if cy > 0 and not vis[cur - n + 1] then opts := opts || 2; end if;
    if cy < n - 1 and not vis[cur + n + 1] then opts := opts || 3; end if;
    if cardinality(opts) = 0 then
      stack := stack[1:cardinality(stack) - 1];
    else
      pick := opts[1 + floor(random() * cardinality(opts))::integer];
      dx := case pick when 0 then -1 when 1 then 1 else 0 end;
      dy := case pick when 2 then -1 when 3 then 1 else 0 end;
      nx := cx + dx;
      ny := cy + dy;
      g[(2 * cy + 1 + dy) * w + (2 * cx + 1 + dx) + 1] := '.';
      g[(2 * ny + 1) * w + (2 * nx + 1) + 1] := '.';
      vis[ny * n + nx + 1] := true;
      stack := stack || (ny * n + nx);
    end if;
  end loop;
  -- loops: knock out a few walls between two floor tiles
  for i in 1..(n + p_level) loop
    cx := 1 + floor(random() * (w - 2))::integer;
    cy := 1 + floor(random() * (w - 2))::integer;
    if (cx + cy) % 2 = 1 and g[cy * w + cx + 1] = '#' then
      if (cx % 2 = 0 and g[cy * w + cx - 1 + 1] = '.' and g[cy * w + cx + 1 + 1] = '.')
         or (cy % 2 = 0 and g[(cy - 1) * w + cx + 1] = '.' and g[(cy + 1) * w + cx + 1] = '.') then
        g[cy * w + cx + 1] := '.';
      end if;
    end if;
  end loop;
  v_grid := array_to_string(g, '');
  -- the key: a floor tile well away from the start and the door
  select t into v_key from (
    select i2 as t from generate_series(0, w * w - 1) i2
     where substr(v_grid, i2 + 1, 1) = '.' and i2 <> v_start and i2 <> v_exit
       and abs((i2 % w) - 1) + abs((i2 / w) - 1) >= w / 2 and abs((i2 % w) - (w - 2)) + abs((i2 / w) - (w - 2)) >= 4
     order by random() limit 1) k;
  if v_key is null then v_key := (w - 2) * w + 1; end if;
  v_safe := public.lm_path(v_grid, w, v_start, v_key) || public.lm_path(v_grid, w, v_key, v_exit);
  while cardinality(v_trap) < want and tries < 400 loop
    tries := tries + 1;
    v_t := floor(random() * w * w)::integer;
    if substr(v_grid, v_t + 1, 1) = '.' and v_t <> v_start and v_t <> v_exit and v_t <> v_key
       and not (v_t = any (v_safe)) and not (v_t = any (v_trap)) and not (v_t in (v_start + 1, v_start + w)) then
      v_trap := v_trap || v_t;
    end if;
  end loop;
  return jsonb_build_object('w', w, 'grid', v_grid, 'key', v_key, 'exit', v_exit, 'traps', to_jsonb(v_trap), 'start', v_start);
end;
$$;
revoke all on function public.lm_gen(integer) from public, anon, authenticated;

-- Lights the tiles within two steps (square) of pos in the walker's memory.
create or replace function public.lm_reveal(p_grid text, p_w integer, p_seen text, p_pos integer, p_key integer, p_exit integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  px integer := p_pos % p_w;
  py integer := p_pos / p_w;
  x  integer;
  y  integer;
  i  integer;
  c  text;
  s  text := p_seen;
begin
  for y in greatest(0, py - 2)..least(p_w - 1, py + 2) loop
    for x in greatest(0, px - 2)..least(p_w - 1, px + 2) loop
      i := y * p_w + x;
      c := substr(p_grid, i + 1, 1);
      if i = p_exit then c := 'E'; elsif p_key is not null and i = p_key then c := 'K'; end if;
      s := overlay(s placing c from i + 1 for 1);
    end loop;
  end loop;
  return s;
end;
$$;

create or replace function public.lm_setup(p_match uuid, p_level integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_l jsonb := public.lm_gen(p_level);
  w   integer := (v_l ->> 'w')::integer;
begin
  insert into public.lm_secrets (match_id, w, grid, traps, burnt, key_idx, exit_idx, seen)
  values (p_match, w, v_l ->> 'grid', v_l -> 'traps', '[]'::jsonb, (v_l ->> 'key')::integer, (v_l ->> 'exit')::integer,
          public.lm_reveal(v_l ->> 'grid', w, repeat(' ', w * w), (v_l ->> 'start')::integer, (v_l ->> 'key')::integer, (v_l ->> 'exit')::integer))
  on conflict (match_id) do update set w = excluded.w, grid = excluded.grid, traps = excluded.traps, burnt = '[]'::jsonb,
    key_idx = excluded.key_idx, exit_idx = excluded.exit_idx, seen = excluded.seen;
  return v_l;
end;
$$;
revoke all on function public.lm_setup(uuid, integer) from public, anon, authenticated;

-- What this player may see of the maze.
create or replace function public.lm_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
  s public.lm_secrets;
  v_me uuid := (select auth.uid());
begin
  select * into m from public.game_matches where id = p_match and game = 'lm';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  select * into s from public.lm_secrets where match_id = p_match;
  if not found then return null; end if;
  if v_me = (m.state ->> 'walker')::uuid then
    return jsonb_build_object('role', 'walk', 'w', s.w, 'seen', s.seen, 'burnt', s.burnt);
  end if;
  return jsonb_build_object('role', 'nav', 'w', s.w, 'grid', s.grid, 'key', s.key_idx, 'exit', s.exit_idx, 'traps', s.traps, 'burnt', s.burnt, 'seen', s.seen);
end;
$$;

create or replace function public.lm_move(p_match uuid, p_dir text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'lm');
  s     public.lm_secrets;
  v_me  uuid := (select auth.uid());
  v_st  jsonb := m.state;
  v_pos integer := (m.state ->> 'pos')::integer;
  v_new integer;
  v_x   integer;
  v_l   jsonb;
  v_lvl integer := (m.state ->> 'level')::integer;
  v_h   integer := (m.state ->> 'hearts')::integer;
begin
  if v_me <> (m.state ->> 'walker')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into s from public.lm_secrets where match_id = p_match for update;
  v_x := v_pos % s.w;
  v_new := case p_dir when 'l' then v_pos - 1 when 'r' then v_pos + 1 when 'u' then v_pos - s.w when 'd' then v_pos + s.w else -1 end;
  if v_new < 0 or v_new >= s.w * s.w or (p_dir = 'l' and v_x = 0) or (p_dir = 'r' and v_x = s.w - 1) then raise exception 'wall' using errcode = 'P0001'; end if;
  if substr(s.grid, v_new + 1, 1) = '#' then raise exception 'wall' using errcode = 'P0001'; end if;
  v_st := v_st || jsonb_build_object('pos', v_new, 'moves', (m.state ->> 'moves')::integer + 1, 'last', jsonb_build_object('kind', 'step'));
  update public.lm_secrets set seen = public.lm_reveal(s.grid, s.w, s.seen, v_new, s.key_idx, s.exit_idx) where match_id = p_match;

  if s.traps @> to_jsonb(v_new) then
    v_h := v_h - 1;
    update public.lm_secrets set traps = (select coalesce(jsonb_agg(t), '[]'::jsonb) from jsonb_array_elements(s.traps) t where t <> to_jsonb(v_new)),
                                  burnt = burnt || to_jsonb(v_new) where match_id = p_match;
    v_st := v_st || jsonb_build_object('hearts', v_h, 'last', jsonb_build_object('kind', 'trap'));
    if v_h <= 0 then
      perform public.coop_finish(p_match, v_st || jsonb_build_object('last', jsonb_build_object('kind', 'lost')), false);
      return;
    end if;
  elsif s.key_idx is not null and v_new = s.key_idx then
    update public.lm_secrets set key_idx = null, seen = overlay(seen placing '.' from v_new + 1 for 1) where match_id = p_match;
    v_st := v_st || jsonb_build_object('has_key', true, 'last', jsonb_build_object('kind', 'key'));
  elsif v_new = s.exit_idx then
    if (m.state ->> 'has_key')::boolean then
      if v_lvl >= (m.state ->> 'levels')::integer then
        perform public.coop_finish(p_match, v_st || jsonb_build_object('last', jsonb_build_object('kind', 'won')), true);
        return;
      end if;
      v_l := public.lm_setup(p_match, v_lvl + 1);
      v_st := v_st || jsonb_build_object('level', v_lvl + 1, 'w', (v_l ->> 'w')::integer, 'pos', (v_l ->> 'start')::integer, 'has_key', false,
        'hearts', least(5, v_h + 1), 'walker', case when (m.state ->> 'walker')::uuid = m.player_a then m.player_b else m.player_a end,
        'last', jsonb_build_object('kind', 'level', 'level', v_lvl + 1));
    else
      v_st := v_st || jsonb_build_object('last', jsonb_build_object('kind', 'door'));
    end if;
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

-- ---------------------------------------------------------------------------
-- Match creation and the invite: the 0018 versions plus the three new games.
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.dt_word(uuid), public.dt_stroke(uuid, integer, integer, text), public.dt_undo(uuid, boolean), public.dt_guess(uuid, text),
  public.dt_check(uuid), public.dt_next(uuid, integer), public.ff_submit(uuid, text), public.ff_hint(uuid), public.ff_name(uuid, text),
  public.ff_next(uuid, integer), public.lm_view(uuid), public.lm_move(uuid, text) from public, anon, authenticated;
grant execute on function public.dt_word(uuid), public.dt_stroke(uuid, integer, integer, text), public.dt_undo(uuid, boolean), public.dt_guess(uuid, text),
  public.dt_check(uuid), public.dt_next(uuid, integer), public.ff_submit(uuid, text), public.ff_hint(uuid), public.ff_name(uuid, text),
  public.ff_next(uuid, integer), public.lm_view(uuid), public.lm_move(uuid, text) to authenticated;
