-- April — explicit table privileges.
--
-- Row Level Security decides WHICH rows a signed-in user may touch, but Postgres also requires the
-- role to hold the table privilege first. 0001 relied on Supabase's implicit default grants, which
-- newer projects no longer apply, producing "permission denied for table profiles" for every
-- signed-in request. Grants are now explicit, minimal, and mirror the RLS policies in 0001.

revoke all on all tables in schema public from anon;

grant select on public.profiles          to authenticated;
grant select on public.user_settings     to authenticated;
grant select on public.shared_rooms      to authenticated;
grant select on public.room_members      to authenticated;
grant select on public.room_progression  to authenticated;
grant select on public.furniture_catalog to authenticated;
grant select on public.room_unlocks      to authenticated;
grant select, insert, update, delete on public.room_furniture to authenticated;

-- Column-scoped writes (re-stated so this file is the single source of truth for table access).
revoke update on public.profiles      from authenticated;
revoke update on public.shared_rooms  from authenticated;
revoke update on public.user_settings from authenticated;
grant update (display_name, avatar_config) on public.profiles to authenticated;
grant update (name, wall_key, floor_key)   on public.shared_rooms to authenticated;
grant update (reduce_motion, screen_effects_enabled, game_sounds_enabled, sound_volume)
  on public.user_settings to authenticated;

-- Invitations: status columns only, never the code hash (0001 granted these; repeated for clarity).
revoke select on public.invitations from authenticated;
grant select (id, created_by, created_at, expires_at, redeemed_at) on public.invitations to authenticated;

-- Future tables must opt in explicitly too.
alter default privileges in schema public revoke all on tables from anon;
