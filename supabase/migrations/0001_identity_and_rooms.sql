-- April — Milestone 1: identity, invitations, shared room foundation.
-- All timestamps are timestamptz (UTC). All primary keys are UUIDs unless a natural key is clearer.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  is_owner      boolean not null default false,
  avatar_config jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Exactly one owner (the person who set April up and can issue the invitation).
create unique index profiles_single_owner on public.profiles (is_owner) where is_owner;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.user_settings (
  user_id                uuid primary key references public.profiles (id) on delete cascade,
  reduce_motion          boolean not null default false,
  screen_effects_enabled boolean not null default true,
  game_sounds_enabled    boolean not null default false,
  sound_volume           numeric(3, 2) not null default 0.80 check (sound_volume between 0 and 1),
  updated_at             timestamptz not null default now()
);

create trigger user_settings_set_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

create table public.shared_rooms (
  id         uuid primary key default gen_random_uuid(),
  name       text not null default 'Our Little World' check (char_length(name) between 1 and 60),
  wall_key   text not null default 'blossom_stripes',
  floor_key  text not null default 'oak_planks',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger shared_rooms_set_updated_at
  before update on public.shared_rooms
  for each row execute function public.set_updated_at();

create table public.room_members (
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id),
  unique (user_id) -- one room per person for now; relax later if April grows
);

-- Room XP/level. Level is derived from XP so the curve lives in exactly one place:
-- cumulative XP needed to reach level L is 50 * (L - 1) * L  (L2=100, L5=1000, L10=4500, L20=19000).
-- Mirrored in src/features/progression/room-level.ts — keep the two in sync.
create table public.room_progression (
  room_id    uuid primary key references public.shared_rooms (id) on delete cascade,
  xp         integer not null default 0 check (xp >= 0),
  level      integer generated always as (floor((1 + sqrt(1 + xp / 12.5)) / 2)::integer) stored,
  updated_at timestamptz not null default now()
);

create trigger room_progression_set_updated_at
  before update on public.room_progression
  for each row execute function public.set_updated_at();

-- Static catalog of things that can exist in a room. Seeded by migrations.
create table public.furniture_catalog (
  key             text primary key check (key ~ '^[a-z0-9_]+$'),
  name            text not null,
  category        text not null check (category in ('furniture', 'decor', 'wall')),
  placement       text not null check (placement in ('floor', 'wall')),
  width           integer not null check (width > 0),
  height          integer not null check (height > 0),
  interaction     text check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window')),
  min_room_level  integer not null default 1 check (min_room_level >= 1),
  starter         boolean not null default false
);

-- What a room has unlocked (the "inventory" is unlocks minus nothing: items can be placed repeatedly).
create table public.room_unlocks (
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  item_key    text not null references public.furniture_catalog (key),
  unlocked_at timestamptz not null default now(),
  primary key (room_id, item_key)
);

-- Placed furniture. Coordinates live in the room's logical 320x180 pixel space,
-- anchored at the item's bottom-centre. See ARCHITECTURE.md.
create table public.room_furniture (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  item_key   text not null references public.furniture_catalog (key),
  x          integer not null check (x between 0 and 320),
  y          integer not null check (y between 0 and 180),
  layer      integer not null default 0 check (layer between -5 and 5),
  flipped    boolean not null default false,
  placed_by  uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create index room_furniture_room_idx on public.room_furniture (room_id);

create trigger room_furniture_set_updated_at
  before update on public.room_furniture
  for each row execute function public.set_updated_at();

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  code_hash   text not null unique,
  created_by  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  redeemed_by uuid references public.profiles (id) on delete set null,
  redeemed_at timestamptz
);

-- ---------------------------------------------------------------------------
-- Security-definer helpers (used by RLS and RPCs). search_path is pinned.
-- ---------------------------------------------------------------------------

create or replace function public.is_room_member(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_members rm
    where rm.room_id = p_room and rm.user_id = (select auth.uid())
  );
$$;

create or replace function public.shares_room_with(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.room_members mine
    join public.room_members theirs on theirs.room_id = mine.room_id
    where mine.user_id = (select auth.uid()) and theirs.user_id = p_user
  );
$$;

create or replace function public.room_has_unlocked(p_room uuid, p_item text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_unlocks ru
    where ru.room_id = p_room and ru.item_key = p_item
  );
$$;

create or replace function public.normalize_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

create or replace function public.hash_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(extensions.digest(public.normalize_invite_code(p_code), 'sha256'), 'hex');
$$;

