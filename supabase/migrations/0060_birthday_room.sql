-- April 0060 — Birthday Room, phase 2: the room itself.
--
-- A fourth world area ('birthday'), reached only from the side navigation behind the password (0059).
-- Furniture follows the hand-drawn sketch: door at the left of the back wall, a wide two-pane window with the HAPPY
-- banner above it, a big couch in the middle with the cake table in front, a jukebox on the left, a beanbag on the right.
--
-- Entering the area needs a live pass: world_enter() refuses 'birthday'; birthday_enter(token) is the only way in.
-- Locking (or leaving) puts your avatar back Home, so your partner never sees a ghost standing in a room you left.

alter table public.room_actors    drop constraint if exists room_actors_area_check;
alter table public.room_actors    add  constraint room_actors_area_check    check (area in ('home', 'arcade', 'museum', 'birthday'));
alter table public.room_furniture drop constraint if exists room_furniture_area_check;
alter table public.room_furniture add  constraint room_furniture_area_check check (area in ('home', 'arcade', 'museum', 'birthday'));

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter, seats) values
  ('bd_door',       'Door',                 'furniture', 'floor', 36,  58, 'door', 1, true, '[]'),
  ('bd_window',     'Window',               'wall',      'wall',  114, 46, 'window', 1, true, '[]'),
  ('bd_banner',     'Banner string',        'wall',      'wall',  216, 26, null,    1, true, '[]'),
  ('bd_flag_h',     'Flag H',               'wall',      'wall',  18,  22, null,    1, true, '[]'),
  ('bd_flag_a',     'Flag A',               'wall',      'wall',  18,  22, null,    1, true, '[]'),
  ('bd_flag_p',     'Flag P',               'wall',      'wall',  18,  22, null,    1, true, '[]'),
  ('bd_flag_p2',    'Flag P',               'wall',      'wall',  18,  22, null,    1, true, '[]'),
  ('bd_flag_y',     'Flag Y',               'wall',      'wall',  18,  22, null,    1, true, '[]'),
  ('bd_couch',      'Party couch',          'furniture', 'floor', 128, 47, 'sit',   1, true, '[{"dx":-40,"dy":-8,"face":"right"},{"dx":0,"dy":-8,"face":"right"},{"dx":40,"dy":-8,"face":"left"}]'),
  ('bd_table',      'Cake table',           'furniture', 'floor', 70,  30, null,    1, true, '[]'),
  ('bd_cake',       'Birthday cake',        'decor',     'floor', 46,  58, null,    1, true, '[]'),
  ('bd_jukebox',    'Jukebox',              'furniture', 'floor', 28,  30, null,    1, true, '[]'),
  ('bd_beanbag',    'Beanbag',              'furniture', 'floor', 46,  34, 'sit',   1, true, '[{"dx":-9,"dy":-9,"face":"right"},{"dx":9,"dy":-9,"face":"left"}]'),
  ('bd_balloons_a', 'Balloons',             'decor',     'floor', 26,  60, null,    1, true, '[]'),
  ('bd_balloons_b', 'Balloons',             'decor',     'floor', 26,  60, null,    1, true, '[]'),
  ('bd_gifts',      'Presents',             'decor',     'floor', 36,  22, null,    1, true, '[]'),
  ('bd_rug',        'Party rug',            'decor',     'floor', 210, 26, null,    1, true, '[]');

insert into public.room_unlocks (room_id, item_key)
select r.id, c.key from public.shared_rooms r cross join public.furniture_catalog c
 where c.key like 'bd\_%'
on conflict do nothing;

