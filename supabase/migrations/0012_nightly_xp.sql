-- April 0012 — Nightly XP for games.
--
-- Games no longer feed a per-room daily pot. Each player has their own allowance for the night
-- (100 XP), and a "night" runs 04:00 to 04:00 in the room's own time zone, so a late game after
-- midnight still belongs to the evening it started in. Home sources (chat, fern, Lucky) keep using
-- grant_home_xp and its own daily caps.
--
-- UNO: playing = +8, winning = +20 on top (winner 28, loser 8).

alter table public.shared_rooms add column tz text not null default 'Asia/Hebron';

create table public.game_night_xp (
  room_id uuid not null references public.shared_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  night   date not null,
  amount  integer not null default 0 check (amount >= 0),
  primary key (room_id, user_id, night)
);
alter table public.game_night_xp enable row level security;
revoke all on public.game_night_xp from public, anon, authenticated;

-- The night a moment belongs to, in the room's time zone.
create or replace function public.room_night(p_room uuid)
returns date
language sql
stable
security definer
set search_path = ''
as $$
  select ((now() at time zone coalesce((select tz from public.shared_rooms where id = p_room), 'UTC')) - interval '4 hours')::date;
$$;
revoke all on function public.room_night(uuid) from public, anon, authenticated;

-- Adds XP to the room for this player, never past their allowance for the night.
-- Returns {"got": added, "night": total tonight, "cap": 100}.
create or replace function public.grant_game_xp(p_room uuid, p_user uuid, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_cap constant integer := 100;
  v_night date := public.room_night(p_room);
  v_used  integer;
  v_add   integer;
begin
  insert into public.game_night_xp (room_id, user_id, night) values (p_room, p_user, v_night) on conflict do nothing;
  select amount into v_used from public.game_night_xp
   where room_id = p_room and user_id = p_user and night = v_night for update;
  v_add := greatest(0, least(p_amount, c_cap - v_used));
  if v_add > 0 then
    update public.game_night_xp set amount = amount + v_add
     where room_id = p_room and user_id = p_user and night = v_night;
    update public.room_progression set xp = xp + v_add where room_id = p_room;
  end if;
  return jsonb_build_object('got', v_add, 'night', v_used + v_add, 'cap', c_cap);
end;
$$;
revoke all on function public.grant_game_xp(uuid, uuid, integer) from public, anon, authenticated;

-- Tonight's totals for both of us, for the Recent panel. Members of the room only.
create or replace function public.game_night_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_out  jsonb;
begin
  select room_id into v_room from public.room_members where user_id = auth.uid() limit 1;
  if v_room is null then return '{}'::jsonb; end if;
  select coalesce(jsonb_object_agg(m.user_id::text, coalesce(x.amount, 0)), '{}'::jsonb) into v_out
    from public.room_members m
    left join public.game_night_xp x
      on x.room_id = m.room_id and x.user_id = m.user_id and x.night = public.room_night(m.room_id)
   where m.room_id = v_room;
  return jsonb_build_object('cap', 100, 'totals', v_out);
end;
$$;
revoke all on function public.game_night_status() from public, anon;
grant execute on function public.game_night_status() to authenticated;

-- UNO finish: winner +28, loser +8 (each within their own nightly allowance).
create or replace function public.uno_finish(p_match uuid, p_winner uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m   public.game_matches;
  v_l uuid;
  v_x jsonb := '{}'::jsonb;
begin
  select * into m from public.game_matches where id = p_match for update;
  if p_winner is not null then
    v_l := case when p_winner = m.player_a then m.player_b else m.player_a end;
    v_x := jsonb_build_object(
      p_winner::text, public.grant_game_xp(m.room_id, p_winner, 28),
      v_l::text,      public.grant_game_xp(m.room_id, v_l, 8));
  end if;
  update public.game_matches
     set status = 'finished', winner = p_winner, turn = null,
         state = p_state || jsonb_build_object('xp', v_x), seq = seq + 1,
         updated_at = now(), finished_at = now()
   where id = p_match;
end;
$$;
revoke all on function public.uno_finish(uuid, uuid, jsonb) from public, anon, authenticated;
