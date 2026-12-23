-- April 0049 — Hush (game 29), the second live game.
--
--   hu  Hush  a night garden, 21 x 15 tiles. You are both lost in it and cannot see each other. You hear each other:
--             a hum that gets louder as the walking distance shrinks, a heartbeat that quickens, and a call ("hoo")
--             that tells you which way the first step is. Three rounds, each a different garden. Find each other.
--
-- The gardens are drawn in the browser from a seed (the same seed gives both players the same garden), so the server only
-- keeps what matters: which rounds, which seeds, when each round started and where you met. The meeting points become
-- the stars of the Constellation at the end. Positions travel over the same live channel as Mirror Pond (mp_put/mp_peek
-- now also serve Hush when Realtime is not reachable).

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 29 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create or replace function public.hu_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_first text := (array['meadow', 'fireflies'])[1 + floor(random() * 2)::int];
  v_mid   text := (array['hedge', 'rain', 'wind'])[1 + floor(random() * 3)::int];
  v_last  text := (array['cave', 'hedge', 'rain', 'wind'] )[1 + floor(random() * 4)::int];
begin
  if v_last = v_mid then v_last := 'cave'; end if;
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'hu', p_a, p_b, null,
          jsonb_build_object('phase', 'ready', 'round', 0, 'rounds', 3,
                             'types', jsonb_build_array(v_first, v_mid, v_last),
                             'seeds', jsonb_build_array(floor(random() * 2000000000)::bigint, floor(random() * 2000000000)::bigint, floor(random() * 2000000000)::bigint),
                             'ready', '{}'::jsonb, 'go_at', null, 'found', '[]'::jsonb))
  returning id into v_id;
  return v_id;
end;
$$;

-- Press ready for the round (or for the next one). When both have, the round starts in 4 seconds, server time.
create or replace function public.hu_ready(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'hu');
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
begin
  if s ->> 'phase' not in ('ready', 'between') then return; end if;
  s := jsonb_set(s, '{ready}', (s -> 'ready') || jsonb_build_object(v_me::text, true));
  if (s -> 'ready') ? m.player_a::text and (s -> 'ready') ? m.player_b::text then
    if s ->> 'phase' = 'between' then s := jsonb_set(s, '{round}', to_jsonb((s ->> 'round')::int + 1)); end if;
    s := s || jsonb_build_object('phase', 'play', 'go_at', public.mp_clock() + 4000, 'ready', '{}'::jsonb);
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

-- You found each other. Either of you can say so; the first to say it counts. (x, y) is where, in tiles.
create or replace function public.hu_found(p_match uuid, p_x integer, p_y integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'hu');
  s jsonb := m.state;
  v_ms bigint;
  v_round integer := (m.state ->> 'round')::int;
begin
  if s ->> 'phase' <> 'play' then return; end if;
  if p_x is null or p_y is null or p_x not between 0 and 20 or p_y not between 0 and 14 then raise exception 'bad_spot' using errcode = 'P0001'; end if;
  v_ms := public.mp_clock() - (s ->> 'go_at')::bigint;
  if v_ms < 2500 then raise exception 'too_early' using errcode = 'P0001'; end if;
  s := jsonb_set(s, '{found}', (s -> 'found') || jsonb_build_array(jsonb_build_object('round', v_round, 'x', p_x, 'y', p_y, 'ms', v_ms)));
  if v_round + 1 >= (s ->> 'rounds')::int then
    s := s || jsonb_build_object('phase', 'done');
    perform public.coop_finish(p_match, s, true);
  else
    perform public.gm_set(p_match, s || jsonb_build_object('phase', 'between', 'ready', '{}'::jsonb));
  end if;
end;
$$;

-- Hush also uses the live fallback relay.
create or replace function public.mp_put(p_match uuid, p_x real, p_y real, p_t integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.game_matches g where g.id = p_match and g.game in ('mp', 'hu') and v_me in (g.player_a, g.player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  insert into public.mp_live (match_id, user_id, x, y, t) values (p_match, v_me, least(100, greatest(0, p_x)), least(100, greatest(0, p_y)), p_t)
  on conflict (match_id, user_id) do update set x = excluded.x, y = excluded.y, t = excluded.t, at = now();
end;
$$;

create or replace function public.mp_peek(p_match uuid)
returns table (x real, y real, t integer)
language plpgsql
security definer
set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.game_matches g where g.id = p_match and g.game in ('mp', 'hu') and v_me in (g.player_a, g.player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  return query select l.x, l.y, l.t from public.mp_live l where l.match_id = p_match and l.user_id <> v_me;
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''ib'', ''mp'')', '''ib'', ''mp'', ''hu'')');
  v_def := replace(v_def, 'if v_game = ''mp'' then return public.mp_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''mp'' then return public.mp_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''hu'' then return public.hu_create(r.room_id, r.from_user, v_uid); end if;');
  if position('hu_create' in v_def) = 0 or position('''hu'')' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.hu_create(uuid, uuid, uuid), public.game_accept_invite_base(uuid) from public, anon, authenticated;
revoke all on function public.hu_ready(uuid), public.hu_found(uuid, integer, integer), public.mp_put(uuid, real, real, integer),
  public.mp_peek(uuid) from public, anon, authenticated;
grant execute on function public.hu_ready(uuid), public.hu_found(uuid, integer, integer), public.mp_put(uuid, real, real, integer),
  public.mp_peek(uuid) to authenticated;
