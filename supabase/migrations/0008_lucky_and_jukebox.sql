-- April — Home v1: Lucky grows up, and the room gets a jukebox.
--
--  * the cat can groom, and sleeps in her own bed
--  * you can play with her (shared, visible to both)
--  * accessories she can wear, unlocked by room level
--  * a jukebox corner and a cat bed join every room (existing and new)

-- ---------------------------------------------------------------------------
-- New cat activity: groom
-- ---------------------------------------------------------------------------
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.room_actors'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%sleep%'
  loop
    execute format('alter table public.room_actors drop constraint %I', c);
  end loop;
end $$;

alter table public.room_actors add constraint room_actors_activity_check check (
  (kind = 'person' and activity in ('idle', 'sit', 'wave', 'dance')) or
  (kind = 'cat'    and activity in ('idle', 'sit', 'sleep', 'loaf', 'stretch', 'play', 'purr', 'groom'))
);

-- ---------------------------------------------------------------------------
-- Catalog: jukebox + cat bed
-- ---------------------------------------------------------------------------
alter table public.furniture_catalog drop constraint furniture_catalog_interaction_check;
alter table public.furniture_catalog add constraint furniture_catalog_interaction_check
  check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window', 'lamp', 'plant', 'jukebox'));

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter) values
  ('jukebox', 'Jukebox',  'furniture', 'floor', 22, 36, 'jukebox', 1, true),
  ('cat_bed', 'Cat bed',  'decor',     'floor', 24, 9,  null,      1, true);

-- Existing rooms get both.
insert into public.room_unlocks (room_id, item_key)
select r.id, k.key from public.shared_rooms r cross join (values ('jukebox'), ('cat_bed')) as k(key)
on conflict do nothing;

insert into public.room_furniture (room_id, item_key, x, y, layer)
select r.id, 'jukebox', 309, 158, 0 from public.shared_rooms r
 where not exists (select 1 from public.room_furniture f where f.room_id = r.id and f.item_key = 'jukebox');
insert into public.room_furniture (room_id, item_key, x, y, layer)
select r.id, 'cat_bed', 168, 169, -1 from public.shared_rooms r
 where not exists (select 1 from public.room_furniture f where f.room_id = r.id and f.item_key = 'cat_bed');

