-- April — the Arcade becomes a real room: you can walk, sit and use things there, like at Home.
--
-- Same shared world, one more AREA. Each person actor lives in either 'home' or 'arcade'; furniture
-- belongs to an area too. Lucky stays at Home. The door in each room calls world_enter().

alter table public.room_actors    add column area text not null default 'home' check (area in ('home', 'arcade'));
alter table public.room_furniture add column area text not null default 'home' check (area in ('home', 'arcade'));
create index room_furniture_area_idx on public.room_furniture (room_id, area);

-- New things you can do with an object.
alter table public.furniture_catalog drop constraint furniture_catalog_interaction_check;
alter table public.furniture_catalog add constraint furniture_catalog_interaction_check
  check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window', 'lamp', 'plant', 'jukebox', 'door', 'uno', 'scores'));

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter, seats) values
  ('arc_table',   'Card table',    'furniture', 'floor', 72, 30, 'sit',   1, true, '[{"dx":-27,"dy":-8,"face":"right"},{"dx":27,"dy":-8,"face":"left"}]'),
  ('arc_couch',   'Lounge couch',  'furniture', 'floor', 56, 26, 'sit',   1, true, '[{"dx":-10,"dy":-9,"face":"right"},{"dx":10,"dy":-9,"face":"left"}]'),
  ('arc_cabinet', 'UNO cabinet',   'furniture', 'floor', 26, 50, 'uno',   1, true, '[]'),
  ('arc_door',    'Door home',     'furniture', 'floor', 30, 48, 'door',  1, true, '[]'),
  ('arc_board',   'Scoreboard',    'wall',      'wall',  78, 50, 'scores',1, true, '[]'),
  ('arc_neon',    'Neon sign',     'wall',      'wall',  96, 14, null,    1, true, '[]'),
  ('arc_rug',     'Arcade rug',    'decor',     'floor', 110, 14, null,   1, true, '[]');

insert into public.room_unlocks (room_id, item_key)
select r.id, c.key from public.shared_rooms r cross join public.furniture_catalog c
 where c.key like 'arc\_%'
on conflict do nothing;

create or replace function public.seed_arcade_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.room_furniture where room_id = p_room and area = 'arcade') then return; end if;
  insert into public.room_furniture (room_id, item_key, x, y, layer, area) values
    (p_room, 'arc_rug',     166, 172, -1, 'arcade'),
    (p_room, 'arc_door',     26, 128,  0, 'arcade'),
    (p_room, 'window_day',   92,  84,  0, 'arcade'),
    (p_room, 'arc_neon',    160,  24,  0, 'arcade'),
    (p_room, 'arc_board',   268,  70,  0, 'arcade'),
    (p_room, 'arc_cabinet',  76, 152,  0, 'arcade'),
    (p_room, 'plant_fern',  114, 160,  0, 'arcade'),
    (p_room, 'arc_table',   166, 160,  0, 'arcade'),
    (p_room, 'arc_couch',   242, 160,  0, 'arcade'),
    (p_room, 'jukebox',     300, 158,  0, 'arcade');
end;
$$;
revoke all on function public.seed_arcade_room(uuid) from public, anon, authenticated;

select public.seed_arcade_room(id) from public.shared_rooms;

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
  perform public.seed_arcade_room(p_room);
end;
$$;

-- ---------------------------------------------------------------------------
-- Lucky only cares about the Home area
-- ---------------------------------------------------------------------------
do $$
declare
  v_def text;
  v_new text;
begin
  select pg_get_functiondef('public.world_cat_spot(uuid)'::regprocedure) into v_def;
  v_new := replace(v_def, 'where rf.room_id = p_room and c.interaction = ''sit''', 'where rf.room_id = p_room and rf.area = ''home'' and c.interaction = ''sit''');
  if v_new = v_def then raise exception 'world_cat_spot patch did not apply'; end if;
  execute v_new;

  select pg_get_functiondef('public.world_cat_step()'::regprocedure) into v_def;
  v_new := replace(v_def, 'where a.room_id = v_room and a.kind = ''person''', 'where a.room_id = v_room and a.kind = ''person'' and a.area = ''home''');
  if v_new = v_def then raise exception 'world_cat_step patch did not apply'; end if;
  execute v_new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sitting only works on furniture in the area you are in
-- ---------------------------------------------------------------------------
create or replace function public.world_sit(p_seat text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a      public.room_actors;
  v_fid  uuid;
  v_idx  integer;
  f      public.room_furniture;
  v_seat jsonb;
  v_ax   real;
  v_ay   real;
begin
  if p_seat is null or p_seat !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}:[0-9]{1,2}$' then
    raise exception 'no_such_seat' using errcode = '22023';
  end if;
  a := public.world_my_actor();
  v_fid := split_part(p_seat, ':', 1)::uuid;
  v_idx := split_part(p_seat, ':', 2)::integer;

  select rf.* into f
    from public.room_furniture rf
    join public.furniture_catalog c on c.key = rf.item_key
   where rf.id = v_fid and rf.room_id = a.room_id and rf.area = a.area and c.interaction = 'sit';
  if not found then
    raise exception 'no_such_seat' using errcode = '22023';
  end if;

  select c.seats -> v_idx into v_seat from public.furniture_catalog c where c.key = f.item_key;
  if v_seat is null or jsonb_typeof(v_seat) <> 'object' then
    raise exception 'no_such_seat' using errcode = '22023';
  end if;

  if exists (select 1 from public.room_actors o where o.room_id = a.room_id and o.seat_id = p_seat and o.id <> a.id) then
    raise exception 'seat_taken' using errcode = 'P0001';
  end if;

  v_ax := f.x + (v_seat ->> 'dx')::real;
  v_ay := f.y + (v_seat ->> 'dy')::real;

  if a.area = 'home' then
    perform public.world_cat_hops_off(a.room_id, f.id, f.x + 42, f.y + 8);
  end if;

  perform public.world_apply(a.id, v_ax, v_ay, 46, (v_seat ->> 'face') = 'left', 'sit', null, p_seat);
end;
$$;

-- ---------------------------------------------------------------------------
-- The doors. Only moves you if you are not already there, so a page reload keeps your spot.
-- ---------------------------------------------------------------------------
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
  if p_area not in ('home', 'arcade') then
    raise exception 'unknown_area' using errcode = '22023';
  end if;
  a := public.world_my_actor();
  if a.area = p_area then return; end if;

  if p_area = 'arcade' then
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

-- ---------------------------------------------------------------------------
-- Winning pays XP, and the table shows how much
-- ---------------------------------------------------------------------------
create or replace function public.uno_finish(p_match uuid, p_winner uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m   public.game_matches;
  v_x integer;
begin
  select * into m from public.game_matches where id = p_match for update;
  v_x := public.grant_home_xp(m.room_id, 'uno_win', 30, 150) + public.grant_home_xp(m.room_id, 'uno_played', 10, 50);
  update public.game_matches
     set status = 'finished', winner = p_winner, turn = null,
         state = p_state || jsonb_build_object('xp', v_x), seq = seq + 1,
         updated_at = now(), finished_at = now()
   where id = p_match;
end;
$$;
revoke all on function public.uno_finish(uuid, uuid, jsonb) from public, anon, authenticated;
