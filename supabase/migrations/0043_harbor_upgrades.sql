-- April 0043 — Harbor Lights upgrades.
--
--   * hl_nights    A page of the Logbook for every finished night (kept by the server when a night ends).
--   * Night modes  From night 2 the nights cycle: a story night, then Silent, then Trust, then a plain night.
--                  At most ONE twist per night, and the harbour master says so in the huddle.
--                    beat    a little story (words only, the rules stay the same)
--                    silent  no talking even in the huddle: only the Codebook (needs 4 agreed signals, else a plain night)
--                    trust   the Pilot may ask for a repeat three times a night, free of time (three hearts)
--   * Passengers   Some nights one ship carries a passenger. Dock them right and a keepsake lands in the Scrapbook.
--   * Dawn         When a night ends the server writes the summary (ships home, best streak, saving signal, confusing signal).
--
-- Night 1 is untouched, difficulty does not change: modes only change what is asked of the Pilot's repeat button,
-- whether you may talk, and add story. The lighthouse milestones are worked out from hl_nights in the app.

create table public.hl_nights (
  match_id    uuid primary key references public.game_matches (id) on delete cascade,
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  night       integer not null,
  ok          boolean not null,
  correct     integer not null,
  ships       integer not null default 8,
  mod         text not null default 'none',
  beat        integer,
  best_streak integer not null default 0,
  hearts_left integer,
  dawn        jsonb not null default '{}'::jsonb,
  finished_at timestamptz not null default now()
);
create index hl_nights_room_idx on public.hl_nights (room_id, finished_at desc);
alter table public.hl_nights enable row level security;
create policy hl_nights_select_members on public.hl_nights for select to authenticated using (public.is_room_member(room_id));
revoke all on public.hl_nights from public, anon, authenticated;
grant select on public.hl_nights to authenticated;

-- The twist for a night. Night 1 is always plain. Silent needs a language to speak, so it waits for four agreed signals.
create or replace function public.hl_night_mod(p_room uuid, p_night integer)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_mod text;
begin
  if p_night < 2 then return 'none'; end if;
  v_mod := (array['beat', 'silent', 'trust', 'none'])[1 + ((p_night - 2) % 4)];
  if v_mod = 'silent' and (select count(*) from public.hl_codes c where c.room_id = p_room and c.hits >= 2 and c.hits > c.misses) < 4 then
    return 'none';
  end if;
  return v_mod;
end;
$$;

