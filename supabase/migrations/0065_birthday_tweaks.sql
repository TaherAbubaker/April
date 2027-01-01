-- April 0065 — Birthday Room feedback: taller jukebox, DUA<3 banner names.
update public.furniture_catalog set height = 46 where key = 'bd_jukebox';
update public.furniture_catalog set name = 'Flag D'  where key = 'bd_flag_h';
update public.furniture_catalog set name = 'Flag U'  where key = 'bd_flag_a';
update public.furniture_catalog set name = 'Flag A'  where key = 'bd_flag_p';
update public.furniture_catalog set name = 'Flag <'  where key = 'bd_flag_p2';
update public.furniture_catalog set name = 'Flag 3'  where key = 'bd_flag_y';

-- The jukebox now plays one recording ('ours'). Anything playing from the old song list is stopped.
update public.birthday_state set song = 'ours', playing = false where song is not null and song <> 'ours';

create or replace function public.birthday_music(p_token uuid, p_song text, p_playing boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.birthday_room(p_token);
  s public.birthday_state;
begin
  if p_song is distinct from 'ours' then
    raise exception 'unknown_song' using errcode = '22023';
  end if;
  insert into public.birthday_state (room_id) values (v_room) on conflict do nothing;
  select * into s from public.birthday_state where room_id = v_room for update;
  if p_playing then
    -- already playing: leave it alone, so both of you stay in step
    if s.playing and s.song = p_song then return; end if;
    update public.birthday_state set song = p_song, started_at = now(), playing = true, updated_at = now() where room_id = v_room;
  else
    update public.birthday_state set playing = false, song = p_song, updated_at = now() where room_id = v_room;
  end if;
end;
$$;
revoke all on function public.birthday_music(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.birthday_music(uuid, text, boolean) to authenticated;