create or replace function public.seed_birthday_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.room_furniture where room_id = p_room and area = 'birthday') then return; end if;
  insert into public.room_furniture (room_id, item_key, x, y, layer, area) values
    (p_room, 'bd_rug',        158, 177, -1, 'birthday'),
    (p_room, 'bd_door',        30, 120,  0, 'birthday'),
    (p_room, 'bd_window',     157,  90,  0, 'birthday'),
    (p_room, 'bd_banner',     147,  32,  0, 'birthday'),
    (p_room, 'bd_flag_h',      75,  35,  0, 'birthday'),
    (p_room, 'bd_flag_a',     111,  40,  0, 'birthday'),
    (p_room, 'bd_flag_p',     147,  42,  0, 'birthday'),
    (p_room, 'bd_flag_p2',    183,  40,  0, 'birthday'),
    (p_room, 'bd_flag_y',     219,  35,  0, 'birthday'),
    (p_room, 'bd_couch',      153, 147,  0, 'birthday'),
    (p_room, 'bd_table',      158, 176,  0, 'birthday'),
    (p_room, 'bd_cake',       158, 177,  0, 'birthday'),
    (p_room, 'bd_jukebox',     49, 148,  0, 'birthday'),
    (p_room, 'bd_beanbag',    248, 156,  0, 'birthday'),
    (p_room, 'bd_balloons_b',  77, 142,  0, 'birthday'),
    (p_room, 'bd_balloons_a', 298, 152,  0, 'birthday'),
    (p_room, 'bd_gifts',       24, 171,  0, 'birthday'),
    (p_room, 'bd_gifts',      300, 175,  0, 'birthday');
end;
$$;
revoke all on function public.seed_birthday_room(uuid) from public, anon, authenticated;

select public.seed_birthday_room(id) from public.shared_rooms;

-- New rooms get a Birthday Room too.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.seed_starter_room(uuid)'::regprocedure) into v_def;
  v_new := replace(v_def, 'perform public.seed_museum_room(p_room);', E'perform public.seed_museum_room(p_room);\n  perform public.seed_birthday_room(p_room);');
  if v_new = v_def then raise exception 'seed_starter_room patch did not apply'; end if;
  execute v_new;
end;
$$;

-- The generic door never opens onto the Birthday Room.
create or replace function public.world_enter(p_area text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a   public.room_actors;
  v_x real;
  v_y real;
begin
  if p_area not in ('home', 'arcade', 'museum') then
    raise exception 'unknown_area' using errcode = '22023';
  end if;
  a := public.world_my_actor();
  if a.area = p_area then return; end if;

  if p_area in ('arcade', 'museum') then
    v_x := 38 + random() * 8;  v_y := 146 + random() * 14;   -- just inside the door
  else
    v_x := 232 + random() * 10; v_y := 146 + random() * 14;  -- by the arcade machine
  end if;

  update public.room_actors set
    area = p_area, x = v_x, y = v_y, from_x = v_x, from_y = v_y,
    walk_ms = 0, walk_started_at = now(), activity = 'idle', activity_until = null,
    seat_id = null, face_left = false, seq = seq + 1, updated_at = now()
  where id = a.id;
end;
$$;
revoke all on function public.world_enter(text) from public, anon;
grant execute on function public.world_enter(text) to authenticated;

-- The only way into the Birthday Room's world: a live pass from birthday_unlock().
create or replace function public.birthday_enter(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a   public.room_actors;
  v_x real;
  v_y real;
begin
  if not public.birthday_session_ok(p_token) then
    raise exception 'birthday_locked' using errcode = '42501';
  end if;
  a := public.world_my_actor();
  if a.area = 'birthday' then return; end if;
  v_x := 66 + random() * 8;  v_y := 152 + random() * 12;   -- just inside the door, beside the jukebox
  update public.room_actors set
    area = 'birthday', x = v_x, y = v_y, from_x = v_x, from_y = v_y,
    walk_ms = 0, walk_started_at = now(), activity = 'idle', activity_until = null,
    seat_id = null, face_left = false, seq = seq + 1, updated_at = now()
  where id = a.id;
end;
$$;
revoke all on function public.birthday_enter(uuid) from public, anon;
grant execute on function public.birthday_enter(uuid) to authenticated;

-- Locking also sends your avatar back Home, so nobody is left standing in a room that has closed.
create or replace function public.birthday_lock(p_token uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_x   real := 232 + random() * 10;
  v_y   real := 146 + random() * 14;
begin
  update public.birthday_sessions set ended_at = now() where token = p_token and user_id = v_uid and ended_at is null;
  if v_uid is null then return; end if;
  update public.room_actors set
    area = 'home', x = v_x, y = v_y, from_x = v_x, from_y = v_y,
    activity = 'idle', activity_until = null, seat_id = null, walk_ms = 0, walk_started_at = now(), seq = seq + 1, updated_at = now()
  where user_id = v_uid and kind = 'person' and area = 'birthday';
end;
$$;
revoke all on function public.birthday_lock(uuid) from public, anon;
grant execute on function public.birthday_lock(uuid) to authenticated;
