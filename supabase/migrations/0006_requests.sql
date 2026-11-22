-- April — the interaction engine: one small, shared "request" primitive.
--
-- One person asks, the other answers. Today that is a nudge ("thinking of you"); game invites use
-- the same table. Rows are written only through the request_* functions, which enforce who may
-- answer what, expiry and rate limits. Both people can read their room's requests.

create table public.requests (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.shared_rooms (id) on delete cascade,
  from_user    uuid not null references public.profiles (id) on delete cascade,
  kind         text not null check (kind in ('nudge', 'game_invite')),
  payload      jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object' and char_length(payload::text) <= 500),
  status       text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled')),
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  responded_at timestamptz
);
create index requests_room_idx on public.requests (room_id, created_at desc);

alter table public.requests enable row level security;
create policy requests_select_members on public.requests
  for select to authenticated using (public.is_room_member(room_id));

revoke all on public.requests from public, anon, authenticated;
grant select on public.requests to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.requests;
  end if;
end $$;

create or replace function public.request_send(p_kind text, p_payload jsonb default '{}'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_room    uuid;
  v_payload jsonb := coalesce(p_payload, '{}'::jsonb);
  v_ttl     interval;
  v_id      uuid;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_kind not in ('nudge', 'game_invite') then raise exception 'bad_request_kind' using errcode = '22023'; end if;
  if jsonb_typeof(v_payload) <> 'object' or char_length(v_payload::text) > 500 then
    raise exception 'bad_payload' using errcode = '22023';
  end if;

  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  if (select count(*) from public.room_members where room_id = v_room) < 2 then
    raise exception 'no_partner' using errcode = 'P0001';
  end if;

  if p_kind = 'game_invite' then
    if coalesce(v_payload ->> 'game', '') !~ '^[a-z0-9_-]{1,32}$' then
      raise exception 'bad_payload' using errcode = '22023';
    end if;
    -- a new invite replaces my previous open one
    update public.requests set status = 'cancelled', responded_at = now()
     where from_user = v_uid and kind = 'game_invite' and status = 'pending';
    v_ttl := interval '10 minutes';
  else
    if exists (select 1 from public.requests where from_user = v_uid and kind = 'nudge' and created_at > now() - interval '20 seconds') then
      raise exception 'slow_down' using errcode = 'P0001';
    end if;
    v_ttl := interval '2 minutes';
  end if;

  insert into public.requests (room_id, from_user, kind, payload, expires_at)
  values (v_room, v_uid, p_kind, v_payload, now() + v_ttl)
  returning id into v_id;
  return v_id;
end;
$$;

-- The OTHER person answers. For a nudge, "accept" simply means "got it".
create or replace function public.request_respond(p_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   integer;
begin
  update public.requests r
     set status = case when p_accept then 'accepted' else 'declined' end, responded_at = now()
   where r.id = p_id and r.status = 'pending' and r.expires_at > now()
     and r.from_user <> v_uid and public.is_room_member(r.room_id);
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'request_closed' using errcode = 'P0001'; end if;
end;
$$;

create or replace function public.request_cancel(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n integer;
begin
  update public.requests set status = 'cancelled', responded_at = now()
   where id = p_id and status = 'pending' and from_user = (select auth.uid());
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'request_closed' using errcode = 'P0001'; end if;
end;
$$;

revoke all on function public.request_send(text, jsonb)  from public, anon, authenticated;
revoke all on function public.request_respond(uuid, boolean) from public, anon, authenticated;
revoke all on function public.request_cancel(uuid)       from public, anon, authenticated;
grant execute on function public.request_send(text, jsonb)  to authenticated;
grant execute on function public.request_respond(uuid, boolean) to authenticated;
grant execute on function public.request_cancel(uuid)       to authenticated;
