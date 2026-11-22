-- April — chat.
--
-- Messages are written only through chat_send (validated, rate-limited, idempotent by client_id).
-- Read state lives on room_members.chat_read_at and is changed only through chat_mark_read.
-- Both people can see each other's chat_read_at, which is what powers "Seen".

alter table public.room_members add column chat_read_at timestamptz not null default now();

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  sender_id  uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 2000),
  -- chosen by the sender's device so a retry after a dropped connection can't duplicate the message
  client_id  uuid not null,
  created_at timestamptz not null default now(),
  unique (room_id, sender_id, client_id)
);
create index messages_room_time_idx on public.messages (room_id, created_at desc);

alter table public.messages enable row level security;

create policy messages_select_members on public.messages
  for select to authenticated using (public.is_room_member(room_id));

revoke all on public.messages from public, anon, authenticated;
grant select on public.messages to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages;
    alter publication supabase_realtime add table public.room_members; -- read receipts ("Seen")
  end if;
end $$;

create or replace function public.chat_send(p_body text, p_client_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_room uuid;
  v_body text := btrim(coalesce(p_body, ''));
  v_id   uuid;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_client_id is null then raise exception 'bad_message' using errcode = '22023'; end if;
  if v_body = '' then raise exception 'empty_message' using errcode = '22023'; end if;
  if char_length(v_body) > 2000 then raise exception 'message_too_long' using errcode = '22023'; end if;

  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;

  -- a retry of the same message is a no-op that returns the original
  select id into v_id from public.messages where room_id = v_room and sender_id = v_uid and client_id = p_client_id;
  if v_id is not null then return v_id; end if;

  -- gentle flood guard: 20 messages per 10 seconds
  if (select count(*) from public.messages where sender_id = v_uid and created_at > now() - interval '10 seconds') >= 20 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;

  insert into public.messages (room_id, sender_id, body, client_id)
  values (v_room, v_uid, v_body, p_client_id)
  returning id into v_id;

  -- sending counts as having read everything so far
  update public.room_members set chat_read_at = now() where user_id = v_uid;
  return v_id;
end;
$$;

create or replace function public.chat_mark_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.room_members set chat_read_at = now() where user_id = (select auth.uid());
$$;

create or replace function public.chat_unread()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer
    from public.messages m
    join public.room_members me on me.room_id = m.room_id and me.user_id = (select auth.uid())
   where m.sender_id <> me.user_id and m.created_at > me.chat_read_at;
$$;

revoke all on function public.chat_send(text, uuid) from public, anon, authenticated;
revoke all on function public.chat_mark_read()      from public, anon, authenticated;
revoke all on function public.chat_unread()         from public, anon, authenticated;
grant execute on function public.chat_send(text, uuid) to authenticated;
grant execute on function public.chat_mark_read()      to authenticated;
grant execute on function public.chat_unread()         to authenticated;
