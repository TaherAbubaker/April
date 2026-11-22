-- April — room life: a lamp you can switch, and a fern you can water. Both are shared.
--
-- State lives on shared_rooms and changes only through the room_* functions below. Nothing decays
-- and nothing is punished: the fern just looks happier the more you have watered it together.

alter table public.shared_rooms
  add column lamp_on          boolean     not null default true,
  add column fern_watered_at  timestamptz,
  add column fern_waterings   integer     not null default 0 check (fern_waterings >= 0);

alter table public.furniture_catalog drop constraint furniture_catalog_interaction_check;
alter table public.furniture_catalog add constraint furniture_catalog_interaction_check
  check (interaction in ('games', 'arcade', 'scrapbook', 'photos', 'trophies', 'calendar', 'sit', 'window', 'lamp', 'plant'));

update public.furniture_catalog set interaction = 'lamp'  where key = 'floor_lamp';
update public.furniture_catalog set interaction = 'plant' where key = 'plant_fern';

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.shared_rooms;
  end if;
end $$;

create or replace function public.room_set_lamp(p_on boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
begin
  if p_on is null then raise exception 'bad_value' using errcode = '22023'; end if;
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  update public.shared_rooms set lamp_on = p_on where id = v_room;
end;
$$;

-- One watering every 20 minutes keeps it a small ritual rather than a button to mash.
create or replace function public.room_water_fern()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_n    integer;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  update public.shared_rooms
     set fern_watered_at = now(), fern_waterings = fern_waterings + 1
   where id = v_room and (fern_watered_at is null or fern_watered_at < now() - interval '20 minutes');
  get diagnostics v_n = row_count;
  if v_n = 0 then raise exception 'already_watered' using errcode = 'P0001'; end if;
end;
$$;

revoke all on function public.room_set_lamp(boolean) from public, anon, authenticated;
revoke all on function public.room_water_fern()      from public, anon, authenticated;
grant execute on function public.room_set_lamp(boolean) to authenticated;
grant execute on function public.room_water_fern()      to authenticated;
