-- April 0038 — Memories, phase F: time capsules.
--
-- Write something now, seal it, open it together on a date you pick. While a capsule is sealed NOBODY can read
-- what is inside, not even the person who wrote it: the tables have no client grants at all and the only way
-- to see anything is capsule_list(), which hides every body until the capsule has been opened. Opening needs the
-- unlock date to have arrived (server clock, UTC day). An opened capsule leaves a note memory in the Scrapbook.
-- No burning, no editing: sealed words stay sealed.

create table public.capsules (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 60),
  unlock_on  date not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  opened_at  timestamptz,
  opened_by  uuid references public.profiles (id) on delete set null,
  memory_id  uuid references public.memories (id) on delete set null
);
create index capsules_room_idx on public.capsules (room_id, unlock_on);

create table public.capsule_items (
  id         uuid primary key default gen_random_uuid(),
  capsule_id uuid not null references public.capsules (id) on delete cascade,
  author     uuid references public.profiles (id) on delete set null,
  body       text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index capsule_items_idx on public.capsule_items (capsule_id, created_at);

alter table public.capsules enable row level security;
alter table public.capsule_items enable row level security;
revoke all on public.capsules, public.capsule_items from public, anon, authenticated;
-- (no policies, no grants: functions only)

create or replace function public.capsule_today()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'utc')::date $$;

create or replace function public.capsule_room()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select m.room_id into v_room from public.room_members m where m.user_id = auth.uid() limit 1;
  if v_room is null then raise exception 'not_a_member' using errcode = '42501'; end if;
  return v_room;
end;
$$;