-- ---------------------------------------------------------------------------
-- Starter catalog
-- ---------------------------------------------------------------------------

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter) values
  ('rug_round',    'Round rug',        'decor',     'floor', 100, 14, null,        1, true),
  ('bookshelf',    'Bookshelf',        'furniture', 'floor',  30, 56, 'scrapbook', 1, true),
  ('plant_fern',   'Fern',             'decor',     'floor',  16, 26, null,        1, true),
  ('window_day',   'Window',           'wall',      'wall',   44, 38, 'window',    1, true),
  ('sofa',         'Sofa',             'furniture', 'floor',  60, 28, 'sit',       1, true),
  ('photo_wall',   'Photo wall',       'wall',      'wall',   34, 30, 'photos',    1, true),
  ('floor_lamp',   'Floor lamp',       'decor',     'floor',   8, 42, null,        1, true),
  ('arcade',       'Arcade machine',   'furniture', 'floor',  24, 48, 'arcade',    1, true),
  ('trophy_shelf', 'Trophy shelf',     'wall',      'wall',   36, 14, 'trophies',  1, true),
  ('desk_setup',   'Computer desk',    'furniture', 'floor',  56, 46, 'games',     1, true),
  ('calendar',     'Wall calendar',    'wall',      'wall',   18, 22, 'calendar',  1, true);

-- Creates the starter room contents for a freshly created room.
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
    (p_room, 'bookshelf',     28, 150,  0),
    (p_room, 'plant_fern',    62, 160,  0),
    (p_room, 'window_day',    96,  84,  0),
    (p_room, 'sofa',         118, 160,  0),
    (p_room, 'photo_wall',   172,  80,  0),
    (p_room, 'floor_lamp',   190, 156,  0),
    (p_room, 'arcade',       214, 152,  0),
    (p_room, 'trophy_shelf', 238,  66,  0),
    (p_room, 'desk_setup',   272, 152,  0),
    (p_room, 'calendar',     298,  66,  0);
end;
$$;

-- ---------------------------------------------------------------------------
-- Invite-only signup, enforced in the database
-- ---------------------------------------------------------------------------

-- True while nobody has set April up yet; lets the first person register as owner.
create or replace function public.needs_owner_setup()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profiles);
$$;

-- Pre-flight check used by the sign-up form for a friendly error message.
-- The authoritative check is handle_new_user(), which cannot be bypassed.
create or replace function public.check_invitation(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.invitations i
    where i.code_hash = public.hash_invite_code(p_code)
      and i.redeemed_at is null
      and i.expires_at > now()
  );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name       text;
  v_code       text;
  v_room       uuid;
  v_invitation public.invitations%rowtype;
  v_is_owner   boolean;
  v_avatar     jsonb;
begin
  v_name := coalesce(
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 40), ''),
    split_part(coalesce(new.email, 'player'), '@', 1)
  );
  v_code := coalesce(new.raw_user_meta_data ->> 'invite_code', '');

  -- Serialise signups so two simultaneous "first users" cannot both become owner.
  perform pg_advisory_xact_lock(hashtext('april.signup'));

  v_is_owner := not exists (select 1 from public.profiles);

  if v_is_owner then
    v_avatar := '{"skin":"#F2C9A0","hairStyle":"short","hair":"#3A2A22","shirt":"#7FB7D9"}'::jsonb;

    insert into public.profiles (id, display_name, is_owner, avatar_config)
    values (new.id, v_name, true, v_avatar);

    insert into public.shared_rooms default values returning id into v_room;
    insert into public.room_progression (room_id) values (v_room);
    insert into public.room_members (room_id, user_id) values (v_room, new.id);
    perform public.seed_starter_room(v_room);
  else
    select * into v_invitation
    from public.invitations i
    where i.code_hash = public.hash_invite_code(v_code)
      and i.redeemed_at is null
      and i.expires_at > now()
    for update;

    if not found then
      raise exception 'invalid_invitation' using errcode = 'P0001';
    end if;

    select rm.room_id into v_room
    from public.room_members rm
    where rm.user_id = v_invitation.created_by;

    if (select count(*) from public.room_members where room_id = v_room) >= 2 then
      raise exception 'room_full' using errcode = 'P0001';
    end if;

    v_avatar := '{"skin":"#E8B98F","hairStyle":"long","hair":"#5B3A2E","shirt":"#F2A7B8"}'::jsonb;

    insert into public.profiles (id, display_name, is_owner, avatar_config)
    values (new.id, v_name, false, v_avatar);

    insert into public.room_members (room_id, user_id) values (v_room, new.id);

    update public.invitations
       set redeemed_by = new.id, redeemed_at = now()
     where id = v_invitation.id;
  end if;

  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Owner-only: mint a single-use invitation. The plaintext code is returned once and never stored.
