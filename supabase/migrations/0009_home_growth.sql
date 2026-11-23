-- April 0009 — Home growth: how the room levels up, a shared jukebox with a playlist, more things to unlock.
--
-- 1. Home XP. The room earns a little XP from living in it (watering the fern, petting or playing with
--    Lucky, chatting). Each source has a daily cap, and XP is only ever added by trusted server code.
-- 2. A synced jukebox: one shared "what's playing" state per room, changed only through room_jukebox_set.
-- 3. More Lucky accessories.

-- ---------------------------------------------------------------------------
-- 1. Home XP
-- ---------------------------------------------------------------------------
create table public.xp_daily (
  room_id uuid not null references public.shared_rooms (id) on delete cascade,
  source  text not null,
  day     date not null default (now() at time zone 'utc')::date,
  amount  integer not null default 0,
  primary key (room_id, source, day)
);
alter table public.xp_daily enable row level security;
revoke all on public.xp_daily from public, anon, authenticated;   -- internal bookkeeping, nobody reads it directly

-- Adds XP unless the source has hit its cap for today. Returns the XP actually added.
create or replace function public.grant_home_xp(p_room uuid, p_source text, p_amount integer, p_daily_cap integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today integer;
  v_add   integer;
begin
  insert into public.xp_daily (room_id, source) values (p_room, p_source) on conflict do nothing;
  select amount into v_today from public.xp_daily
   where room_id = p_room and source = p_source and day = (now() at time zone 'utc')::date for update;
  v_add := least(p_amount, p_daily_cap - coalesce(v_today, 0));
  if v_add <= 0 then return 0; end if;
  update public.xp_daily set amount = amount + v_add
   where room_id = p_room and source = p_source and day = (now() at time zone 'utc')::date;
  update public.room_progression set xp = xp + v_add where room_id = p_room;
  return v_add;
end;
$$;
revoke all on function public.grant_home_xp(uuid, text, integer, integer) from public, anon, authenticated;

-- Chatting: +2 per message, up to 30 a day.
create or replace function public.trg_xp_chat()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin perform public.grant_home_xp(new.room_id, 'chat', 2, 30); return new; end; $$;
create trigger messages_grant_xp after insert on public.messages for each row execute function public.trg_xp_chat();

-- Watering the fern: +15 each time, up to 30 a day.
create or replace function public.trg_xp_fern()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.fern_waterings is distinct from old.fern_waterings then
    perform public.grant_home_xp(new.id, 'fern', 15, 30);
  end if;
  return new;
end; $$;
create trigger shared_rooms_grant_xp after update on public.shared_rooms for each row execute function public.trg_xp_fern();

-- Petting and playing with Lucky: +5 each, up to 30 a day (the same as before, plus XP).
create or replace function public.world_pet_cat()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.room_actors; c public.room_actors;
  ax real; ay real; cx real; cy real;
begin
  a := public.world_my_actor();
  select * into c from public.room_actors where room_id = a.room_id and kind = 'cat' for update;
  if not found then return; end if;
  select px, py into ax, ay from public.world_pos(a, now());
  select px, py into cx, cy from public.world_pos(c, now());
  if sqrt((ax - cx) ^ 2 + (ay - cy) ^ 2) > 40 then raise exception 'too_far' using errcode = 'P0001'; end if;
  perform public.world_apply(c.id, cx, cy, 34, ax < cx, 'purr', 5000, c.seat_id);
  perform public.grant_home_xp(a.room_id, 'lucky', 5, 30);
end;
$$;

create or replace function public.world_cat_play()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  a public.room_actors; c public.room_actors;
  ax real; ay real; cx real; cy real;
begin
  a := public.world_my_actor();
  select * into c from public.room_actors where room_id = a.room_id and kind = 'cat' for update;
  if not found then return; end if;
  select px, py into ax, ay from public.world_pos(a, now());
  select px, py into cx, cy from public.world_pos(c, now());
  if sqrt((ax - cx) ^ 2 + (ay - cy) ^ 2) > 40 then raise exception 'too_far' using errcode = 'P0001'; end if;
  perform public.world_apply(c.id, cx, cy, 34, ax < cx, 'play', 8000, c.seat_id);
  perform public.grant_home_xp(a.room_id, 'lucky', 5, 30);
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The jukebox: a playlist that unlocks with the room, and one shared "now playing"
-- ---------------------------------------------------------------------------
create table public.jukebox_tracks (
  key            text primary key check (key ~ '^[a-z0-9_]+$'),
  title          text not null,
  file           text not null,
  min_room_level integer not null check (min_room_level >= 1),
  sort           integer not null
);
alter table public.jukebox_tracks enable row level security;
create policy jukebox_tracks_select on public.jukebox_tracks for select to authenticated using (true);
revoke all on public.jukebox_tracks from public, anon, authenticated;
grant select on public.jukebox_tracks to authenticated;

-- Titles are placeholders: rename any of them with
--   update public.jukebox_tracks set title = 'The real name' where key = 'song_2';
insert into public.jukebox_tracks (key, title, file, min_room_level, sort) values
  ('song_1', 'Our song', '/audio/our-song.mp3', 1, 1),
  ('song_2', 'Song 2',   '/audio/song-2.mp3',   2, 2),
  ('song_3', 'Song 3',   '/audio/song-3.mp3',   3, 3),
  ('song_4', 'Song 4',   '/audio/song-4.mp3',   4, 4),
  ('song_5', 'Song 5',   '/audio/song-5.mp3',   5, 5),
  ('song_6', 'Song 6',   '/audio/song-6.mp3',   6, 6),
  ('song_7', 'Song 7',   '/audio/song-7.mp3',   7, 7);

-- Where the music is: which song, whether it's playing, and the position at the moment it was last set.
-- Anyone can work out "now" as position + time since jukebox_at (while playing).
alter table public.shared_rooms
  add column jukebox_track   text not null default 'song_1' references public.jukebox_tracks (key),
  add column jukebox_playing boolean not null default false,
  add column jukebox_pos     real not null default 0 check (jukebox_pos >= 0 and jukebox_pos < 36000),
  add column jukebox_at      timestamptz not null default now(),
  add column jukebox_by      uuid references public.profiles (id) on delete set null;

-- p_if_track makes "the song ended, play the next one" safe when both devices notice at once:
-- only the first one counts, because after that the current track is no longer the one that ended.
create or replace function public.room_jukebox_set(p_track text, p_playing boolean, p_pos real, p_if_track text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid;
  v_level integer;
  v_min   integer;
  v_cur   text;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  if p_track is null or p_playing is null or p_pos is null or p_pos < 0 or p_pos >= 36000 then
    raise exception 'bad_value' using errcode = '22023';
  end if;

  select min_room_level into v_min from public.jukebox_tracks where key = p_track;
  if v_min is null then raise exception 'no_such_track' using errcode = '22023'; end if;
  select level into v_level from public.room_progression where room_id = v_room;
  if coalesce(v_level, 1) < v_min then raise exception 'track_locked' using errcode = 'P0001'; end if;

  select jukebox_track into v_cur from public.shared_rooms where id = v_room for update;
  if p_if_track is not null and p_if_track is distinct from v_cur then return; end if;

  update public.shared_rooms
     set jukebox_track = p_track, jukebox_playing = p_playing, jukebox_pos = p_pos,
         jukebox_at = clock_timestamp(), jukebox_by = (select auth.uid())
   where id = v_room;
end;
$$;
revoke all on function public.room_jukebox_set(text, boolean, real, text) from public, anon, authenticated;
grant execute on function public.room_jukebox_set(text, boolean, real, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. More for Lucky
-- ---------------------------------------------------------------------------
insert into public.cat_accessories (key, name, min_room_level) values
  ('scarf_knit',  'Knit scarf', 7),
  ('headphones',  'Headphones', 8),
  ('halo',        'Little halo', 9);
