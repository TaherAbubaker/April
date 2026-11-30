-- April 0026 — Forecast, Four Seasons, Under the Cushion.
--
--   fs  Forecast            co-op. Five days. Each of you sees half of the clues about tomorrow's weather (sky and wind /
--                           air and temperature), so you have to talk. Each picks a forecast in secret; seven right out of ten wins.
--   sn  Four Seasons        a 7x7 garden, 32 turns. Spring: plant. Summer: grow next to your own. Autumn: pull up one of theirs.
--                           Winter: shelter a new plant, and after winter the frost takes every plant standing alone.
--   uc  Under the Cushion   co-op. One hides a love note in the room, the other has three guesses with hot/cold hints.
--                           The note is read when it is found. Four rounds, you swap.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc'));

create table public.fs_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  weather  text not null,
  clues    jsonb not null,
  picks    jsonb not null default '{}'::jsonb
);
alter table public.fs_secrets enable row level security;
revoke all on public.fs_secrets from public, anon, authenticated;

create table public.uc_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  spot     integer not null,
  note     text not null
);
alter table public.uc_secrets enable row level security;
revoke all on public.uc_secrets from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Forecast
-- ---------------------------------------------------------------------------
create or replace function public.fs_deal(p_match uuid, p_round integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches;
  v_w   text := (array['clear', 'cloudy', 'rain', 'snow', 'breeze'])[1 + floor(random() * 5)::integer];
  v_sky text := case when v_w in ('clear', 'breeze') then 'bright' else 'grey' end;
  v_air text := case when v_w in ('rain', 'snow') then 'wet' else 'dry' end;
  v_tmp text := case v_w when 'clear' then 'warm' when 'snow' then 'cold' else 'mild' end;
  v_wnd text := case when v_w = 'breeze' then 'windy' else 'still' end;
  v_a   jsonb;
  v_b   jsonb;
  v_fog integer := 1 + floor(random() * 4)::integer;
begin
  select * into m from public.game_matches where id = p_match;
  v_a := jsonb_build_object('sky', v_sky, 'wind', v_wnd);
  v_b := jsonb_build_object('air', v_air, 'temp', v_tmp);
  if p_round >= 3 then
    if v_fog = 1 then v_a := v_a || '{"sky":"?"}'::jsonb;
    elsif v_fog = 2 then v_a := v_a || '{"wind":"?"}'::jsonb;
    elsif v_fog = 3 then v_b := v_b || '{"air":"?"}'::jsonb;
    else v_b := v_b || '{"temp":"?"}'::jsonb; end if;
  end if;
  insert into public.fs_secrets (match_id, weather, clues, picks)
  values (p_match, v_w, jsonb_build_object(m.player_a::text, v_a, m.player_b::text, v_b), '{}'::jsonb)
  on conflict (match_id) do update set weather = excluded.weather, clues = excluded.clues, picks = '{}'::jsonb;
end;
$$;
revoke all on function public.fs_deal(uuid, integer) from public, anon, authenticated;

create or replace function public.fs_clue(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_c  jsonb;
begin
  if not exists (select 1 from public.game_matches where id = p_match and game = 'fs' and v_me in (player_a, player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  select clues -> v_me::text into v_c from public.fs_secrets where match_id = p_match;
  return v_c;
end;
$$;

create or replace function public.fs_pick(p_match uuid, p_weather text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'fs');
  s      public.fs_secrets;
  v_me   uuid := (select auth.uid());
  v_st   jsonb := m.state;
  v_ok   integer := 0;
  v_pick text;
begin
  if m.state ->> 'phase' <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_weather is null or p_weather not in ('clear', 'cloudy', 'rain', 'snow', 'breeze') then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  if (m.state -> 'picked') ? v_me::text then raise exception 'already_picked' using errcode = 'P0001'; end if;
  select * into s from public.fs_secrets where match_id = p_match for update;
  update public.fs_secrets set picks = picks || jsonb_build_object(v_me::text, p_weather) where match_id = p_match returning * into s;
  v_st := jsonb_set(v_st, '{picked}', (v_st -> 'picked') || jsonb_build_object(v_me::text, true));
  if (select count(*) from jsonb_object_keys(s.picks)) = 2 then
    for v_pick in select value from jsonb_each_text(s.picks) loop
      if v_pick = s.weather then v_ok := v_ok + 1; end if;
    end loop;
    v_st := v_st || jsonb_build_object('phase', 'reveal', 'score', (v_st ->> 'score')::integer + v_ok,
      'days', (v_st -> 'days') || jsonb_build_array(jsonb_build_object('weather', s.weather, 'picks', s.picks, 'right', v_ok)),
      'last', jsonb_build_object('kind', 'reveal', 'weather', s.weather, 'right', v_ok));
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

create or replace function public.fs_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'fs');
  v_r  integer := (m.state ->> 'round')::integer;
begin
  if m.state ->> 'phase' <> 'reveal' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_r >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'end')), (m.state ->> 'score')::integer >= 7);
    return;
  end if;
  perform public.fs_deal(p_match, v_r + 1);
  perform public.gm_set(p_match, m.state || jsonb_build_object('round', v_r + 1, 'phase', 'pick', 'picked', '{}'::jsonb, 'last', jsonb_build_object('kind', 'day')));