create or replace function public.create_invitation()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_room uuid;
  v_raw  text;
  v_code text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles p where p.id = v_uid and p.is_owner) then
    raise exception 'owner_only' using errcode = '42501';
  end if;

  select rm.room_id into v_room from public.room_members rm where rm.user_id = v_uid;

  if (select count(*) from public.room_members where room_id = v_room) >= 2 then
    raise exception 'room_full' using errcode = 'P0001';
  end if;

  -- Retire any earlier unredeemed invitations so only the newest code works.
  update public.invitations
     set expires_at = now()
   where created_by = v_uid and redeemed_at is null and expires_at > now();

  v_raw  := upper(encode(extensions.gen_random_bytes(5), 'hex'));
  v_code := substr(v_raw, 1, 5) || '-' || substr(v_raw, 6, 5);

  insert into public.invitations (code_hash, created_by, expires_at)
  values (public.hash_invite_code(v_code), v_uid, now() + interval '7 days');

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------

revoke all on function public.seed_starter_room(uuid)   from public, anon, authenticated;
revoke all on function public.handle_new_user()          from public, anon, authenticated;
revoke all on function public.create_invitation()        from public, anon, authenticated;
revoke all on function public.needs_owner_setup()        from public, anon, authenticated;
revoke all on function public.check_invitation(text)     from public, anon, authenticated;

grant execute on function public.create_invitation()    to authenticated;
grant execute on function public.needs_owner_setup()    to anon, authenticated;
grant execute on function public.check_invitation(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles          enable row level security;
alter table public.user_settings     enable row level security;
alter table public.shared_rooms      enable row level security;
alter table public.room_members      enable row level security;
alter table public.room_progression  enable row level security;
alter table public.furniture_catalog enable row level security;
alter table public.room_unlocks      enable row level security;
alter table public.room_furniture    enable row level security;
alter table public.invitations       enable row level security;

-- profiles: you and the person you share a room with; you edit only your own display name/avatar.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.shares_room_with(id));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

revoke update on public.profiles from authenticated;
grant update (display_name, avatar_config) on public.profiles to authenticated;

-- user_settings: strictly private.
create policy user_settings_select_own on public.user_settings
  for select to authenticated using (user_id = (select auth.uid()));

create policy user_settings_update_own on public.user_settings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- shared_rooms: members read; members may rename and restyle (columns limited below).
create policy shared_rooms_select on public.shared_rooms
  for select to authenticated using (public.is_room_member(id));

create policy shared_rooms_update on public.shared_rooms
  for update to authenticated
  using (public.is_room_member(id))
  with check (public.is_room_member(id));

revoke update on public.shared_rooms from authenticated;
grant update (name, wall_key, floor_key) on public.shared_rooms to authenticated;

-- room_members: read-only for members. Joining happens only through invitation redemption.
create policy room_members_select on public.room_members
  for select to authenticated using (public.is_room_member(room_id));

-- room_progression: read-only for members. XP is only ever changed by trusted server code.
create policy room_progression_select on public.room_progression
  for select to authenticated using (public.is_room_member(room_id));

-- furniture_catalog: readable by any signed-in user; never writable from the client.
create policy furniture_catalog_select on public.furniture_catalog
  for select to authenticated using (true);

-- room_unlocks: read-only for members.
create policy room_unlocks_select on public.room_unlocks
  for select to authenticated using (public.is_room_member(room_id));

-- room_furniture: members arrange the room, but only with items the room has unlocked.
create policy room_furniture_select on public.room_furniture
  for select to authenticated using (public.is_room_member(room_id));

create policy room_furniture_insert on public.room_furniture
  for insert to authenticated
  with check (
    public.is_room_member(room_id)
    and public.room_has_unlocked(room_id, item_key)
    and placed_by = (select auth.uid())
  );

create policy room_furniture_update on public.room_furniture
  for update to authenticated
  using (public.is_room_member(room_id))
  with check (public.is_room_member(room_id) and public.room_has_unlocked(room_id, item_key));

create policy room_furniture_delete on public.room_furniture
  for delete to authenticated using (public.is_room_member(room_id));

-- invitations: the owner can see their own invitations' status, never the hash.
create policy invitations_select_own on public.invitations
  for select to authenticated using (created_by = (select auth.uid()));

revoke select on public.invitations from authenticated;
grant select (id, created_by, created_at, expires_at, redeemed_at) on public.invitations to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: furniture changes are durable data, so they use database changes.
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.room_furniture;
  end if;
end;
$$;