create or replace function public.hl_passengers()
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_array(
    jsonb_build_object('name', 'Captain Wren', 'gift', 'A paper lantern from Captain Wren'),
    jsonb_build_object('name', 'The Moonlit Ferry', 'gift', 'A silver ticket from the Moonlit Ferry'),
    jsonb_build_object('name', 'Old Marlow', 'gift', 'A knotted rope from Old Marlow'),
    jsonb_build_object('name', 'The Baker''s Boat', 'gift', 'A sugar bun from the Baker''s Boat'),
    jsonb_build_object('name', 'Miss Pearl', 'gift', 'A pearl button from Miss Pearl'),
    jsonb_build_object('name', 'The Lantern Fisher', 'gift', 'A jar of glow from the Lantern Fisher'),
    jsonb_build_object('name', 'Little Otter', 'gift', 'A smooth pebble from Little Otter'),
    jsonb_build_object('name', 'The Postman Gull', 'gift', 'A postcard from the Postman Gull'))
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
  v_mod   text;
  v_beat  integer;
  v_ps    jsonb;
  v_pi    integer;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  select count(*) + 1 into v_night from public.game_matches
   where room_id = p_room and game = 'hl' and status = 'finished' and coalesce((state ->> 'ok')::boolean, false);
  v_cfg := public.hl_night_cfg(v_night);
  v_k := (v_cfg ->> 'kinds')::integer;
  v_mod := public.hl_night_mod(p_room, v_night);
  v_beat := case when v_mod = 'beat' then v_night % 6 end;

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
  -- A passenger rides one real ship, about every other night from night 2 (never a ghost).
  if v_night >= 2 and random() < 0.5 then
    select i into v_pi from generate_series(1, 6) i where not (i = any (v_gh)) order by random() limit 1;
    if v_pi is not null then
      v_ps := public.hl_passengers() -> (floor(random() * 8))::integer;
      v_plan := jsonb_set(v_plan, array[v_pi::text, 'passenger'], v_ps);
    end if;
  end if;
  select to_jsonb(array_agg(k order by random())) into v_dock from generate_series(0, v_k - 1) k;

  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'hl', p_a, p_b, null,
          jsonb_build_object('night', v_night, 'watcher', v_w, 'pilot', v_p, 'phase', 'huddle', 'ready', '{}'::jsonb,
                             'ship', -1, 'ships', 8, 'kinds', v_k, 'trouble', (v_cfg ->> 'trouble')::boolean, 'ghosts', (v_cfg ->> 'ghosts')::boolean,
                             'palette', v_cfg ->> 'palette', 'secs', (v_cfg ->> 'secs')::integer, 'dock_order', v_dock,
                             'mod', v_mod, 'beat', v_beat, 'hearts', case when v_mod = 'trust' then 3 end,
                             'ship_at', 0, 'deadline', 0, 'signal', null, 'lamp_until', 0, 'again', 0, 'reveal', null, 'reveal_until', 0,
                             'correct', 0, 'len_sum', 0, 'log', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.hl_secrets (match_id, plan) values (v_id, v_plan);
  return v_id;
end;
$$;

-- The Watcher's telescope also tells them about a passenger.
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
  return jsonb_build_object('role', 'watcher', 'ship', v_i, 'kind', (v_t ->> 'kind')::integer, 'trouble', (v_t ->> 'trouble')::integer,
                            'ghost', (v_t ->> 'ghost')::boolean, 'passenger', v_t -> 'passenger');
end;
$$;

-- The Pilot asks to hear it again. Plain nights: it costs two seconds (twice a ship). Trust night: it costs a heart (three a night), no time.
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
  if s ->> 'mod' = 'trust' then
    if coalesce((s ->> 'hearts')::integer, 0) <= 0 then raise exception 'bad_signal' using errcode = 'P0001'; end if;
    perform public.gm_set(p_match, s || jsonb_build_object('again', 1, 'hearts', (s ->> 'hearts')::integer - 1,
                                                          'signal', null, 'lamp_until', 0, 'last', jsonb_build_object('kind', 'again')));
    return;
  end if;
  if coalesce((s ->> 'again_used')::integer, 0) >= 2 then raise exception 'bad_signal' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, s || jsonb_build_object('again', 1, 'again_used', coalesce((s ->> 'again_used')::integer, 0) + 1,
                                                        'deadline', (s ->> 'deadline')::bigint - 2000, 'signal', null, 'lamp_until', 0, 'last', jsonb_build_object('kind', 'again')));
end;
$$;

-- Settle the current ship: same as before, plus a passenger shows up in the reveal and the log.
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
  v_ps    jsonb;
begin
  select * into m from public.game_matches where id = p_match;
  s := m.state;
  v_i := (s ->> 'ship')::integer;
  select plan -> v_i into v_t from public.hl_secrets where match_id = p_match;
  v_tk := (v_t ->> 'kind')::integer;
  v_tr := (v_t ->> 'trouble')::integer;
  v_ghost := (v_t ->> 'ghost')::boolean;
  v_ps := v_t -> 'passenger';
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
                                 'signal', v_sig, 'chosen', jsonb_build_object('kind', p_kind, 'buoy', p_buoy, 'bell', p_bell), 'passenger', v_ps),
    'reveal_until', public.hl_ms() + 3200,
    'correct', (s ->> 'correct')::integer + case when v_ok then 1 else 0 end,
    'len_sum', (s ->> 'len_sum')::integer + coalesce(char_length(v_sig), 0),
    'log', (s -> 'log') || jsonb_build_array(jsonb_build_object('i', v_i, 'signal', v_sig, 'meaning', v_mean, 'ok', v_ok, 'passenger', v_ps)),
    'last', jsonb_build_object('kind', 'reveal')));
end;
$$;

