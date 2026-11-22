-- The room's cat is Lucky (after Dua's real cat). Renames existing cats and new rooms' cats.
update public.room_actors set name = 'Lucky' where kind = 'cat' and name = 'Miso';

create or replace function public.trg_room_gets_cat()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.room_actors (room_id, kind, name, x, y, from_x, from_y, activity)
  values (new.id, 'cat', 'Lucky', 164, 166, 164, 166, 'sit');
  return new;
end;
$$;
