-- April 0031 — Harbor Lights.
--
--   hl  Harbor Lights  co-op, one night per match. Two lighthouse keepers guide eight ships through the fog.
--                      The Watcher sees the sea (each ship's kind, trouble, or that it is a ghost) and has a lamp
--                      of coloured flashes (a signal is 1 to 3 flashes). The Pilot sees the harbour board and
--                      only the lamp. Nobody tells them what a signal means: they invent the language, and the
--                      Codebook (hl_codes) remembers every signal that worked. Roles swap each night; each cleared
--                      night makes the next one harder (more kinds, trouble flags, a fourth colour, ghost ships).
--
-- A signal takes 0.85 s per flash to play, and the Pilot cannot send a ship in until the lamp has finished.
-- Kinds are 0..5 (fishing boat, ferry, cargo ship, yacht, lifeboat, sailing barge); the pictures live in the app.
-- Trouble: 0 fine, 1 low on oil (pull the buoy lever), 2 taking water (ring the bell). A ghost ship must be waved off.
-- The truth about each ship lives in hl_secrets (no client access); only the Watcher can read the current ship.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl'));

create table public.hl_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  plan     jsonb not null
);
alter table public.hl_secrets enable row level security;
revoke all on public.hl_secrets from public, anon, authenticated;

-- The Codebook: for each room, every signal and what it turned out to mean.
-- meaning: 'k0'..'k5' (a kind), 'k2:oil', 'k2:water' (kind plus trouble) or 'ghost'.
create table public.hl_codes (
  room_id  uuid not null references public.shared_rooms (id) on delete cascade,
  signal   text not null check (signal ~ '^[artw]{1,3}$'),
  meaning  text not null,
  hits     integer not null default 0,
  misses   integer not null default 0,
  name     text,
  first_at timestamptz not null default now(),
  last_at  timestamptz not null default now(),
  primary key (room_id, signal, meaning)
);
alter table public.hl_codes enable row level security;
create policy hl_codes_select_members on public.hl_codes for select to authenticated using (public.is_room_member(room_id));
revoke all on public.hl_codes from public, anon, authenticated;
grant select on public.hl_codes to authenticated;

create or replace function public.hl_ms()
returns bigint
language sql
volatile
set search_path = ''
as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

