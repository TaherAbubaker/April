-- April 0039 — Memories, phase G: the Studio.
--
-- Things made together or for each other: pixel drawings (32x32), stickers (16x16), postcards and scrapbook pages.
-- Pictures are stored as a string of palette letters ('0'-'f', '.' = see-through) so the server can check them.
--   * Mine: private to the maker until it is gifted AND the other person has opened the envelope (surprises work).
--   * Ours: a drawing made together, passed back and forth. Whoever's turn it is can add to it; saving passes it on.
--   * Gifts: an envelope with a short note. The other person sees the envelope first and the contents only once opened.
-- Postcards and pages store a frozen copy of the pictures they use, so a gift never depends on private originals.
-- Clients only read (through RLS); every change goes through the functions below.

create table public.creations (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  kind        text not null check (kind in ('pixel', 'sticker', 'postcard', 'page')),
  title       text not null check (char_length(title) between 1 and 60),
  created_by  uuid references public.profiles (id) on delete set null,
  owner       uuid references public.profiles (id) on delete set null,   -- null = ours (a shared drawing)
  turn        uuid references public.profiles (id) on delete set null,   -- whose go it is on a shared drawing
  data        jsonb not null,
  status      text not null default 'draft' check (status in ('draft', 'finished')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index creations_room_idx on public.creations (room_id, updated_at desc);

create table public.creation_gifts (
  id          uuid primary key default gen_random_uuid(),
  creation_id uuid not null unique references public.creations (id) on delete cascade,
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  from_user   uuid not null references public.profiles (id) on delete cascade,
  to_user     uuid not null references public.profiles (id) on delete cascade,
  note        text not null default '' check (char_length(note) <= 140),
  sent_at     timestamptz not null default now(),
  opened_at   timestamptz
);
create index creation_gifts_to_idx on public.creation_gifts (to_user, sent_at desc);

alter table public.creations enable row level security;
alter table public.creation_gifts enable row level security;
revoke all on public.creations, public.creation_gifts from public, anon, authenticated;
grant select on public.creations, public.creation_gifts to authenticated;

create policy creations_read on public.creations for select to authenticated using (
  public.is_room_member(room_id)
  and (owner is null
       or owner = auth.uid()
       or exists (select 1 from public.creation_gifts g where g.creation_id = creations.id and g.to_user = auth.uid() and g.opened_at is not null))
);
create policy gifts_read on public.creation_gifts for select to authenticated using (
  public.is_room_member(room_id) and (from_user = auth.uid() or to_user = auth.uid())
);

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.creations, public.creation_gifts;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.studio_partner(p_room uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$ select m.user_id from public.room_members m where m.room_id = p_room and m.user_id <> auth.uid() limit 1 $$;

/** Can the caller see this creation (the same rule as the read policy)? */
create or replace function public.studio_can_see(p_creation uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.creations c
     where c.id = p_creation and public.is_room_member(c.room_id)
       and (c.owner is null or c.owner = auth.uid()
            or exists (select 1 from public.creation_gifts g where g.creation_id = c.id and g.to_user = auth.uid() and g.opened_at is not null))
  )
$$;

/** Checks a picture and returns it in its stored shape. */
create or replace function public.studio_art(p_art jsonb, p_w int, p_h int)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare v_px text := p_art ->> 'px';
begin
  if p_art is null or (p_art ->> 'w')::int is distinct from p_w or (p_art ->> 'h')::int is distinct from p_h
     or v_px is null or char_length(v_px) <> p_w * p_h or v_px !~ '^[0-9a-f.]+$' then
    raise exception 'bad_art' using errcode = '22023';
  end if;
  return jsonb_build_object('w', p_w, 'h', p_h, 'px', v_px);
end;
$$;

/** Looks up a finished picture (pixel, sticker) the caller may use and returns its art. */
create or replace function public.studio_art_of(p_creation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare c public.creations;
begin
  select * into c from public.creations where id = p_creation;
  if not found or not public.studio_can_see(p_creation) or c.kind not in ('pixel', 'sticker') then
    raise exception 'no_such_picture' using errcode = '22023';
  end if;
  return c.data;
end;
$$;

-- ---------------------------------------------------------------------------
-- Making things
-- ---------------------------------------------------------------------------
create or replace function public.creation_save(p_id uuid, p_kind text, p_title text, p_data jsonb, p_shared boolean, p_finish boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room    uuid := public.capsule_room();
  v_uid     uuid := auth.uid();
  v_title   text := btrim(coalesce(p_title, ''));
  v_data    jsonb;
  v_partner uuid;
  c         public.creations;
  v_msg     text;
  v_items   jsonb := '[]'::jsonb;
  v_notes   jsonb := '[]'::jsonb;
  it        jsonb;
  v_n       int;
begin
  if char_length(v_title) not between 1 and 60 then raise exception 'bad_title' using errcode = '22023'; end if;
  v_partner := public.studio_partner(v_room);

  if p_id is not null then
    select * into c from public.creations where id = p_id and room_id = v_room for update;
    if not found then raise exception 'no_such_creation' using errcode = '22023'; end if;
    if c.status = 'finished' then raise exception 'already_finished' using errcode = 'P0001'; end if;
    if c.owner is null then
      if c.turn is distinct from v_uid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    elsif c.owner <> v_uid then
      raise exception 'not_yours' using errcode = '42501';
    end if;
    p_kind := c.kind;
  else
    if (select count(*) from public.creations where room_id = v_room) >= 200 then raise exception 'too_many' using errcode = 'P0001'; end if;
    if p_kind not in ('pixel', 'sticker', 'postcard', 'page') then raise exception 'bad_kind' using errcode = '22023'; end if;
    if coalesce(p_shared, false) and p_kind <> 'pixel' then raise exception 'cannot_share' using errcode = '22023'; end if;
    if coalesce(p_shared, false) and v_partner is null then raise exception 'no_partner' using errcode = '22023'; end if;
  end if;

  -- Build the stored data
  if p_kind = 'pixel' then
    v_data := public.studio_art(p_data, 32, 32);
  elsif p_kind = 'sticker' then
    v_data := public.studio_art(p_data, 16, 16);
  elsif p_kind = 'postcard' then
    v_msg := btrim(coalesce(p_data ->> 'message', ''));
    if char_length(v_msg) not between 1 and 280 then raise exception 'bad_message' using errcode = '22023'; end if;
    if coalesce(p_data ->> 'stamp', '') not in ('heart', 'star', 'sun', 'moon', 'paw', 'flower') then raise exception 'bad_stamp' using errcode = '22023'; end if;
    v_data := jsonb_build_object('art', public.studio_art_of((p_data ->> 'art_id')::uuid), 'art_id', p_data ->> 'art_id', 'message', v_msg, 'stamp', p_data ->> 'stamp');
  else -- page
    if coalesce(p_data ->> 'bg', '') !~ '^[0-9a-f]$' then raise exception 'bad_page' using errcode = '22023'; end if;
    if jsonb_array_length(coalesce(p_data -> 'items', '[]')) > 12 or jsonb_array_length(coalesce(p_data -> 'notes', '[]')) > 6 then
      raise exception 'bad_page' using errcode = '22023';
    end if;
    for it in select * from jsonb_array_elements(coalesce(p_data -> 'items', '[]')) loop
      if (it ->> 'x')::numeric not between 0 and 100 or (it ->> 'y')::numeric not between 0 and 100 or (it ->> 's')::int not between 1 and 4 then
        raise exception 'bad_page' using errcode = '22023';
      end if;
      v_items := v_items || jsonb_build_object('id', it ->> 'id', 'art', public.studio_art_of((it ->> 'id')::uuid),
                                              'x', (it ->> 'x')::numeric, 'y', (it ->> 'y')::numeric, 's', (it ->> 's')::int);
    end loop;
    for it in select * from jsonb_array_elements(coalesce(p_data -> 'notes', '[]')) loop
      if char_length(coalesce(it ->> 't', '')) not between 1 and 60 or (it ->> 'x')::numeric not between 0 and 100 or (it ->> 'y')::numeric not between 0 and 100 then
        raise exception 'bad_page' using errcode = '22023';
      end if;
      v_notes := v_notes || jsonb_build_object('t', it ->> 't', 'x', (it ->> 'x')::numeric, 'y', (it ->> 'y')::numeric);
    end loop;
    v_data := jsonb_build_object('bg', p_data ->> 'bg', 'items', v_items, 'notes', v_notes);
  end if;

  if p_id is null then
    insert into public.creations (room_id, kind, title, created_by, owner, turn, data, status, finished_at)
    values (v_room, p_kind, v_title, v_uid,
            case when coalesce(p_shared, false) then null else v_uid end,
            case when coalesce(p_shared, false) and not coalesce(p_finish, false) then v_partner end,
            v_data, case when coalesce(p_finish, false) then 'finished' else 'draft' end,
            case when coalesce(p_finish, false) then now() end)
    returning id into p_id;
  else
    update public.creations set
      title = v_title, data = v_data, updated_at = now(),
      status = case when coalesce(p_finish, false) then 'finished' else 'draft' end,
      finished_at = case when coalesce(p_finish, false) then now() end,
      turn = case when owner is null and not coalesce(p_finish, false) then
               (select m.user_id from public.room_members m where m.room_id = v_room and m.user_id <> v_uid limit 1) end
    where id = p_id;
  end if;
  return p_id;
end;
$$;

create or replace function public.creation_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid := public.capsule_room(); c public.creations;
begin
  select * into c from public.creations where id = p_id and room_id = v_room;
  if not found then return; end if;
  if c.owner is not null and c.owner <> auth.uid() then raise exception 'not_yours' using errcode = '42501'; end if;
  delete from public.creations where id = p_id;
end;
$$;

create or replace function public.creation_gift(p_id uuid, p_note text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid := public.capsule_room(); c public.creations; v_to uuid; v_id uuid; v_note text := btrim(coalesce(p_note, ''));
begin
  if char_length(v_note) > 140 then raise exception 'bad_note' using errcode = '22023'; end if;
  select * into c from public.creations where id = p_id and room_id = v_room;
  if not found or c.owner is distinct from auth.uid() then raise exception 'not_yours' using errcode = '42501'; end if;
  if c.status <> 'finished' then raise exception 'not_finished' using errcode = 'P0001'; end if;
  v_to := public.studio_partner(v_room);
  if v_to is null then raise exception 'no_partner' using errcode = '22023'; end if;
  insert into public.creation_gifts (creation_id, room_id, from_user, to_user, note) values (c.id, v_room, auth.uid(), v_to, v_note)
    on conflict (creation_id) do nothing returning id into v_id;
  if v_id is null then raise exception 'already_gifted' using errcode = 'P0001'; end if;
  return v_id;
end;
$$;

create or replace function public.creation_gift_open(p_gift uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.creation_gifts set opened_at = coalesce(opened_at, now())
   where id = p_gift and to_user = auth.uid() and public.is_room_member(room_id);
  if not found then raise exception 'no_such_gift' using errcode = '22023'; end if;
end;
$$;

-- Keep: a copy goes into the shared Scrapbook (so it shows up in the Museum and the Timeline like any memory).
create or replace function public.creation_keep(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid := public.capsule_room(); c public.creations; v_snap jsonb; v_mem uuid;
begin
  select * into c from public.creations where id = p_id and room_id = v_room;
  if not found or not public.studio_can_see(p_id) then raise exception 'no_such_creation' using errcode = '22023'; end if;
  if c.status <> 'finished' then raise exception 'not_finished' using errcode = 'P0001'; end if;
  select id into v_mem from public.memories where room_id = v_room and deleted_at is null and snapshot ->> 'creation' = c.id::text limit 1;
  if v_mem is not null then return v_mem; end if;
  v_snap := case c.kind
    when 'page' then jsonb_build_object('creation', c.id, 'ckind', c.kind, 'page', c.data)
    when 'postcard' then jsonb_build_object('creation', c.id, 'ckind', c.kind, 'art', c.data -> 'art', 'message', c.data ->> 'message')
    else jsonb_build_object('creation', c.id, 'ckind', c.kind, 'art', c.data) end;
  insert into public.memories (room_id, kind, title, occurred_at, snapshot, stamp, kept_by)
    values (v_room, 'note', c.title, now(), v_snap, 'hello', auth.uid()) returning id into v_mem;
  return v_mem;
end;
$$;

revoke all on function public.studio_partner(uuid), public.studio_can_see(uuid), public.studio_art(jsonb, int, int), public.studio_art_of(uuid),
  public.creation_save(uuid, text, text, jsonb, boolean, boolean), public.creation_delete(uuid), public.creation_gift(uuid, text),
  public.creation_gift_open(uuid), public.creation_keep(uuid) from public, anon, authenticated;
grant execute on function public.creation_save(uuid, text, text, jsonb, boolean, boolean), public.creation_delete(uuid), public.creation_gift(uuid, text),
  public.creation_gift_open(uuid), public.creation_keep(uuid) to authenticated;