create or replace function public.capsule_create(p_title text, p_unlock_on date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid := public.capsule_room();
  v_title text := btrim(coalesce(p_title, ''));
  v_id    uuid;
begin
  if char_length(v_title) not between 1 and 60 then raise exception 'bad_title' using errcode = '22023'; end if;
  if p_unlock_on is null or p_unlock_on <= public.capsule_today() then raise exception 'date_must_be_later' using errcode = '22023'; end if;
  if p_unlock_on > public.capsule_today() + 1830 then raise exception 'date_too_far' using errcode = '22023'; end if;
  if (select count(*) from public.capsules where room_id = v_room and opened_at is null) >= 12 then
    raise exception 'too_many_sealed' using errcode = 'P0001';
  end if;
  insert into public.capsules (room_id, title, unlock_on, created_by) values (v_room, v_title, p_unlock_on, auth.uid()) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.capsule_add(p_capsule uuid, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.capsule_room();
  v_body text := btrim(coalesce(p_body, ''));
  c      public.capsules;
begin
  if char_length(v_body) not between 1 and 1000 then raise exception 'bad_body' using errcode = '22023'; end if;
  select * into c from public.capsules where id = p_capsule and room_id = v_room;
  if not found then raise exception 'no_such_capsule' using errcode = '22023'; end if;
  if c.opened_at is not null or c.unlock_on <= public.capsule_today() then raise exception 'already_sealed_shut' using errcode = 'P0001'; end if;
  if (select count(*) from public.capsule_items where capsule_id = c.id) >= 30 then raise exception 'capsule_full' using errcode = 'P0001'; end if;
  insert into public.capsule_items (capsule_id, author, body) values (c.id, auth.uid(), v_body);
end;
$$;

-- Opening: the date must have arrived. Either of you can do it; the other one finds it already open.
create or replace function public.capsule_open(p_capsule uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.capsule_room();
  c      public.capsules;
  v_n    integer;
  v_mem  uuid;
begin
  select * into c from public.capsules where id = p_capsule and room_id = v_room for update;
  if not found then raise exception 'no_such_capsule' using errcode = '22023'; end if;
  if c.opened_at is not null then return; end if;
  if c.unlock_on > public.capsule_today() then raise exception 'not_yet' using errcode = 'P0001'; end if;
  select count(*) into v_n from public.capsule_items where capsule_id = c.id;
  insert into public.memories (room_id, kind, title, occurred_at, snapshot, stamp, kept_by)
    values (v_room, 'note', c.title, now(),
            jsonb_build_object('capsule', c.id, 'sealed_on', c.created_at::date, 'notes', v_n), 'hello', auth.uid())
    returning id into v_mem;
  update public.capsules set opened_at = now(), opened_by = auth.uid(), memory_id = v_mem where id = c.id;
end;
$$;

-- What the shelf knows. Bodies appear only once a capsule has been opened.
create or replace function public.capsule_list()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid := public.capsule_room();
begin
  return coalesce((
    select jsonb_agg(x order by (x ->> 'unlock_on'), (x ->> 'created_at')) from (
      select jsonb_build_object(
        'id', c.id,
        'title', c.title,
        'unlock_on', c.unlock_on,
        'created_at', c.created_at,
        'created_by', c.created_by,
        'opened_at', c.opened_at,
        'memory_id', c.memory_id,
        'state', case when c.opened_at is not null then 'opened' when c.unlock_on <= public.capsule_today() then 'ready' else 'sealed' end,
        'days_left', greatest(0, c.unlock_on - public.capsule_today()),
        'notes', (select count(*) from public.capsule_items i where i.capsule_id = c.id),
        'mine', (select count(*) from public.capsule_items i where i.capsule_id = c.id and i.author = auth.uid()),
        'items', case when c.opened_at is null then '[]'::jsonb else coalesce((
            select jsonb_agg(jsonb_build_object('author', i.author, 'body', i.body, 'at', i.created_at) order by i.created_at)
              from public.capsule_items i where i.capsule_id = c.id), '[]'::jsonb) end
      ) as x
      from public.capsules c where c.room_id = v_room
    ) t
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.capsule_today(), public.capsule_room(), public.capsule_create(text, date), public.capsule_add(uuid, text),
  public.capsule_open(uuid), public.capsule_list() from public, anon, authenticated;
grant execute on function public.capsule_create(text, date), public.capsule_add(uuid, text), public.capsule_open(uuid), public.capsule_list() to authenticated;

-- ---------------------------------------------------------------------------
-- The capsule shelf on the Museum wall, under the trophy cabinet
-- ---------------------------------------------------------------------------
alter table public.furniture_catalog drop constraint furniture_catalog_interaction_check;
alter table public.furniture_catalog add constraint furniture_catalog_interaction_check
  check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window', 'lamp', 'plant', 'jukebox', 'door', 'uno', 'scores', 'frame', 'cabinet', 'capsules'));

insert into public.furniture_catalog (key, name, category, placement, width, height, interaction, min_room_level, starter, seats) values
  ('museum_shelf', 'Capsule shelf', 'wall', 'wall', 70, 20, 'capsules', 1, true, '[]');

insert into public.room_unlocks (room_id, item_key)
select r.id, 'museum_shelf' from public.shared_rooms r
on conflict do nothing;

insert into public.room_furniture (room_id, item_key, x, y, layer, area)
select r.id, 'museum_shelf', 244, 96, 0, 'museum' from public.shared_rooms r
 where not exists (select 1 from public.room_furniture f where f.room_id = r.id and f.area = 'museum' and f.item_key = 'museum_shelf');

do $$
declare v_def text; v_new text;
begin
  select pg_get_functiondef('public.seed_museum_room(uuid)'::regprocedure) into v_def;
  v_new := replace(v_def, E'(p_room, ''museum_cabinet'',  244,  70,  0, ''museum''),', E'(p_room, ''museum_cabinet'',  244,  70,  0, ''museum''),\n    (p_room, ''museum_shelf'',    244,  96,  0, ''museum''),');
  if v_new = v_def then raise exception 'seed_museum_room patch did not apply'; end if;
  execute v_new;
end;
$$;
