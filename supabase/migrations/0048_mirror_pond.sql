-- April 0048 — Mirror Pond (game 28), the first game that runs live.
--
--   mp  Mirror Pond  two fireflies on a night pond, four acts of about two minutes in all:
--                    Follow (A leads, 20 s), Follow (B leads, 20 s), Together (40 s, nobody leads), Strings (40 s, notes).
--
-- The two players see each other live over a Realtime broadcast channel (or the small mp_put/mp_peek relay below when
-- Realtime is not reachable). Nothing about the live view is trusted. Each player records their own path in the browser,
-- five samples a second, and uploads it once at the end. The server then scores both paths against each other, so the
-- result is the server's, and the Braid picture of both trails is kept in mp_braids.
--
-- Everyone starts together: when both press ready, the server sets go_at (server time, ms). Browsers measure their own
-- offset from mp_clock(), so a laptop with a wrong clock still lines up.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 28 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

-- Uploaded paths, kept private until both are in.
create table public.mp_trails (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  trail    jsonb not null,
  primary key (match_id, user_id)
);
alter table public.mp_trails enable row level security;
revoke all on public.mp_trails from public, anon, authenticated;

-- The Braid gallery: every finished pond.
create table public.mp_braids (
  id       uuid primary key default gen_random_uuid(),
  room_id  uuid not null references public.shared_rooms (id) on delete cascade,
  match_id uuid not null unique references public.game_matches (id) on delete cascade,
  user_a   uuid not null,
  user_b   uuid not null,
  scores   jsonb not null,
  trails   jsonb not null,
  made_at  timestamptz not null default now()
);
alter table public.mp_braids enable row level security;
revoke all on public.mp_braids from public, anon, authenticated;
grant select on public.mp_braids to authenticated;
create policy mp_braids_select on public.mp_braids for select to authenticated using (public.is_room_member(room_id));

-- Latest position of each player, for the fallback when Realtime is not reachable.
create table public.mp_live (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  x        real not null,
  y        real not null,
  t        integer not null,
  at       timestamptz not null default now(),
  primary key (match_id, user_id)
);
alter table public.mp_live enable row level security;
revoke all on public.mp_live from public, anon, authenticated;

create or replace function public.mp_clock()
returns bigint
language sql
security definer
set search_path = ''
as $$ select (extract(epoch from clock_timestamp()) * 1000)::bigint $$;

create or replace function public.mp_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'mp', p_a, p_b, null,
          jsonb_build_object('phase', 'ready', 'ready', '{}'::jsonb, 'go_at', null, 'acts', jsonb_build_array(20, 20, 40, 40),
                             'submitted', '{}'::jsonb, 'scores', null, 'trails', null))
  returning id into v_id;
  return v_id;
end;
$$;

-- Press ready. When both have, the server picks the start (5 seconds from now).
create or replace function public.mp_ready(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'mp');
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
begin
  if s ->> 'phase' <> 'ready' then return; end if;
  s := jsonb_set(s, '{ready}', (s -> 'ready') || jsonb_build_object(v_me::text, true));
  if (s -> 'ready') ? m.player_a::text and (s -> 'ready') ? m.player_b::text then
    s := s || jsonb_build_object('phase', 'play', 'go_at', public.mp_clock() + 5000);
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

create or replace function public.mp_dist(a jsonb, b jsonb)
returns double precision
language sql
immutable
set search_path = ''
as $$ select sqrt(power((a ->> 0)::float - (b ->> 0)::float, 2) + power((a ->> 1)::float - (b ->> 1)::float, 2)) $$;

-- Follow: the follower stays on the leader's trail, up to 0.4 s behind.
create or replace function public.mp_score_follow(p_lead jsonb, p_fol jsonb)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  n integer := least(jsonb_array_length(p_lead), jsonb_array_length(p_fol));
  k integer; j integer; d float; best float; tot float := 0; len float := 0;
