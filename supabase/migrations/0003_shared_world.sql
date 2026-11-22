-- April — the authoritative shared world.
--
-- One row per character in a room (each person, plus the cat). Clients NEVER write these rows;
-- they call the world_* functions below, which validate the action and update the single source of
-- truth. Every device renders the same rows (delivered through Supabase Realtime), so there is one
-- world, not one simulation per browser.
--
-- Motion model: a walk is stored as (from, to, started_at, duration). Any client can compute where
-- a character is at any instant, so we never stream positions. The cat's behaviour is chosen here
-- in the database (world_cat_step), not by whichever browser happens to be open.

-- ---------------------------------------------------------------------------
-- Seats (data, not code): where people can sit on a piece of furniture.
-- dx/dy are offsets from the item's bottom-centre anchor; "face" is the resting direction.
-- ---------------------------------------------------------------------------
alter table public.furniture_catalog add column seats jsonb not null default '[]'::jsonb;

update public.furniture_catalog
   set seats = '[{"dx":-10,"dy":-11,"face":"right"},{"dx":10,"dy":-11,"face":"left"}]'::jsonb
 where key = 'sofa';

-- ---------------------------------------------------------------------------
-- Actors
-- ---------------------------------------------------------------------------
create table public.room_actors (
  id              uuid primary key default gen_random_uuid(),
  room_id         uuid not null references public.shared_rooms (id) on delete cascade,
  kind            text not null check (kind in ('person', 'cat')),
  user_id         uuid references public.profiles (id) on delete cascade,
  name            text not null default '',
  -- destination (and resting position once any walk has finished)
  x               real not null check (x between 0 and 320),
  y               real not null check (y between 0 and 180),
  -- where the current walk began
  from_x          real not null,
  from_y          real not null,
  walk_started_at timestamptz not null default now(),
  walk_ms         integer not null default 0 check (walk_ms >= 0),
  -- facing once at rest (while walking, clients face the direction of travel)
  face_left       boolean not null default false,
  activity        text not null default 'idle',
  activity_until  timestamptz,
  -- person: "<furniture uuid>:<seat index>"; cat: "<furniture uuid>:cat" while perched
  seat_id         text,
  seq             bigint not null default 0,
  updated_at      timestamptz not null default now(),
  check ((kind = 'person') = (user_id is not null)),
  check (
    (kind = 'person' and activity in ('idle', 'sit', 'wave', 'dance')) or
    (kind = 'cat'    and activity in ('idle', 'sit', 'sleep', 'loaf', 'stretch', 'play', 'purr'))
  )
);

create unique index room_actors_person_idx on public.room_actors (room_id, user_id) where kind = 'person';
create unique index room_actors_cat_idx    on public.room_actors (room_id) where kind = 'cat';
create unique index room_actors_seat_idx   on public.room_actors (room_id, seat_id) where seat_id is not null;
create index room_actors_room_idx          on public.room_actors (room_id);

alter table public.room_actors enable row level security;

create policy room_actors_select on public.room_actors
  for select to authenticated using (public.is_room_member(room_id));

-- Read-only for clients. All changes go through the world_* functions.
revoke all on public.room_actors from anon, authenticated;
grant select on public.room_actors to authenticated;

-- Realtime delivery of durable world changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.room_actors;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Seed actors whenever a room or a member appears (and backfill what already exists)
-- ---------------------------------------------------------------------------
create or replace function public.trg_room_gets_cat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.room_actors (room_id, kind, name, x, y, from_x, from_y, activity)
  values (new.id, 'cat', 'Miso', 164, 166, 164, 166, 'sit');
  return new;
end;
$$;

create or replace function public.trg_member_gets_actor()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_slot integer;
  v_x    real;
  v_y    real;