-- New rooms get them too.
create or replace function public.seed_starter_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.room_unlocks (room_id, item_key)
  select p_room, c.key from public.furniture_catalog c where c.starter;

  insert into public.room_furniture (room_id, item_key, x, y, layer) values
    (p_room, 'rug_round',    140, 172, -1),
    (p_room, 'cat_bed',      168, 169, -1),
    (p_room, 'bookshelf',     28, 150,  0),
    (p_room, 'plant_fern',    62, 160,  0),
    (p_room, 'window_day',    96,  84,  0),
    (p_room, 'sofa',         118, 160,  0),
    (p_room, 'photo_wall',   172,  80,  0),
    (p_room, 'floor_lamp',   190, 156,  0),
    (p_room, 'arcade',       214, 152,  0),
    (p_room, 'trophy_shelf', 238,  66,  0),
    (p_room, 'desk_setup',   272, 152,  0),
    (p_room, 'calendar',     298,  66,  0),
    (p_room, 'jukebox',      309, 158,  0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Cat accessories: unlocked by room level, chosen together
-- ---------------------------------------------------------------------------
create table public.cat_accessories (
  key            text primary key check (key ~ '^[a-z0-9_]+$'),
  name           text not null,
  min_room_level integer not null check (min_room_level >= 1)
);
alter table public.cat_accessories enable row level security;
create policy cat_accessories_select on public.cat_accessories for select to authenticated using (true);
revoke all on public.cat_accessories from public, anon, authenticated;
grant select on public.cat_accessories to authenticated;

insert into public.cat_accessories (key, name, min_room_level) values
  ('collar_red',   'Red collar',   1),
  ('bow_pink',     'Pink bow',     2),
  ('bandana_blue', 'Blue bandana', 3),
  ('party_hat',    'Party hat',    4),
  ('flower_crown', 'Flower crown', 5),
  ('crown_gold',   'Little crown', 6);

alter table public.shared_rooms add column cat_accessory text references public.cat_accessories (key);

-- Pass null (or an empty string) to take it off.
create or replace function public.room_set_cat_accessory(p_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid;
  v_level integer;
  v_min   integer;
  v_key   text := nullif(btrim(coalesce(p_key, '')), '');
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;

  if v_key is not null then
    select min_room_level into v_min from public.cat_accessories where key = v_key;
    if v_min is null then raise exception 'no_such_accessory' using errcode = '22023'; end if;
    select level into v_level from public.room_progression where room_id = v_room;
    if coalesce(v_level, 1) < v_min then raise exception 'accessory_locked' using errcode = 'P0001'; end if;
  end if;

  update public.shared_rooms set cat_accessory = v_key where id = v_room;
end;
$$;

-- ---------------------------------------------------------------------------
-- Playing with Lucky (you have to be next to her, like petting)
-- ---------------------------------------------------------------------------
create or replace function public.world_cat_play()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a  public.room_actors;
  c  public.room_actors;
  ax real; ay real; cx real; cy real;
begin
  a := public.world_my_actor();
  select * into c from public.room_actors where room_id = a.room_id and kind = 'cat' for update;
  if not found then return; end if;

  select px, py into ax, ay from public.world_pos(a, now());
  select px, py into cx, cy from public.world_pos(c, now());
  if sqrt((ax - cx) ^ 2 + (ay - cy) ^ 2) > 40 then
    raise exception 'too_far' using errcode = 'P0001';
  end if;

  perform public.world_apply(c.id, cx, cy, 34, ax < cx, 'play', 8000, c.seat_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- Lucky's day: she now grooms, and naps in her bed
-- ---------------------------------------------------------------------------
create or replace function public.world_cat_spot(p_room uuid, out sx real, out sy real, out perch text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      double precision := random();
  sofa   public.room_furniture;
  rug    public.room_furniture;
  lamp   public.room_furniture;
  bed    public.room_furniture;
begin
  select rf.* into sofa from public.room_furniture rf
    join public.furniture_catalog c on c.key = rf.item_key
   where rf.room_id = p_room and c.interaction = 'sit' order by rf.id limit 1;
  select * into rug  from public.room_furniture where room_id = p_room and item_key like 'rug%'  limit 1;
  select * into lamp from public.room_furniture where room_id = p_room and item_key = 'floor_lamp' limit 1;
  select * into bed  from public.room_furniture where room_id = p_room and item_key = 'cat_bed' limit 1;
  perch := null;

  if bed.id is not null and r < 0.30 then
    sx := bed.x; sy := bed.y - 2;                       -- her bed (the step below makes her nap there)
  elsif sofa.id is not null and r < 0.50
     and not exists (select 1 from public.room_actors o where o.room_id = p_room and o.seat_id like sofa.id::text || ':%') then
    sx := sofa.x; sy := sofa.y - 9; perch := sofa.id::text || ':cat';
  elsif rug.id is not null and r < 0.70 then
    sx := rug.x + (random() - 0.5) * 50; sy := least(170, rug.y - 5);
  elsif lamp.id is not null and r < 0.82 then
    sx := lamp.x + 12; sy := least(170, lamp.y + 8);
  else
    sx := 24 + random() * 276; sy := 142 + random() * 28;
  end if;
end;
$$;

create or replace function public.world_cat_step()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  c      public.room_actors;
  cx real; cy real;
  p_x real; p_y real; p_act text; p_until timestamptz; p_seat text; p_found boolean := false;
  spot   record;
  bed    public.room_furniture;
  r      double precision := random();
  v_act  text;
  v_hold integer;
  v_dest_x real; v_dest_y real; v_perch text := null;
  v_face boolean := null;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select * into c from public.room_actors where room_id = v_room and kind = 'cat' for update;
  if not found then return false; end if;
  if c.activity_until is not null and c.activity_until > now() then return false; end if;
  if now() - c.updated_at < interval '4 seconds' then return false; end if;

  select px, py into cx, cy from public.world_pos(c, now());

  -- The person nearest the cat (she likes company).
  select pos.px, pos.py, a.activity, a.activity_until, a.seat_id, true
    into p_x, p_y, p_act, p_until, p_seat, p_found
    from public.room_actors a, lateral public.world_pos(a, now()) as pos
   where a.room_id = v_room and a.kind = 'person'
   order by (pos.px - cx) ^ 2 + (pos.py - cy) ^ 2
   limit 1;

  if p_found and r < 0.32 then
    -- React to a person.
    v_dest_x := least(300, greatest(16, p_x + case when random() < 0.5 then -18 else 18 end));
    v_dest_y := least(172, greatest(138, p_y + case when p_seat is not null then 16 else 5 end));
    v_face := v_dest_x > p_x;
    if p_act = 'dance' and p_until is not null and p_until > now() then
      v_act := 'play'; v_hold := 7000;
    elsif p_act = 'wave' and p_until is not null and p_until > now() then
      v_act := 'purr'; v_hold := 4000;               -- waves get a happy purr
    else
      v_act := 'sit'; v_hold := 6000 + (random() * 4000)::integer;
    end if;
  else
    select * into spot from public.world_cat_spot(v_room);
    v_dest_x := spot.sx; v_dest_y := spot.sy; v_perch := spot.perch;
    select * into bed from public.room_furniture where room_id = v_room and item_key = 'cat_bed' limit 1;
    r := random();
    if bed.id is not null and spot.sx = bed.x and spot.sy = bed.y - 2 then
      v_act := 'sleep'; v_hold := 40000 + (random() * 50000)::integer;   -- the bed is for long naps
    elsif r < 0.34 then v_act := 'sleep';   v_hold := 30000 + (random() * 40000)::integer;
    elsif r < 0.44 then v_act := 'loaf';    v_hold := 15000 + (random() * 15000)::integer;
    elsif r < 0.54 then v_act := 'stretch'; v_hold := 3200; v_dest_x := cx; v_dest_y := cy; v_perch := c.seat_id;
    elsif r < 0.68 then v_act := 'groom';   v_hold := 5000 + (random() * 4000)::integer;
    elsif r < 0.80 then v_act := 'play';    v_hold := 8000 + (random() * 4000)::integer;
    else                 v_act := 'idle';    v_hold := 3000 + (random() * 3000)::integer;
    end if;
  end if;

  perform public.world_apply(c.id, v_dest_x, v_dest_y, 34, v_face, v_act, v_hold, v_perch);
  return true;
end;
$$;

revoke all on function public.world_cat_spot(uuid)               from public, anon, authenticated;
revoke all on function public.world_cat_step()                   from public, anon, authenticated;
revoke all on function public.world_cat_play()                   from public, anon, authenticated;
revoke all on function public.room_set_cat_accessory(text)       from public, anon, authenticated;
grant execute on function public.world_cat_step()                to authenticated;
grant execute on function public.world_cat_play()                to authenticated;
grant execute on function public.room_set_cat_accessory(text)    to authenticated;
