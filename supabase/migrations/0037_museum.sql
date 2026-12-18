-- April 0037 — Memories, phase E: the Museum.
--
-- A third room (area 'museum'), reached only from the side navigation (its door leads back Home). Frames on the
-- wall show memories, a cabinet shows up to 6 earned trophies, there is a bench and a sleeping Lucky cushion.
-- `exhibits` records what hangs where. Frame slot = the room_furniture id of a museum_frame; cabinet slots are
-- 'cabinet-1'..'cabinet-6'. Clients only read; exhibit_set / exhibit_clear do the writing.

alter table public.room_actors    drop constraint if exists room_actors_area_check;
alter table public.room_actors    add  constraint room_actors_area_check    check (area in ('home', 'arcade', 'museum'));
alter table public.room_furniture drop constraint if exists room_furniture_area_check;
alter table public.room_furniture add  constraint room_furniture_area_check check (area in ('home', 'arcade', 'museum'));

alter table public.furniture_catalog drop constraint furniture_catalog_interaction_check;
alter table public.furniture_catalog add constraint furniture_catalog_interaction_check
  check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window', 'lamp', 'plant', 'jukebox', 'door', 'uno', 'scores', 'frame', 'cabinet'));

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter, seats) values
  ('museum_frame',   'Picture frame',  'wall',      'wall',  40, 34, 'frame',   1, true, '[]'),
  ('museum_cabinet', 'Trophy cabinet', 'wall',      'wall',  76, 40, 'cabinet', 1, true, '[]'),
  ('museum_bench',   'Museum bench',   'furniture', 'floor', 64, 18, 'sit',     1, true, '[{"dx":-14,"dy":-6,"face":"right"},{"dx":14,"dy":-6,"face":"left"}]'),
  ('museum_rug',     'Museum rug',     'decor',     'floor', 150, 14, null,     1, true, '[]'),
  ('museum_cushion', 'Lucky''s cushion','decor',    'floor', 30, 14, null,      1, true, '[]'),
  ('museum_door',    'Door home',      'furniture', 'floor', 30, 48, 'door',    1, true, '[]');

insert into public.room_unlocks (room_id, item_key)
select r.id, c.key from public.shared_rooms r cross join public.furniture_catalog c
 where c.key like 'museum\_%'
on conflict do nothing;

create or replace function public.seed_museum_room(p_room uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.room_furniture where room_id = p_room and area = 'museum') then return; end if;
  insert into public.room_furniture (room_id, item_key, x, y, layer, area) values
    (p_room, 'museum_rug',      166, 172, -1, 'museum'),
    (p_room, 'museum_door',      26, 128,  0, 'museum'),
    (p_room, 'museum_frame',     80,  44,  0, 'museum'),
    (p_room, 'museum_frame',    126,  44,  0, 'museum'),
    (p_room, 'museum_frame',    172,  44,  0, 'museum'),
    (p_room, 'museum_frame',     80,  90,  0, 'museum'),
    (p_room, 'museum_frame',    126,  90,  0, 'museum'),
    (p_room, 'museum_frame',    172,  90,  0, 'museum'),
    (p_room, 'museum_cabinet',  244,  70,  0, 'museum'),
    (p_room, 'museum_bench',    130, 160,  0, 'museum'),
    (p_room, 'museum_cushion',  262, 164, -1, 'museum'),
    (p_room, 'plant_fern',      302, 160,  0, 'museum'),
    (p_room, 'window_day',       30,  70,  0, 'museum');
end;
$$;
revoke all on function public.seed_museum_room(uuid) from public, anon, authenticated;

select public.seed_museum_room(id) from public.shared_rooms;

-- New rooms get a museum too.
do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.seed_starter_room(uuid)'::regprocedure) into v_def;
  v_new := replace(v_def, 'perform public.seed_arcade_room(p_room);', E'perform public.seed_arcade_room(p_room);\n  perform public.seed_museum_room(p_room);');
  if v_new = v_def then raise exception 'seed_starter_room patch did not apply'; end if;
  execute v_new;
end;
$$;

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

