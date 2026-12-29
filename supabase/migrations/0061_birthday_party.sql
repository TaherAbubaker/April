-- April 0061 — Birthday Room, phase 3: the party itself.
--
-- Shared, server-held party state (candles, banner flags, jukebox) that both of you see. Nothing here is readable or
-- writable by clients directly: every function needs a live pass from birthday_unlock() (0059).
--   birthday_party(token)                  what the party looks like right now (plus the server clock, for music sync)
--   birthday_music(token, song, playing)   start, switch or stop a song
--   birthday_candles(token, lit)           light the candles, or blow them out
--   birthday_flag(token, idx)              tap one of the five HAPPY flags (0..4)

-- New interactions for the room's objects.
do $$
declare v_name text; v_def text; v_new text;
begin
  select c.conname, pg_get_constraintdef(c.oid) into v_name, v_def
    from pg_constraint c
   where c.conrelid = 'public.furniture_catalog'::regclass and c.contype = 'c' and pg_get_constraintdef(c.oid) like '%''jukebox''%';
  if v_name is null then raise exception 'interaction check not found'; end if;
  v_new := replace(v_def, '''jukebox''', '''jukebox'', ''bd_door'', ''bd_music'', ''bd_cake'', ''bd_flag''');
  if v_new = v_def then raise exception 'interaction check patch did not apply'; end if;
  execute format('alter table public.furniture_catalog drop constraint %I', v_name);
  execute format('alter table public.furniture_catalog add constraint %I %s', v_name, v_new);
end;
$$;

update public.furniture_catalog set interaction = 'bd_door'  where key = 'bd_door';
update public.furniture_catalog set interaction = 'bd_music' where key = 'bd_jukebox';
update public.furniture_catalog set interaction = 'bd_cake'  where key = 'bd_cake';
update public.furniture_catalog set interaction = 'bd_flag'  where key like 'bd\_flag\_%';

create table public.birthday_state (
  room_id    uuid primary key references public.shared_rooms (id) on delete cascade,
  song       text,
  started_at timestamptz,
  playing    boolean not null default false,
  candles    boolean not null default false,
  flag_idx   integer,
  flag_at    timestamptz,
  blown_at   timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.birthday_state enable row level security;
revoke all on public.birthday_state from public, anon, authenticated;

-- The caller's room, once the pass checks out.
create or replace function public.birthday_room(p_token uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  if not public.birthday_session_ok(p_token) then
    raise exception 'birthday_locked' using errcode = '42501';
  end if;
  select room_id into v_room from public.room_members where user_id = (select auth.uid()) limit 1;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  return v_room;
end;
$$;

create or replace function public.birthday_party(p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.birthday_room(p_token);
  s public.birthday_state;
begin
  insert into public.birthday_state (room_id) values (v_room) on conflict do nothing;
  select * into s from public.birthday_state where room_id = v_room;
  return jsonb_build_object(
    'now',     (extract(epoch from clock_timestamp()) * 1000)::bigint,
    'song',    s.song,
    'started', case when s.started_at is null then null else (extract(epoch from s.started_at) * 1000)::bigint end,
    'playing', s.playing,
    'candles', s.candles,
    'flagIdx', s.flag_idx,
    'flagAt',  case when s.flag_at is null then null else (extract(epoch from s.flag_at) * 1000)::bigint end,
    'blownAt', case when s.blown_at is null then null else (extract(epoch from s.blown_at) * 1000)::bigint end
  );
end;
$$;

create or replace function public.birthday_music(p_token uuid, p_song text, p_playing boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.birthday_room(p_token);
  s public.birthday_state;
begin
  if p_song is null or p_song not in ('happy', 'waltz', 'confetti', 'lullaby') then
    raise exception 'unknown_song' using errcode = '22023';
  end if;
  insert into public.birthday_state (room_id) values (v_room) on conflict do nothing;
  select * into s from public.birthday_state where room_id = v_room for update;
  if p_playing then
    -- the same song already playing: leave it alone, so both of you stay in step
    if s.playing and s.song = p_song then return; end if;
    update public.birthday_state set song = p_song, started_at = now(), playing = true, updated_at = now() where room_id = v_room;
  else
    update public.birthday_state set playing = false, song = coalesce(p_song, song), updated_at = now() where room_id = v_room;
  end if;
end;
$$;

create or replace function public.birthday_candles(p_token uuid, p_lit boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.birthday_room(p_token);
begin
  insert into public.birthday_state (room_id) values (v_room) on conflict do nothing;
  if p_lit then
    update public.birthday_state set candles = true, updated_at = now() where room_id = v_room and not candles;
  else
    update public.birthday_state set candles = false, blown_at = now(), updated_at = now() where room_id = v_room and candles;
  end if;
end;
$$;

create or replace function public.birthday_flag(p_token uuid, p_idx integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.birthday_room(p_token);
begin
  if p_idx is null or p_idx < 0 or p_idx > 4 then raise exception 'bad_flag' using errcode = '22023'; end if;
  insert into public.birthday_state (room_id) values (v_room) on conflict do nothing;
  update public.birthday_state set flag_idx = p_idx, flag_at = now(), updated_at = now() where room_id = v_room;
end;
$$;

revoke all on function public.birthday_room(uuid), public.birthday_party(uuid), public.birthday_music(uuid, text, boolean),
  public.birthday_candles(uuid, boolean), public.birthday_flag(uuid, integer) from public, anon, authenticated;
grant execute on function public.birthday_party(uuid), public.birthday_music(uuid, text, boolean),
  public.birthday_candles(uuid, boolean), public.birthday_flag(uuid, integer) to authenticated;

-- A pass that is being used keeps itself alive, so a long party is not cut off at 30 minutes.
-- (Each call pushes the end out to 30 minutes from now, but never beyond 3 hours after the pass was made.)
alter table public.birthday_sessions add column created_at timestamptz not null default now();

create or replace function public.birthday_ping(p_token uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_exp timestamptz;
begin
  if not public.birthday_session_ok(p_token) then return null; end if;
  update public.birthday_sessions
     set expires_at = least(now() + interval '30 minutes', created_at + interval '3 hours')
   where token = p_token
   returning expires_at into v_exp;
  if v_exp <= now() then return null; end if;
  return ceil(extract(epoch from (v_exp - now())))::int;
end;
$$;
revoke all on function public.birthday_ping(uuid) from public, anon;
grant execute on function public.birthday_ping(uuid) to authenticated;