-- The morning after: worked out from the night's log, nothing the client says.
create or replace function public.hl_dawn(s jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  e        jsonb;
  v_run    integer := 0;
  v_best   integer := 0;
  v_saved  jsonb;
  v_conf   jsonb;
  v_pass   jsonb;
begin
  for e in select x from jsonb_array_elements(s -> 'log') x loop
    if (e ->> 'ok')::boolean then
      v_run := v_run + 1;
      v_best := greatest(v_best, v_run);
    else
      v_run := 0;
    end if;
  end loop;
  select jsonb_build_object('signal', sig, 'meaning', mean, 'n', n) into v_saved from (
    select x ->> 'signal' sig, x ->> 'meaning' mean, count(*) n from jsonb_array_elements(s -> 'log') x
     where (x ->> 'ok')::boolean and x ->> 'signal' is not null group by 1, 2 order by count(*) desc, 1 limit 1) q;
  select jsonb_build_object('signal', x ->> 'signal', 'meaning', x ->> 'meaning') into v_conf
    from jsonb_array_elements(s -> 'log') x where not (x ->> 'ok')::boolean and x ->> 'signal' is not null limit 1;
  select jsonb_build_object('name', x -> 'passenger' ->> 'name', 'gift', x -> 'passenger' ->> 'gift', 'ok', (x ->> 'ok')::boolean) into v_pass
    from jsonb_array_elements(s -> 'log') x where x -> 'passenger' is not null and x -> 'passenger' <> 'null'::jsonb limit 1;
  return jsonb_build_object('home', (s ->> 'correct')::integer, 'ships', (s ->> 'ships')::integer, 'best_streak', v_best,
                            'saved', v_saved, 'confused', v_conf, 'hearts', s -> 'hearts', 'passenger', v_pass);
end;
$$;

-- Moves the night along. The last ship ends the night: the dawn is written, the Logbook gets its page and a passenger's keepsake goes in the Scrapbook.
create or replace function public.hl_tick(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'hl');
  s     jsonb := m.state;
  v_n   bigint := public.hl_ms();
  v_at  bigint;
  v_ok  boolean;
  v_d   jsonb;
  f     public.game_matches;
  v_ps  jsonb;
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
    v_ok := (s ->> 'correct')::integer >= 6;
    v_d := public.hl_dawn(s);
    perform public.coop_finish(p_match, s || jsonb_build_object('phase', 'done', 'dawn', v_d,
      'brevity', (s ->> 'len_sum')::numeric / (s ->> 'ships')::numeric <= 2.0, 'last', jsonb_build_object('kind', 'night')), v_ok);
    begin
      insert into public.hl_nights (match_id, room_id, night, ok, correct, ships, mod, beat, best_streak, hearts_left, dawn)
      values (p_match, m.room_id, (s ->> 'night')::integer, v_ok, (s ->> 'correct')::integer, (s ->> 'ships')::integer,
              coalesce(s ->> 'mod', 'none'), (s ->> 'beat')::integer, (v_d ->> 'best_streak')::integer, (s ->> 'hearts')::integer, v_d)
      on conflict do nothing;
      v_ps := v_d -> 'passenger';
      if v_ps is not null and v_ps <> 'null'::jsonb and (v_ps ->> 'ok')::boolean then
        select * into f from public.game_matches where id = p_match;
        insert into public.memories (room_id, kind, source_id, title, occurred_at, snapshot, stamp)
        values (m.room_id, 'game', p_match, left(v_ps ->> 'gift', 60), coalesce(f.finished_at, now()),
                jsonb_build_object('game', 'hl', 'coop', true, 'ok', v_ok, 'night', (s ->> 'night')::integer,
                                   'keepsake', jsonb_build_object('name', v_ps ->> 'name', 'gift', v_ps ->> 'gift')),
                'teamwork')
        on conflict do nothing;
        delete from public.memory_suggestions where room_id = m.room_id and source_id = p_match;
      end if;
    exception when others then
      null; -- the Logbook and the keepsake must never get in the way of finishing a night
    end;
  end if;
end;
$$;

revoke all on function public.hl_night_mod(uuid, integer), public.hl_passengers(), public.hl_dawn(jsonb), public.hl_create(uuid, uuid, uuid),
  public.hl_view(uuid), public.hl_again(uuid), public.hl_settle(uuid, integer, boolean, boolean, boolean), public.hl_tick(uuid) from public, anon, authenticated;
grant execute on function public.hl_view(uuid), public.hl_again(uuid), public.hl_tick(uuid) to authenticated;