end;
$$;

-- ---------------------------------------------------------------------------
-- Four Seasons.  Board: 49 chars, '.' empty, 'a' / 'b' plants. Ply 0..31; ply / 2 mod 4 is the season
-- (0 spring, 1 summer, 2 autumn, 3 winter). The first player moves on even plies.
-- ---------------------------------------------------------------------------
create or replace function public.sn_adj(p_board text, p_cell integer, p_ch text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_cell >= 7 and substr(p_board, p_cell - 6, 1) = p_ch)
      or (p_cell < 42 and substr(p_board, p_cell + 8, 1) = p_ch)
      or (p_cell % 7 > 0 and substr(p_board, p_cell, 1) = p_ch)
      or (p_cell % 7 < 6 and substr(p_board, p_cell + 2, 1) = p_ch)
$$;

create or replace function public.sn_frost(p_board text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out text := p_board;
  v_c   text;
begin
  for i in 0..48 loop
    v_c := substr(p_board, i + 1, 1);
    if v_c <> '.' and not public.sn_adj(p_board, i, v_c) then v_out := overlay(v_out placing '.' from i + 1 for 1); end if;
  end loop;
  return v_out;
end;
$$;

create or replace function public.sn_can(p_board text, p_season integer, p_mark text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when p_season = 2 then strpos(p_board, case when p_mark = 'a' then 'b' else 'a' end) > 0 else strpos(p_board, '.') > 0 end
$$;

create or replace function public.sn_count(p_board text, p_ch text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select char_length(p_board) - char_length(replace(p_board, p_ch, ''))
$$;

create or replace function public.sn_move(p_match uuid, p_cell integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'sn');
  v_me    uuid := (select auth.uid());
  v_board text := m.state ->> 'board';
  v_ply   integer := (m.state ->> 'ply')::integer;
  v_first uuid := (m.state ->> 'first')::uuid;
  v_other uuid := case when v_first = m.player_a then m.player_b else m.player_a end;
  v_mark  text := m.state -> 'marks' ->> v_me::text;
  v_opp   text := case when v_mark = 'a' then 'b' else 'a' end;
  v_sea   integer := (v_ply / 2) % 4;
  v_kind  text;
  v_have  boolean := false;
  v_free  boolean := false;
  v_next  uuid;
  v_nm    text;
  v_before integer;
  v_pass  integer := 0;
  v_froze integer := 0;
  v_a     integer;
  v_b     integer;
  v_win   uuid;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_cell is null or p_cell < 0 or p_cell > 48 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if v_sea = 2 then
    if substr(v_board, p_cell + 1, 1) <> v_opp then raise exception 'cell_taken' using errcode = 'P0001'; end if;
    v_board := overlay(v_board placing '.' from p_cell + 1 for 1);
    v_kind := 'harvest';
  else
    if substr(v_board, p_cell + 1, 1) <> '.' then raise exception 'cell_taken' using errcode = 'P0001'; end if;
    if v_sea = 1 then
      -- grow: next to one of your own, unless none of your plants has room
      for i in 0..48 loop
        if substr(v_board, i + 1, 1) = '.' and public.sn_adj(v_board, i, v_mark) then v_free := true; exit; end if;
      end loop;
      if v_free and not public.sn_adj(v_board, p_cell, v_mark) then raise exception 'too_far' using errcode = 'P0001'; end if;
    end if;
    v_board := overlay(v_board placing v_mark from p_cell + 1 for 1);
    v_kind := case v_sea when 0 then 'plant' when 1 then 'grow' else 'shelter' end;
  end if;
  v_before := public.sn_count(v_board, 'a') + public.sn_count(v_board, 'b');
  if v_ply % 8 = 7 then v_board := public.sn_frost(v_board); end if;
  v_ply := v_ply + 1;
  loop
    exit when v_ply >= 32;
    v_next := case when v_ply % 2 = 0 then v_first else v_other end;
    v_nm := m.state -> 'marks' ->> v_next::text;
    exit when public.sn_can(v_board, (v_ply / 2) % 4, v_nm);
    v_pass := v_pass + 1;
    if v_ply % 8 = 7 then v_board := public.sn_frost(v_board); end if;
    v_ply := v_ply + 1;
  end loop;
  v_froze := greatest(0, v_before - (public.sn_count(v_board, 'a') + public.sn_count(v_board, 'b')));
  v_have := v_ply >= 32;
  if v_have then
    v_a := public.sn_count(v_board, 'a');
    v_b := public.sn_count(v_board, 'b');
    v_win := case when v_a = v_b then null when (v_a > v_b) = ((m.state -> 'marks' ->> v_first::text) = 'a') then v_first else v_other end;
    perform public.game_finish(p_match, v_win, m.state || jsonb_build_object('board', v_board, 'ply', 32,
      'last', jsonb_build_object('kind', v_kind, 'by', v_me, 'cell', p_cell, 'frozen', v_froze, 'passed', v_pass)));
    return;
  end if;
  perform public.gm_set_turn(p_match, m.state || jsonb_build_object('board', v_board, 'ply', v_ply,
    'last', jsonb_build_object('kind', v_kind, 'by', v_me, 'cell', p_cell, 'frozen', v_froze, 'passed', v_pass)), v_next);
end;
$$;

-- ---------------------------------------------------------------------------
-- Under the Cushion.  Twelve hiding places in a 4x3 grid; hot / warm / cool / cold by distance.
-- ---------------------------------------------------------------------------
create or replace function public.uc_hide(p_match uuid, p_spot integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_me uuid := (select auth.uid());
  v_n  text := btrim(coalesce(p_note, ''));
begin
  if v_me <> (m.state ->> 'hider')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'hide' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_spot is null or p_spot < 0 or p_spot > 11 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if char_length(v_n) < 1 or char_length(v_n) > 140 then raise exception 'bad_note' using errcode = 'P0001'; end if;
  insert into public.uc_secrets (match_id, spot, note) values (p_match, p_spot, v_n)
  on conflict (match_id) do update set spot = excluded.spot, note = excluded.note;
  perform public.gm_set(p_match, m.state || jsonb_build_object('phase', 'seek', 'guesses', '[]'::jsonb, 'last', jsonb_build_object('kind', 'hidden')));
end;
$$;

create or replace function public.uc_seek(p_match uuid, p_spot integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'uc');
  s     public.uc_secrets;
  v_me  uuid := (select auth.uid());
  v_g   jsonb := m.state -> 'guesses';
  v_d   integer;
  v_heat text;
  v_st  jsonb;
begin
  if v_me = (m.state ->> 'hider')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'seek' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_spot is null or p_spot < 0 or p_spot > 11 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(v_g) x where (x ->> 'spot')::integer = p_spot) then raise exception 'cell_taken' using errcode = 'P0001'; end if;
  select * into s from public.uc_secrets where match_id = p_match;
  v_d := abs(s.spot % 4 - p_spot % 4) + abs(s.spot / 4 - p_spot / 4);
  v_heat := case when v_d = 0 then 'found' when v_d = 1 then 'hot' when v_d = 2 then 'warm' when v_d = 3 then 'cool' else 'cold' end;
  v_g := v_g || jsonb_build_array(jsonb_build_object('spot', p_spot, 'heat', v_heat));
  v_st := m.state || jsonb_build_object('guesses', v_g, 'last', jsonb_build_object('kind', 'guess', 'heat', v_heat));
  if v_d = 0 then
    v_st := v_st || jsonb_build_object('phase', 'found', 'found', (m.state ->> 'found')::integer + 1, 'spot', s.spot, 'note', s.note);
  elsif jsonb_array_length(v_g) >= (m.state ->> 'tries')::integer then
    v_st := v_st || jsonb_build_object('phase', 'missed', 'spot', s.spot, 'note', s.note);
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

create or replace function public.uc_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_r  integer := (m.state ->> 'round')::integer;
  v_h  uuid := (m.state ->> 'hider')::uuid;
begin
  if m.state ->> 'phase' not in ('found', 'missed') then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_r >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'end')), (m.state ->> 'found')::integer >= 3);
    return;
  end if;
  perform public.gm_set(p_match, (m.state - 'spot' - 'note') || jsonb_build_object('round', v_r + 1, 'phase', 'hide', 'guesses', '[]'::jsonb,
    'hider', case when v_h = m.player_a then m.player_b else m.player_a end, 'last', jsonb_build_object('kind', 'round')));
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
  elsif p_game = 'fs' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'rounds', 5, 'phase', 'pick', 'picked', '{}'::jsonb, 'score', 0, 'days', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'sn' then
    v_state := jsonb_build_object('board', repeat('.', 49), 'ply', 0, 'plies', 32, 'first', v_first, 'marks', jsonb_build_object(v_first::text, 'a', v_other::text, 'b'),
                                  'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'uc' then
    v_turn := null;
    v_state := jsonb_build_object('round', 1, 'rounds', 4, 'phase', 'hide', 'hider', v_first, 'guesses', '[]'::jsonb, 'tries', 3, 'found', 0, 'last', jsonb_build_object('kind', 'start'));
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
  elsif p_game = 'fs' then
    perform public.fs_deal(v_id, 1);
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc') then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.fs_clue(uuid), public.fs_pick(uuid, text), public.fs_next(uuid), public.sn_move(uuid, integer),
  public.uc_hide(uuid, integer, text), public.uc_seek(uuid, integer), public.uc_next(uuid) from public, anon, authenticated;
grant execute on function public.fs_clue(uuid), public.fs_pick(uuid, text), public.fs_next(uuid), public.sn_move(uuid, integer),
  public.uc_hide(uuid, integer, text), public.uc_seek(uuid, integer), public.uc_next(uuid) to authenticated;