-- ---------------------------------------------------------------------------
-- Exhibits
-- ---------------------------------------------------------------------------
create table public.exhibits (
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  slot       text not null check (char_length(slot) between 1 and 40),
  kind       text not null check (kind in ('memory', 'trophy')),
  memory_id  uuid references public.memories (id) on delete cascade,
  trophy_key text,
  placed_by  uuid references public.profiles (id) on delete set null,
  placed_at  timestamptz not null default now(),
  primary key (room_id, slot),
  check ((kind = 'memory') = (memory_id is not null)),
  check ((kind = 'trophy') = (trophy_key is not null))
);
alter table public.exhibits enable row level security;
revoke all on public.exhibits from public, anon, authenticated;
grant select on public.exhibits to authenticated;
create policy exhibits_read on public.exhibits for select to authenticated using (public.is_room_member(room_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.exhibits;
  end if;
end;
$$;

create or replace function public.exhibit_set(p_slot text, p_kind text, p_id text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_uid  uuid := auth.uid();
  v_mem  uuid;
begin
  select m.room_id into v_room from public.room_members m where m.user_id = v_uid limit 1;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'not_a_member' using errcode = '42501'; end if;
  if p_kind not in ('memory', 'trophy') or p_id is null then raise exception 'bad_exhibit' using errcode = '22023'; end if;

  if p_slot ~ '^cabinet-[1-6]$' then
    if p_kind <> 'trophy' then raise exception 'bad_exhibit' using errcode = '22023'; end if;
  elsif p_slot ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if p_kind <> 'memory' then raise exception 'bad_exhibit' using errcode = '22023'; end if;
    if not exists (select 1 from public.room_furniture rf
                    where rf.id = p_slot::uuid and rf.room_id = v_room and rf.item_key = 'museum_frame' and rf.area = 'museum') then
      raise exception 'no_such_slot' using errcode = '22023';
    end if;
  else
    raise exception 'no_such_slot' using errcode = '22023';
  end if;

  if p_kind = 'memory' then
    if p_id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'no_such_memory' using errcode = '22023'; end if;
    v_mem := p_id::uuid;
    if not exists (select 1 from public.memories where id = v_mem and room_id = v_room and deleted_at is null) then
      raise exception 'no_such_memory' using errcode = '22023';
    end if;
    delete from public.exhibits where room_id = v_room and kind = 'memory' and memory_id = v_mem and slot <> p_slot;
    insert into public.exhibits (room_id, slot, kind, memory_id, placed_by)
      values (v_room, p_slot, 'memory', v_mem, v_uid)
    on conflict (room_id, slot) do update
      set kind = 'memory', memory_id = excluded.memory_id, trophy_key = null, placed_by = v_uid, placed_at = now();
  else
    if not exists (select 1 from public.room_achievements where room_id = v_room and key = p_id) then
      raise exception 'not_earned' using errcode = '22023';
    end if;
    delete from public.exhibits where room_id = v_room and kind = 'trophy' and trophy_key = p_id and slot <> p_slot;
    insert into public.exhibits (room_id, slot, kind, trophy_key, placed_by)
      values (v_room, p_slot, 'trophy', p_id, v_uid)
    on conflict (room_id, slot) do update
      set kind = 'trophy', trophy_key = excluded.trophy_key, memory_id = null, placed_by = v_uid, placed_at = now();
  end if;
end;
$$;

create or replace function public.exhibit_clear(p_slot text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select m.room_id into v_room from public.room_members m where m.user_id = auth.uid() limit 1;
  if v_room is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  delete from public.exhibits where room_id = v_room and slot = p_slot;
end;
$$;

-- A deleted memory leaves its frame (restoring it does not hang it again).
create or replace function public.trg_memory_unhang()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.deleted_at is not null and old.deleted_at is null then
    delete from public.exhibits where memory_id = new.id;
  end if;
  return new;
end;
$$;
create trigger memories_unhang after update of deleted_at on public.memories
  for each row execute function public.trg_memory_unhang();

revoke all on function public.exhibit_set(text, text, text), public.exhibit_clear(text), public.trg_memory_unhang() from public, anon, authenticated;
grant execute on function public.exhibit_set(text, text, text), public.exhibit_clear(text) to authenticated;