begin
  select count(*) into v_slot from public.room_actors where room_id = new.room_id and kind = 'person';
  v_x := case v_slot when 0 then 150 else 192 end;
  v_y := case v_slot when 0 then 152 else 158 end;
  insert into public.room_actors (room_id, kind, user_id, x, y, from_x, from_y, face_left)
  values (new.room_id, 'person', new.user_id, v_x, v_y, v_x, v_y, v_slot > 0)
  on conflict do nothing;
  return new;
end;
$$;

create trigger shared_rooms_gets_cat
  after insert on public.shared_rooms
  for each row execute function public.trg_room_gets_cat();

create trigger room_members_get_actor
  after insert on public.room_members
  for each row execute function public.trg_member_gets_actor();

insert into public.room_actors (room_id, kind, name, x, y, from_x, from_y, activity)
select r.id, 'cat', 'Miso', 164, 166, 164, 166, 'sit'
  from public.shared_rooms r
 where not exists (select 1 from public.room_actors a where a.room_id = r.id and a.kind = 'cat');

insert into public.room_actors (room_id, kind, user_id, x, y, from_x, from_y, face_left)
select m.room_id, 'person', m.user_id,
       case when m.rn = 1 then 150 else 192 end, case when m.rn = 1 then 152 else 158 end,
       case when m.rn = 1 then 150 else 192 end, case when m.rn = 1 then 152 else 158 end,
       m.rn > 1
  from (select rm.*, row_number() over (partition by rm.room_id order by rm.joined_at) as rn
          from public.room_members rm) m
 where not exists (select 1 from public.room_actors a where a.room_id = m.room_id and a.user_id = m.user_id);

-- ---------------------------------------------------------------------------
-- Internal helpers (not callable by clients)
-- ---------------------------------------------------------------------------

-- Where an actor is at time t, derived from its walk.
create or replace function public.world_pos(a public.room_actors, t timestamptz, out px real, out py real)
language plpgsql
stable
set search_path = ''
as $$
declare
  f real;
begin
  if a.walk_ms <= 0 then
    px := a.x; py := a.y; return;
  end if;
  f := least(1.0, greatest(0.0, extract(epoch from (t - a.walk_started_at)) * 1000.0 / a.walk_ms));
  px := a.from_x + (a.x - a.from_x) * f;
  py := a.from_y + (a.y - a.from_y) * f;
end;
$$;

-- Starts a walk from wherever the actor is right now. Returns the walk's duration in ms.
create or replace function public.world_apply(
  p_id uuid, p_tx real, p_ty real, p_speed real, p_face_left boolean,
  p_activity text, p_hold_ms integer, p_seat text
) returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    public.room_actors;
  cx   real;
  cy   real;
  ms   integer;
begin
  select * into a from public.room_actors where id = p_id;
  select px, py into cx, cy from public.world_pos(a, now());
  ms := round(sqrt((p_tx - cx) ^ 2 + (p_ty - cy) ^ 2) / p_speed * 1000.0);
  -- One UPDATE per action, so every client receives exactly one change event.
  update public.room_actors set
    from_x = cx, from_y = cy, x = p_tx, y = p_ty,
    walk_started_at = now(), walk_ms = ms,
    face_left = coalesce(p_face_left, case when abs(p_tx - cx) > 1 then p_tx < cx else a.face_left end),
    activity = p_activity,
    activity_until = case when p_hold_ms is null then null
                          else now() + ((ms + p_hold_ms) || ' milliseconds')::interval end,
    seat_id = p_seat,
    seq = seq + 1, updated_at = now()
  where id = p_id;
  return ms;
end;
$$;

create or replace function public.world_check_coord(p real)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p is null or p <> p or abs(p) > 100000 then
    raise exception 'bad_coordinates' using errcode = '22023';
  end if;
end;
$$;

create or replace function public.world_my_actor()
returns public.room_actors
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.room_actors;
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  select * into a from public.room_actors
   where user_id = (select auth.uid()) and kind = 'person' for update;
  if not found then
    raise exception 'no_actor' using errcode = 'P0002';
  end if;
  return a;
end;
$$;