begin
  if n < 2 then return 0; end if;
  for k in 0 .. n - 1 loop
    best := 1e9;
    for j in greatest(0, k - 2) .. k loop
      d := public.mp_dist(p_fol -> k, p_lead -> j);
      if d < best then best := d; end if;
    end loop;
    tot := tot + greatest(0, 1 - best / 30);
    if k > 0 then len := len + public.mp_dist(p_lead -> k, p_lead -> (k - 1)); end if;
  end loop;
  -- a leader who stands still earns nothing for standing still together
  return round(100 * (tot / n) * least(1, len / 120));
end;
$$;

-- Together: both moving the same way and close, at the same moment (or within 0.4 s).
create or replace function public.mp_score_together(p_a jsonb, p_b jsonb)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  n integer := least(jsonb_array_length(p_a), jsonb_array_length(p_b));
  k integer; j integer; hit integer := 0;
  ax float; ay float; bx float; bw float; sa float; sb float; ok boolean;
begin
  if n < 3 then return 0; end if;
  for k in 1 .. n - 1 loop
    ax := (p_a -> k ->> 0)::float - (p_a -> (k - 1) ->> 0)::float;
    ay := (p_a -> k ->> 1)::float - (p_a -> (k - 1) ->> 1)::float;
    sa := sqrt(ax * ax + ay * ay);
    ok := false;
    if sa >= 1.2 and public.mp_dist(p_a -> k, p_b -> k) <= 35 then
      for j in greatest(1, k - 2) .. k loop
        bx := (p_b -> j ->> 0)::float - (p_b -> (j - 1) ->> 0)::float;
        bw := (p_b -> j ->> 1)::float - (p_b -> (j - 1) ->> 1)::float;
        sb := sqrt(bx * bx + bw * bw);
        if sb >= 1.2 and (ax * bx + ay * bw) / (sa * sb) >= 0.5 then ok := true; end if;
      end loop;
    end if;
    if ok then hit := hit + 1; end if;
  end loop;
  return least(100, round(100 * hit::float / n / 0.6));
end;
$$;

-- Strings: left and right is the note. Both on the same note, both moving.
create or replace function public.mp_score_strings(p_a jsonb, p_b jsonb)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  n integer := least(jsonb_array_length(p_a), jsonb_array_length(p_b));
  k integer; j integer; hit integer := 0; ok boolean; ca integer;
  sa float; sb float;
begin
  if n < 3 then return 0; end if;
  for k in 1 .. n - 1 loop
    sa := public.mp_dist(p_a -> k, p_a -> (k - 1));
    ok := false;
    if sa >= 1.2 then
      ca := least(4, floor((p_a -> k ->> 0)::float / 20))::integer;
      for j in greatest(1, k - 2) .. k loop
        sb := public.mp_dist(p_b -> j, p_b -> (j - 1));
        if sb >= 1.2 and least(4, floor((p_b -> j ->> 0)::float / 20))::integer = ca then ok := true; end if;
      end loop;
    end if;
    if ok then hit := hit + 1; end if;
  end loop;
  return least(100, round(100 * hit::float / n / 0.5));
end;
$$;