-- What each night asks for.
create or replace function public.hl_night_cfg(p_night integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case
    when p_night <= 1 then jsonb_build_object('kinds', 3, 'trouble', false, 'ghosts', false, 'palette', 'art', 'secs', 14)
    when p_night = 2 then jsonb_build_object('kinds', 6, 'trouble', false, 'ghosts', false, 'palette', 'art', 'secs', 13)
    when p_night = 3 then jsonb_build_object('kinds', 6, 'trouble', true, 'ghosts', false, 'palette', 'art', 'secs', 13)
    when p_night = 4 then jsonb_build_object('kinds', 6, 'trouble', true, 'ghosts', false, 'palette', 'artw', 'secs', 11)
    else jsonb_build_object('kinds', 6, 'trouble', true, 'ghosts', true, 'palette', 'artw', 'secs', greatest(8, 10 - (p_night - 5)))
  end
$$;

create or replace function public.hl_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_night integer;
  v_cfg   jsonb;
  v_k     integer;
  v_prev  jsonb;
  v_w     uuid;
  v_p     uuid;
  v_seq   integer[] := '{}';
  v_gh    integer[] := '{}';
  v_plan  jsonb := '[]'::jsonb;
  v_dock  jsonb;
  v_i     integer;
  v_g     boolean;
  v_t     integer;
  v_id    uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  select count(*) + 1 into v_night from public.game_matches
   where room_id = p_room and game = 'hl' and status = 'finished' and coalesce((state ->> 'ok')::boolean, false);
  v_cfg := public.hl_night_cfg(v_night);
  v_k := (v_cfg ->> 'kinds')::integer;

  select state into v_prev from public.game_matches where room_id = p_room and game = 'hl' and status = 'finished' order by finished_at desc limit 1;
  v_w := case when v_prev is null then (case when random() < 0.5 then p_a else p_b end) else (v_prev ->> 'pilot')::uuid end;
  if v_w not in (p_a, p_b) then v_w := p_a; end if;
  v_p := case when v_w = p_a then p_b else p_a end;

  while coalesce(array_length(v_seq, 1), 0) < 8 loop
    v_seq := v_seq || (select array_agg(k order by random()) from generate_series(0, v_k - 1) k);
  end loop;
  if (v_cfg ->> 'ghosts')::boolean then
    select array_agg(i) into v_gh from (select i from generate_series(1, 7) i order by random() limit 2) q;
  end if;
  for v_i in 0..7 loop
    v_g := v_i = any (v_gh);
    v_t := case when (v_cfg ->> 'trouble')::boolean and not v_g and random() < 0.4 then 1 + (random() < 0.5)::integer else 0 end;
    v_plan := v_plan || jsonb_build_array(jsonb_build_object('kind', v_seq[v_i + 1], 'trouble', v_t, 'ghost', v_g));
  end loop;
  select to_jsonb(array_agg(k order by random())) into v_dock from generate_series(0, v_k - 1) k;

  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'hl', p_a, p_b, null,
          jsonb_build_object('night', v_night, 'watcher', v_w, 'pilot', v_p, 'phase', 'huddle', 'ready', '{}'::jsonb,
                             'ship', -1, 'ships', 8, 'kinds', v_k, 'trouble', (v_cfg ->> 'trouble')::boolean, 'ghosts', (v_cfg ->> 'ghosts')::boolean,
                             'palette', v_cfg ->> 'palette', 'secs', (v_cfg ->> 'secs')::integer, 'dock_order', v_dock,
                             'ship_at', 0, 'deadline', 0, 'signal', null, 'lamp_until', 0, 'again', 0, 'reveal', null, 'reveal_until', 0,
                             'correct', 0, 'len_sum', 0, 'log', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.hl_secrets (match_id, plan) values (v_id, v_plan);
  return v_id;
end;
$$;

-- Both press ready after the huddle; then the first ship appears.
create or replace function public.hl_ready(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'hl');
  v_me uuid := (select auth.uid());
  s    jsonb := m.state;
  v_at bigint;
begin
  if s ->> 'phase' <> 'huddle' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  s := jsonb_set(s, array['ready', v_me::text], 'true'::jsonb);
  if (s -> 'ready' ->> m.player_a::text) = 'true' and (s -> 'ready' ->> m.player_b::text) = 'true' then
    v_at := public.hl_ms() + 2500;
    s := s || jsonb_build_object('phase', 'sea', 'ship', 0, 'ship_at', v_at, 'deadline', v_at + (s ->> 'secs')::bigint * 1000,
                                 'last', jsonb_build_object('kind', 'ship'));
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

-- The Watcher reads the ship in the telescope. Nobody else can.
create or replace function public.hl_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  v_me uuid := (select auth.uid());
  v_i  integer;
  v_t  jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'hl';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  v_i := (m.state ->> 'ship')::integer;
  if v_me <> (m.state ->> 'watcher')::uuid or m.state ->> 'phase' <> 'sea' or v_i < 0 then
    return jsonb_build_object('role', case when v_me = (m.state ->> 'watcher')::uuid then 'watcher' else 'pilot' end);
  end if;
  select plan -> v_i into v_t from public.hl_secrets where match_id = p_match;
  return jsonb_build_object('role', 'watcher', 'ship', v_i, 'kind', (v_t ->> 'kind')::integer, 'trouble', (v_t ->> 'trouble')::integer, 'ghost', (v_t ->> 'ghost')::boolean);
end;
$$;

-- The Watcher flashes the lamp: 1 to 3 flashes of a=amber r=rose t=teal (w=white from night 4).
create or replace function public.hl_signal(p_match uuid, p_seq text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'hl');
  v_me uuid := (select auth.uid());
  s    jsonb := m.state;
  v_n  bigint := public.hl_ms();
  v_q  text := lower(btrim(coalesce(p_seq, '')));
begin
  if v_me <> (s ->> 'watcher')::uuid then raise exception 'not_watcher' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'sea' or s -> 'reveal' <> 'null'::jsonb then raise exception 'no_ship' using errcode = 'P0001'; end if;
  if v_n < (s ->> 'ship_at')::bigint then raise exception 'not_yet' using errcode = 'P0001'; end if;
  if v_n >= (s ->> 'deadline')::bigint then raise exception 'too_late' using errcode = 'P0001'; end if;
  if v_q !~ '^[artw]{1,3}$' or (v_q ~ 'w' and s ->> 'palette' <> 'artw') then raise exception 'bad_signal' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, s || jsonb_build_object('signal', jsonb_build_object('seq', v_q, 'at', v_n, 'n', coalesce((s -> 'signal' ->> 'n')::integer, 0) + 1),
                                                        'again', 0,
                                                        'lamp_until', v_n + char_length(v_q) * 850 + 400, 'last', jsonb_build_object('kind', 'signal')));
end;
$$;

-- The Pilot asks to hear it again. It costs two seconds.
create or replace function public.hl_again(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'hl');
  v_me uuid := (select auth.uid());
  s    jsonb := m.state;
  v_n  bigint := public.hl_ms();
begin
  if v_me <> (s ->> 'pilot')::uuid then raise exception 'not_pilot' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'sea' or s -> 'reveal' <> 'null'::jsonb then raise exception 'no_ship' using errcode = 'P0001'; end if;
  if v_n < (s ->> 'ship_at')::bigint then raise exception 'not_yet' using errcode = 'P0001'; end if;
  if v_n >= (s ->> 'deadline')::bigint then raise exception 'too_late' using errcode = 'P0001'; end if;
  if coalesce((s ->> 'again_used')::integer, 0) >= 2 then raise exception 'bad_signal' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, s || jsonb_build_object('again', 1, 'again_used', coalesce((s ->> 'again_used')::integer, 0) + 1,
                                                        'deadline', (s ->> 'deadline')::bigint - 2000, 'signal', null, 'lamp_until', 0, 'last', jsonb_build_object('kind', 'again')));
