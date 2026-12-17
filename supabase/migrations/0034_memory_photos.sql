-- April 0034 — Memories, phase B: photos.
--
-- Real pictures of the two of you, kept in a PRIVATE Storage bucket (`memory-photos`). Nothing is public:
-- the app asks for short-lived signed links, and Storage's own row-level security only lets room members
-- touch files under `<room id>/<memory id>/`, and only when that memory really is theirs.
--
-- Each photo is two files made by the browser (a resized picture and a small thumbnail, both re-encoded,
-- which also strips location and camera data). Up to 4 per memory, 8 MB per picked file (checked in the
-- browser; the bucket itself accepts up to 8 MB). A photo is only added to a memory by `memory_add_photo`,
-- which checks the files really exist and the memory has room for one more.
--
-- Deleting: removing a photo returns its file paths; the app then deletes the files. The 30-day purge
-- returns the paths of what it removed in the same way. (SQL can delete the Storage rows but not the stored
-- bytes, so the app does that part through the Storage API. A failure leaves a private, unreferenced file.)

create table public.memory_photos (
  id         uuid primary key default gen_random_uuid(),
  memory_id  uuid not null references public.memories (id) on delete cascade,
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  path       text not null,
  thumb_path text not null,
  width      integer not null check (width between 1 and 8000),
  height     integer not null check (height between 1 and 8000),
  position   integer not null default 0,
  added_by   uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (path)
);
create index memory_photos_memory_idx on public.memory_photos (memory_id, position);

alter table public.memory_photos enable row level security;
revoke all on public.memory_photos from public, anon, authenticated;
grant select on public.memory_photos to authenticated;
create policy memory_photos_read on public.memory_photos for select to authenticated
  using (public.is_room_member(room_id));

-- A file path is `<room id>/<memory id>/<name>`, the memory must belong to that room, and the caller to the room.
create or replace function public.memory_photo_path_ok(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,80}$'
     and exists (
       select 1 from public.memories m
        where m.id = split_part(p_name, '/', 2)::uuid
          and m.room_id = split_part(p_name, '/', 1)::uuid
          and public.is_room_member(m.room_id));
$$;
revoke all on function public.memory_photo_path_ok(text) from public, anon;
grant execute on function public.memory_photo_path_ok(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('memory-photos', 'memory-photos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy memory_photos_files_read on storage.objects for select to authenticated
  using (bucket_id = 'memory-photos' and public.memory_photo_path_ok(name));
create policy memory_photos_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'memory-photos' and public.memory_photo_path_ok(name));
create policy memory_photos_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'memory-photos' and public.memory_photo_path_ok(name));

-- Attach two uploaded files to a memory as one photo.
create or replace function public.memory_add_photo(p_memory uuid, p_path text, p_thumb text, p_width integer, p_height integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_room uuid;
  v_n    integer;
  v_id   uuid;
begin
  select room_id into v_room from public.memories where id = p_memory and deleted_at is null;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_memory' using errcode = '42501'; end if;
  if p_path is null or p_thumb is null or p_path = p_thumb
     or left(p_path, 74) <> v_room::text || '/' || p_memory::text || '/'
     or left(p_thumb, 74) <> v_room::text || '/' || p_memory::text || '/' then
    raise exception 'bad_path' using errcode = '22023';
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'memory-photos' and o.name in (p_path, p_thumb)) <> 2 then
    raise exception 'file_missing' using errcode = '22023';
  end if;
  select count(*) into v_n from public.memory_photos where memory_id = p_memory;
  if v_n >= 4 then raise exception 'photo_limit' using errcode = '22023'; end if;
  insert into public.memory_photos (memory_id, room_id, path, thumb_path, width, height, position, added_by)
  values (p_memory, v_room, p_path, p_thumb, p_width, p_height, v_n, v_uid)
  returning id into v_id;
  return v_id;
end;
$$;

-- Take a photo off a memory. Returns its two file paths so the app can delete the files.
create or replace function public.memory_remove_photo(p_photo uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_p public.memory_photos;
begin
  select * into v_p from public.memory_photos where id = p_photo;
  if v_p.id is null or not public.is_room_member(v_p.room_id) then raise exception 'no_such_photo' using errcode = '42501'; end if;
  delete from public.memory_photos where id = p_photo;
  update public.memory_photos set position = sub.rn - 1
    from (select id, row_number() over (order by position, created_at) rn from public.memory_photos where memory_id = v_p.memory_id) sub
   where public.memory_photos.id = sub.id;
  return jsonb_build_array(v_p.path, v_p.thumb_path);
end;
$$;

-- The 30-day clock, now also telling the app which files to delete. Returns {"removed": n, "paths": [...]}.
drop function public.memories_purge();
create or replace function public.memories_purge()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room  uuid;
  v_n     integer;
  v_paths jsonb;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into v_paths from (
    select p.path x from public.memory_photos p join public.memories m on m.id = p.memory_id
     where m.room_id = v_room and m.deleted_at < now() - interval '30 days'
    union all
    select p.thumb_path from public.memory_photos p join public.memories m on m.id = p.memory_id
     where m.room_id = v_room and m.deleted_at < now() - interval '30 days') s;
  delete from public.memories where room_id = v_room and deleted_at is not null and deleted_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  delete from public.memory_suggestions where room_id = v_room and created_at < now() - interval '14 days';
  return jsonb_build_object('removed', v_n, 'paths', v_paths);
end;
$$;

revoke all on function public.memory_add_photo(uuid, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.memory_remove_photo(uuid) from public, anon, authenticated;
revoke all on function public.memories_purge() from public, anon, authenticated;
grant execute on function public.memory_add_photo(uuid, text, text, integer, integer) to authenticated;
grant execute on function public.memory_remove_photo(uuid) to authenticated;
grant execute on function public.memories_purge() to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.memory_photos;
  end if;
end $$;