-- If the cat is lounging on a piece of furniture a person is about to sit on, it hops down.
create or replace function public.world_cat_hops_off(p_room uuid, p_furniture uuid, p_to_x real, p_to_y real)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.room_actors;
begin
  select * into c from public.room_actors
   where room_id = p_room and kind = 'cat' and seat_id like p_furniture::text || ':%' for update;
  if not found then return; end if;
  perform public.world_apply(c.id, least(300, greatest(16, p_to_x)), least(172, greatest(136, p_to_y)), 34, null, 'idle', 2500, null);
end;
$$;

-- ---------------------------------------------------------------------------
-- Client-facing actions
-- ---------------------------------------------------------------------------

create or replace function public.world_now()
returns timestamptz
language sql
stable
set search_path = ''
as $$ select clock_timestamp(); $$;

create or replace function public.world_move(p_x real, p_y real)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.room_actors;
begin
  perform public.world_check_coord(p_x);
  perform public.world_check_coord(p_y);
  a := public.world_my_actor();
  perform public.world_apply(a.id, least(308, greatest(12, p_x)), least(172, greatest(130, p_y)), 46, null, 'idle', null, null);
end;
$$;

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
   where rf.id = v_fid and rf.room_id = a.room_id and c.interaction = 'sit';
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

  -- Make room for the cat first, so the person never sits on it.
  perform public.world_cat_hops_off(a.room_id, f.id, f.x + 42, f.y + 8);

  perform public.world_apply(a.id, v_ax, v_ay, 46, (v_seat ->> 'face') = 'left', 'sit', null, p_seat);
end;
$$;

create or replace function public.world_stand()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.room_actors;
begin
  a := public.world_my_actor();
  if a.seat_id is null then return; end if;
  perform public.world_apply(a.id, a.x, least(172, a.y + 14)::real, 46, null, 'idle', null, null);
end;
$$;

