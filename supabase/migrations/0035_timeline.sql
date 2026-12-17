-- April 0035 — Memories, phase C: the Timeline.
--
-- The Timeline is READ from what already happened, never written by hooks, so it can never drift from the
-- truth and it includes everything you did before this existed:
--   room        the day April began
--   first_game  the first finished match of each game
--   night       one entry per day you finished games (count, which games, who won how many)
--   trophy      each achievement, when it unlocked
--   memory      the memories you kept (not the removed ones)
--   event       past Calendar days
-- Days are UTC days. Newest first, at most 600 entries.

create or replace function public.timeline_get()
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
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;

  with fin as (
    select g.id, g.game, g.winner, coalesce(g.finished_at, g.updated_at) as at
      from public.game_matches g where g.room_id = v_room and g.status = 'finished'
  ), nights as (
    select date_trunc('day', at) as d, min(at) as at, count(*) as cnt, jsonb_agg(distinct game) as games from fin group by 1
  ), wins_j as (
    select d, jsonb_object_agg(winner, n) as wins
      from (select date_trunc('day', at) as d, winner, count(*) as n from fin where winner is not null group by 1, 2) x group by d
  ), ev as (
    select 'room'::text as kind, r.created_at as at, jsonb_build_object() as data, null::uuid as ref
      from public.shared_rooms r where r.id = v_room
    union all
    select 'first_game', f.at, jsonb_build_object('game', f.game), f.id
      from (select distinct on (game) * from fin order by game, at, id) f
    union all
    select 'night', n.at, jsonb_build_object('count', n.cnt, 'games', n.games, 'wins', coalesce(w.wins, '{}'::jsonb)), null
      from nights n left join wins_j w on w.d = n.d
    union all
    select 'trophy', a.unlocked_at, jsonb_build_object('key', a.key), null
      from public.room_achievements a where a.room_id = v_room
    union all
    select 'memory', m.occurred_at, jsonb_build_object('kind', m.kind, 'title', m.title, 'game', m.snapshot ->> 'game'), m.id
      from public.memories m where m.room_id = v_room and m.deleted_at is null
    union all
    select 'event', c.on_date::timestamptz + interval '12 hours', jsonb_build_object('kind', c.kind, 'title', c.title), c.id
      from public.calendar_events c where c.room_id = v_room and c.on_date <= current_date
  )
  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'at', at, 'data', data, 'ref', ref) order by at desc), '[]'::jsonb)
    into v_out from (select * from ev order by at desc limit 600) s;
  return v_out;
end;
$$;

revoke all on function public.timeline_get() from public, anon, authenticated;
grant execute on function public.timeline_get() to authenticated;