-- Checks the shape of an uploaded path: four acts, every sample a pair of whole numbers from 0 to 100.
create or replace function public.mp_valid_trail(p_trail jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_key text; v_max integer; v_arr jsonb; v_pt jsonb;
begin
  if jsonb_typeof(p_trail) <> 'object' then return false; end if;
  for v_key, v_max in select * from (values ('f1', 110), ('f2', 110), ('t', 210), ('s', 210)) v(k, m) loop
    v_arr := p_trail -> v_key;
    if v_arr is null or jsonb_typeof(v_arr) <> 'array' or jsonb_array_length(v_arr) < 5 or jsonb_array_length(v_arr) > v_max then return false; end if;
    for v_pt in select * from jsonb_array_elements(v_arr) loop
      if jsonb_typeof(v_pt) <> 'array' or jsonb_array_length(v_pt) <> 2
         or jsonb_typeof(v_pt -> 0) <> 'number' or jsonb_typeof(v_pt -> 1) <> 'number'
         or (v_pt ->> 0)::float not between 0 and 100 or (v_pt ->> 1)::float not between 0 and 100 then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;

-- Upload your own path when the four acts are over. When both are in, the server scores the pond.
create or replace function public.mp_submit(p_match uuid, p_trail jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'mp');
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
  v_ta jsonb; v_tb jsonb;
  v_f1 integer; v_f2 integer; v_t integer; v_s integer; v_total integer;
begin
  if s ->> 'phase' <> 'play' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if public.mp_clock() < (s ->> 'go_at')::bigint + 115000 then raise exception 'too_early' using errcode = 'P0001'; end if;
  if not public.mp_valid_trail(p_trail) then raise exception 'bad_trail' using errcode = 'P0001'; end if;

  insert into public.mp_trails (match_id, user_id, trail) values (p_match, v_me, p_trail)
  on conflict (match_id, user_id) do update set trail = excluded.trail;
  s := jsonb_set(s, '{submitted}', (s -> 'submitted') || jsonb_build_object(v_me::text, true));

  select t.trail into v_ta from public.mp_trails t where t.match_id = p_match and t.user_id = m.player_a;
  select t.trail into v_tb from public.mp_trails t where t.match_id = p_match and t.user_id = m.player_b;
  if v_ta is null or v_tb is null then
    perform public.gm_set(p_match, s);
    return;
  end if;

  v_f1 := public.mp_score_follow(v_ta -> 'f1', v_tb -> 'f1');   -- A leads
  v_f2 := public.mp_score_follow(v_tb -> 'f2', v_ta -> 'f2');   -- B leads
  v_t  := public.mp_score_together(v_ta -> 't', v_tb -> 't');
  v_s  := public.mp_score_strings(v_ta -> 's', v_tb -> 's');
  v_total := round((v_f1 + v_f2 + v_t + v_s) / 4.0);
  s := s || jsonb_build_object(
    'phase', 'done',
    'scores', jsonb_build_object('follow_a', v_f1, 'follow_b', v_f2, 'together', v_t, 'strings', v_s, 'total', v_total),
    'trails', jsonb_build_object('a', v_ta, 'b', v_tb));
  insert into public.mp_braids (room_id, match_id, user_a, user_b, scores, trails)
  values (m.room_id, p_match, m.player_a, m.player_b, s -> 'scores', s -> 'trails')
  on conflict (match_id) do nothing;
  perform public.coop_finish(p_match, s, v_total >= 35);
end;
$$;

-- The live fallback: put your position, peek at your partner's.
create or replace function public.mp_put(p_match uuid, p_x real, p_y real, p_t integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.game_matches g where g.id = p_match and g.game = 'mp' and v_me in (g.player_a, g.player_b)) then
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
  if not exists (select 1 from public.game_matches g where g.id = p_match and g.game = 'mp' and v_me in (g.player_a, g.player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  return query select l.x, l.y, l.t from public.mp_live l where l.match_id = p_match and l.user_id <> v_me;
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''lt'', ''ib'')', '''lt'', ''ib'', ''mp'')');
  v_def := replace(v_def, 'if v_game = ''ib'' then return public.ib_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''ib'' then return public.ib_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''mp'' then return public.mp_create(r.room_id, r.from_user, v_uid); end if;');
  if position('mp_create' in v_def) = 0 or position('''mp'')' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.mp_create(uuid, uuid, uuid), public.mp_dist(jsonb, jsonb), public.mp_score_follow(jsonb, jsonb),
  public.mp_score_together(jsonb, jsonb), public.mp_score_strings(jsonb, jsonb), public.mp_valid_trail(jsonb),
  public.game_accept_invite_base(uuid) from public, anon, authenticated;
revoke all on function public.mp_clock(), public.mp_ready(uuid), public.mp_submit(uuid, jsonb), public.mp_put(uuid, real, real, integer),
  public.mp_peek(uuid) from public, anon, authenticated;
grant execute on function public.mp_clock(), public.mp_ready(uuid), public.mp_submit(uuid, jsonb), public.mp_put(uuid, real, real, integer),
  public.mp_peek(uuid) to authenticated;