end;
$$;

-- Settle the current ship (the Pilot's call, or time ran out): reveal the truth and teach the Codebook.
create or replace function public.hl_settle(p_match uuid, p_kind integer, p_buoy boolean, p_bell boolean, p_timeout boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  s       jsonb;
  v_i     integer;
  v_t     jsonb;
  v_tk    integer;
  v_tr    integer;
  v_ghost boolean;
  v_ok    boolean := false;
  v_mean  text;
  v_sig   text;
begin
  select * into m from public.game_matches where id = p_match;
  s := m.state;
  v_i := (s ->> 'ship')::integer;
  select plan -> v_i into v_t from public.hl_secrets where match_id = p_match;
  v_tk := (v_t ->> 'kind')::integer;
  v_tr := (v_t ->> 'trouble')::integer;
  v_ghost := (v_t ->> 'ghost')::boolean;
  if not p_timeout then
    if v_ghost then
      v_ok := p_kind = -1 and not p_buoy and not p_bell;
    else
      v_ok := p_kind = v_tk and p_buoy = (v_tr = 1) and p_bell = (v_tr = 2);
    end if;
  end if;
  v_mean := case when v_ghost then 'ghost' else 'k' || v_tk || case v_tr when 1 then ':oil' when 2 then ':water' else '' end end;
  v_sig := s -> 'signal' ->> 'seq';
  if v_sig is not null then
    insert into public.hl_codes (room_id, signal, meaning, hits, misses)
    values (m.room_id, v_sig, v_mean, case when v_ok then 1 else 0 end, case when v_ok then 0 else 1 end)
    on conflict (room_id, signal, meaning) do update
      set hits = public.hl_codes.hits + excluded.hits, misses = public.hl_codes.misses + excluded.misses, last_at = now();
  end if;
  perform public.gm_set(p_match, s || jsonb_build_object(
    'reveal', jsonb_build_object('ship', v_i, 'kind', v_tk, 'trouble', v_tr, 'ghost', v_ghost, 'ok', v_ok, 'timeout', p_timeout,
                                 'signal', v_sig, 'chosen', jsonb_build_object('kind', p_kind, 'buoy', p_buoy, 'bell', p_bell)),
    'reveal_until', public.hl_ms() + 3200,
    'correct', (s ->> 'correct')::integer + case when v_ok then 1 else 0 end,
    'len_sum', (s ->> 'len_sum')::integer + coalesce(char_length(v_sig), 0),
    'log', (s -> 'log') || jsonb_build_array(jsonb_build_object('i', v_i, 'signal', v_sig, 'meaning', v_mean, 'ok', v_ok)),
    'last', jsonb_build_object('kind', 'reveal')));
end;
$$;

-- The Pilot sends the ship to the dock showing its picture (p_kind), with the levers they pulled. -1 waves it off.
create or replace function public.hl_act(p_match uuid, p_ship integer, p_kind integer, p_buoy boolean, p_bell boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'hl');
  v_me uuid := (select auth.uid());
  s    jsonb := m.state;
  v_n  bigint := public.hl_ms();
begin
  if v_me <> (s ->> 'pilot')::uuid then raise exception 'not_pilot' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'sea' or s -> 'reveal' <> 'null'::jsonb or p_ship is distinct from (s ->> 'ship')::integer then raise exception 'no_ship' using errcode = 'P0001'; end if;
  if v_n < (s ->> 'ship_at')::bigint then raise exception 'not_yet' using errcode = 'P0001'; end if;
  if v_n >= (s ->> 'deadline')::bigint then raise exception 'too_late' using errcode = 'P0001'; end if;
  if v_n < coalesce((s ->> 'lamp_until')::bigint, 0) then raise exception 'lamp_busy' using errcode = 'P0001'; end if;
  if p_kind is null or p_kind < -1 or p_kind >= (s ->> 'kinds')::integer then raise exception 'bad_signal' using errcode = 'P0001'; end if;
  if p_kind = -1 and not (s ->> 'ghosts')::boolean then raise exception 'bad_signal' using errcode = 'P0001'; end if;
  perform public.hl_settle(p_match, p_kind, coalesce(p_buoy, false) and (s ->> 'trouble')::boolean, coalesce(p_bell, false) and (s ->> 'trouble')::boolean, false);
end;
$$;

-- Moves the night along: a ship that ran out of time counts as missed, a finished reveal brings the next ship
-- (or ends the night). Either player's screen calls it; calling it twice does no harm.
create or replace function public.hl_tick(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'hl');
  s    jsonb := m.state;
  v_n  bigint := public.hl_ms();
  v_at bigint;
begin
  if s ->> 'phase' <> 'sea' then return; end if;
  if s -> 'reveal' = 'null'::jsonb then
    if v_n >= (s ->> 'deadline')::bigint then perform public.hl_settle(p_match, null, false, false, true); end if;
    return;
  end if;
  if v_n < (s ->> 'reveal_until')::bigint then return; end if;
  if (s ->> 'ship')::integer < (s ->> 'ships')::integer - 1 then
    v_at := v_n + 800;
    perform public.gm_set(p_match, s || jsonb_build_object('ship', (s ->> 'ship')::integer + 1, 'ship_at', v_at,
                                                          'deadline', v_at + (s ->> 'secs')::bigint * 1000, 'signal', null, 'lamp_until', 0, 'again', 0, 'again_used', 0,
                                                          'reveal', null, 'last', jsonb_build_object('kind', 'ship')));
  else
    perform public.coop_finish(p_match, s || jsonb_build_object('phase', 'done',
      'brevity', (s ->> 'len_sum')::numeric / (s ->> 'ships')::numeric <= 2.0, 'last', jsonb_build_object('kind', 'night')),
      (s ->> 'correct')::integer >= 6);
  end if;
end;
$$;

-- Either of you can give a Codebook entry a name.
create or replace function public.hl_name_code(p_signal text, p_meaning text, p_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  update public.hl_codes set name = nullif(left(btrim(coalesce(p_name, '')), 24), '')
   where room_id = v_room and signal = p_signal and meaning = p_meaning;
end;
$$;

-- ---------------------------------------------------------------------------
-- Invites
-- ---------------------------------------------------------------------------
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl') then
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game in ('rn', 'du', 'pl') then return public.rt_create_match(v_game, r.room_id, r.from_user, v_uid); end if;
  if v_game = 'ms' then return public.ms_create(r.room_id, r.from_user, v_uid, coalesce(r.payload ->> 'mode', 'duel')); end if;
  if v_game = 'hl' then return public.hl_create(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.hl_ms(), public.hl_night_cfg(integer), public.hl_create(uuid, uuid, uuid), public.hl_settle(uuid, integer, boolean, boolean, boolean),
  public.hl_ready(uuid), public.hl_view(uuid), public.hl_signal(uuid, text), public.hl_again(uuid), public.hl_act(uuid, integer, integer, boolean, boolean),
  public.hl_tick(uuid), public.hl_name_code(text, text, text), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.hl_ready(uuid), public.hl_view(uuid), public.hl_signal(uuid, text), public.hl_again(uuid),
  public.hl_act(uuid, integer, integer, boolean, boolean), public.hl_tick(uuid), public.hl_name_code(text, text, text), public.game_accept_invite(uuid) to authenticated;
