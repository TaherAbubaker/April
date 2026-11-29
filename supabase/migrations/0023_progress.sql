-- April 0023 — Progress overview: everything the Progress page shows, worked out from real matches.
-- One read-only call for a room member: per-player game XP, per-game record, longest win streaks, the
-- latest finished matches, and Lamplight night counts.

create or replace function public.progress_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_room  uuid;
  v_out   jsonb;
begin
  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;

  select jsonb_build_object(
    'players', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.display_name,
        'gameXp', coalesce((select sum(x.amount) from public.game_night_xp x where x.room_id = v_room and x.user_id = p.id), 0),
        'played', (select count(*) from public.game_matches m where m.room_id = v_room and m.status = 'finished' and p.id in (m.player_a, m.player_b)),
        'wins', (select count(*) from public.game_matches m where m.room_id = v_room and m.status = 'finished' and m.winner = p.id),
        'bestStreak', coalesce((
          select max(len) from (
            select count(*) len from (
              select winner, row_number() over (order by finished_at) - row_number() over (partition by (winner = p.id) order by finished_at) grp, (winner = p.id) is_win
                from public.game_matches
               where room_id = v_room and status = 'finished' and p.id in (player_a, player_b)) s
             where is_win group by grp) g), 0)
      ) order by p.created_at)
      from public.room_members rm join public.profiles p on p.id = rm.user_id where rm.room_id = v_room), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(jsonb_build_object(
        'game', g.game, 'played', g.played, 'draws', g.draws, 'wins', g.wins))
      from (
        select m.game, count(*) played, count(*) filter (where m.winner is null) draws,
               coalesce((select jsonb_object_agg(w.winner::text, w.n) from (
                 select winner, count(*) n from public.game_matches
                  where room_id = v_room and status = 'finished' and game = m.game and winner is not null group by winner) w), '{}'::jsonb) wins
          from public.game_matches m where m.room_id = v_room and m.status = 'finished' group by m.game) g), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('id', h.id, 'game', h.game, 'winner', h.winner, 'at', h.finished_at) order by h.finished_at desc)
      from (select id, game, winner, finished_at from public.game_matches
             where room_id = v_room and status = 'finished' order by finished_at desc limit 25) h), '[]'::jsonb),
    'lamplight', jsonb_build_object(
      'nights', (select count(*) from public.lamp_nights where room_id = v_room and rounds_done >= 3),
      'cards', coalesce((select sum(rounds_done) from public.lamp_nights where room_id = v_room), 0))
  ) into v_out;
  return v_out;
end;
$$;

revoke all on function public.progress_overview() from public, anon, authenticated;
grant execute on function public.progress_overview() to authenticated;