create or replace function public.world_emote(p_emote text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.room_actors;
begin
  if p_emote not in ('wave', 'dance') then
    raise exception 'unknown_emote' using errcode = '22023';
  end if;
  a := public.world_my_actor();
  if a.seat_id is not null then
    raise exception 'stand_first' using errcode = 'P0001';
  end if;
  -- The emote plays after any walk in progress has finished.
  update public.room_actors
     set activity = p_emote,
         activity_until = greatest(now(), a.walk_started_at + (a.walk_ms || ' milliseconds')::interval)
           + (case p_emote when 'wave' then 3500 else 7000 end || ' milliseconds')::interval,
         seq = seq + 1, updated_at = now()
   where id = a.id;
end;
$$;

create or replace function public.world_pet_cat()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    public.room_actors;
  c    public.room_actors;
  ax   real; ay real;
  cx   real; cy real;
begin
  a := public.world_my_actor();
  select * into c from public.room_actors where room_id = a.room_id and kind = 'cat' for update;
  if not found then return; end if;

  select px, py into ax, ay from public.world_pos(a, now());
  select px, py into cx, cy from public.world_pos(c, now());
  -- You have to actually be next to the cat (a little slack for network delay).
  if sqrt((ax - cx) ^ 2 + (ay - cy) ^ 2) > 40 then
    raise exception 'too_far' using errcode = 'P0001';
  end if;

  perform public.world_apply(c.id, cx, cy, 34, ax < cx, 'purr', 5000, c.seat_id);
end;
$$;

-- Picks where the cat goes next. Free spots only; the sofa only when nobody is on it.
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
begin
  select rf.* into sofa from public.room_furniture rf
    join public.furniture_catalog c on c.key = rf.item_key
   where rf.room_id = p_room and c.interaction = 'sit' order by rf.id limit 1;
  select * into rug  from public.room_furniture where room_id = p_room and item_key like 'rug%'  limit 1;
  select * into lamp from public.room_furniture where room_id = p_room and item_key = 'floor_lamp' limit 1;
  perch := null;

  if sofa.id is not null and r < 0.30
     and not exists (select 1 from public.room_actors o where o.room_id = p_room and o.seat_id like sofa.id::text || ':%') then
    sx := sofa.x; sy := sofa.y - 9; perch := sofa.id::text || ':cat';
  elsif rug.id is not null and r < 0.60 then
    sx := rug.x + (random() - 0.5) * 50; sy := least(170, rug.y - 5);
  elsif lamp.id is not null and r < 0.75 then
    sx := lamp.x + 12; sy := least(170, lamp.y + 8);
  else
    sx := 24 + random() * 276; sy := 142 + random() * 28;
  end if;
end;
$$;

-- Advances the cat's life by one behaviour. Any member may ask; the database decides whether it is
-- due (so two phones asking at once is harmless) and what the cat does. No clocks, hunger or decay:
-- the cat only ever idles, wanders, naps and plays.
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

  -- The person nearest the cat (it likes company).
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
    v_face := v_dest_x > p_x;                       -- the person is to the cat's left
    if p_act = 'dance' and p_until is not null and p_until > now() then
      v_act := 'play'; v_hold := 7000;
    else
      v_act := 'sit'; v_hold := 6000 + (random() * 4000)::integer;
    end if;
  else
    select * into spot from public.world_cat_spot(v_room);
    v_dest_x := spot.sx; v_dest_y := spot.sy; v_perch := spot.perch;
    r := random();
    if r < 0.42 then v_act := 'sleep';   v_hold := 30000 + (random() * 40000)::integer;
    elsif r < 0.54 then v_act := 'loaf';    v_hold := 15000 + (random() * 15000)::integer;
    elsif r < 0.66 then v_act := 'stretch'; v_hold := 3200; v_dest_x := cx; v_dest_y := cy; v_perch := c.seat_id;
    elsif r < 0.80 then v_act := 'play';    v_hold := 8000 + (random() * 4000)::integer;
    else                 v_act := 'idle';    v_hold := 3000 + (random() * 3000)::integer;
    end if;
  end if;

  perform public.world_apply(c.id, v_dest_x, v_dest_y, 34, v_face, v_act, v_hold, v_perch);
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges: internal helpers are not callable by clients.
-- ---------------------------------------------------------------------------
revoke all on function public.world_pos(public.room_actors, timestamptz)                          from public, anon, authenticated;
revoke all on function public.world_apply(uuid, real, real, real, boolean, text, integer, text)  from public, anon, authenticated;
revoke all on function public.world_check_coord(real)                                            from public, anon, authenticated;
revoke all on function public.world_my_actor()                                                   from public, anon, authenticated;
revoke all on function public.world_cat_hops_off(uuid, uuid, real, real)                         from public, anon, authenticated;
revoke all on function public.world_cat_spot(uuid)                                               from public, anon, authenticated;
revoke all on function public.trg_room_gets_cat()                                                from public, anon, authenticated;
revoke all on function public.trg_member_gets_actor()                                            from public, anon, authenticated;

revoke all on function public.world_now()            from public, anon, authenticated;
revoke all on function public.world_move(real, real) from public, anon, authenticated;
revoke all on function public.world_sit(text)        from public, anon, authenticated;
revoke all on function public.world_stand()          from public, anon, authenticated;
revoke all on function public.world_emote(text)      from public, anon, authenticated;
revoke all on function public.world_pet_cat()        from public, anon, authenticated;
revoke all on function public.world_cat_step()       from public, anon, authenticated;

grant execute on function public.world_now()            to authenticated;
grant execute on function public.world_move(real, real) to authenticated;
grant execute on function public.world_sit(text)        to authenticated;
grant execute on function public.world_stand()          to authenticated;
grant execute on function public.world_emote(text)      to authenticated;
grant execute on function public.world_pet_cat()        to authenticated;
grant execute on function public.world_cat_step()       to authenticated;

-- The furniture catalog gained a column; its read grant already covers it.
