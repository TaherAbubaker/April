-- Shared calendar: birthdays, anniversaries, dates and reminders that both of you can add and change.

create table public.calendar_events (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  title       text not null check (char_length(btrim(title)) between 1 and 80),
  kind        text not null check (kind in ('birthday', 'anniversary', 'date', 'event', 'reminder')),
  on_date     date not null,
  at_time     time,
  yearly      boolean not null default false,
  note        text check (note is null or char_length(note) <= 300),
  remind_days integer not null default 3 check (remind_days between 0 and 30),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index calendar_events_room_idx on public.calendar_events (room_id, on_date);

alter table public.calendar_events enable row level security;

create policy calendar_events_select on public.calendar_events
  for select to authenticated using (public.is_room_member(room_id));

-- Read-only for clients; changes go through the functions below.
revoke all on public.calendar_events from anon, authenticated;
grant select on public.calendar_events to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.calendar_events;
  end if;
end;
$$;

-- Create (p_id null) or change an event in my room. Either of us can change any event.
create or replace function public.calendar_save(
  p_id uuid,
  p_title text,
  p_kind text,
  p_date date,
  p_time time,
  p_yearly boolean,
  p_note text,
  p_remind integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_room uuid;
  v_id uuid;
  v_yearly boolean := coalesce(p_yearly, false) or p_kind in ('birthday', 'anniversary');
begin
  select room_id into v_room from public.room_members where user_id = v_me;
  if v_room is null then
    raise exception 'not_in_room' using errcode = '42501';
  end if;
  if p_kind not in ('birthday', 'anniversary', 'date', 'event', 'reminder') then
    raise exception 'bad_kind' using errcode = '22023';
  end if;
  if p_title is null or char_length(btrim(p_title)) = 0 or char_length(btrim(p_title)) > 80 then
    raise exception 'bad_title' using errcode = '22023';
  end if;
  if p_date is null or p_date < date '1900-01-01' or p_date > date '2200-01-01' then
    raise exception 'bad_date' using errcode = '22023';
  end if;
  if (select count(*) from public.calendar_events where room_id = v_room) >= 500 and p_id is null then
    raise exception 'too_many' using errcode = '53400';
  end if;

  if p_id is null then
    insert into public.calendar_events (room_id, title, kind, on_date, at_time, yearly, note, remind_days, created_by)
    values (v_room, btrim(p_title), p_kind, p_date, p_time, v_yearly, nullif(btrim(coalesce(p_note, '')), ''),
            greatest(0, least(30, coalesce(p_remind, 3))), v_me)
    returning id into v_id;
  else
    update public.calendar_events
       set title = btrim(p_title), kind = p_kind, on_date = p_date, at_time = p_time, yearly = v_yearly,
           note = nullif(btrim(coalesce(p_note, '')), ''),
           remind_days = greatest(0, least(30, coalesce(p_remind, 3))),
           updated_at = now()
     where id = p_id and room_id = v_room
    returning id into v_id;
    if v_id is null then
      raise exception 'not_found' using errcode = 'P0002';
    end if;
  end if;
  return v_id;
end;
$$;

create or replace function public.calendar_delete(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  delete from public.calendar_events where id = p_id and room_id = v_room;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.calendar_save(uuid, text, text, date, time, boolean, text, integer) from public, anon, authenticated;
revoke all on function public.calendar_delete(uuid) from public, anon, authenticated;
grant execute on function public.calendar_save(uuid, text, text, date, time, boolean, text, integer) to authenticated;
grant execute on function public.calendar_delete(uuid) to authenticated;
