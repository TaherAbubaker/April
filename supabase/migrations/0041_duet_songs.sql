-- Duet grows up (0041): six songs, an unlock chain, and stars that stick.
-- Landing 60% of the notes together on a song opens the next one in the order below. Either of you can pick any
-- open song before the round starts. The best result for each song is kept for the room.

create table public.duet_progress (
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  song        integer not null check (song between 0 and 5),
  best_pct    integer not null default 0 check (best_pct between 0 and 100),
  best_stars  integer not null default 0 check (best_stars between 0 and 3),
  plays       integer not null default 0,
  updated_at  timestamptz not null default now(),
  primary key (room_id, song)
);
alter table public.duet_progress enable row level security;
revoke all on public.duet_progress from public, anon, authenticated;
grant select on public.duet_progress to authenticated;
create policy duet_progress_select on public.duet_progress for select to authenticated using (public.is_room_member(room_id));

-- The order the songs open in (indexes into the song list in the app): Morning Walk, Rainy Window, Sunday Drive, Dance Floor, Midnight Call, Fireworks.
create or replace function public.du_order()
returns integer[] language sql immutable set search_path = '' as $$ select array[0, 1, 3, 2, 4, 5] $$;

create or replace function public.du_stars(p_pct integer)
returns integer language sql immutable set search_path = '' as $$
  select case when p_pct >= 92 then 3 when p_pct >= 78 then 2 when p_pct >= 60 then 1 else 0 end
$$;

-- What a room has open, its best marks, and which song to suggest (the newest one it has opened).
create or replace function public.du_progress(p_room uuid)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  v_order integer[] := public.du_order();
  v_open  jsonb := '[]'::jsonb;
  v_best  jsonb := '{}'::jsonb;
  v_i     integer;
  v_pct   integer;
  v_prev_ok boolean := true;
  r       public.duet_progress;
begin
  for r in select * from public.duet_progress where room_id = p_room loop
    v_best := v_best || jsonb_build_object(r.song::text, jsonb_build_object('pct', r.best_pct, 'stars', r.best_stars, 'plays', r.plays));
  end loop;
  for v_i in 1 .. array_length(v_order, 1) loop
    exit when not v_prev_ok;
    v_open := v_open || to_jsonb(v_order[v_i]);
    v_pct := coalesce((v_best -> v_order[v_i]::text ->> 'pct')::integer, 0);
    v_prev_ok := v_pct >= 60;
  end loop;
  return jsonb_build_object('unlocked', v_open, 'best', v_best, 'default', v_open -> (jsonb_array_length(v_open) - 1));
end;
$$;

-- A new Duet match starts on the newest open song, with the room's progress snapshot in its state.
do $$
declare v_def text;
begin
  select pg_get_functiondef('public.rt_create_match(text, uuid, uuid, uuid)'::regprocedure) into v_def;
  if position('''song'', floor(random() * 3)::integer,' in v_def) = 0 then raise exception 'rt_create_match: duet state not found'; end if;
  v_def := replace(v_def, '''song'', floor(random() * 3)::integer,',
    '''song'', (public.du_progress(p_room) ->> ''default'')::integer, ''unlocked'', public.du_progress(p_room) -> ''unlocked'', ''best'', public.du_progress(p_room) -> ''best'',');
  execute v_def;
end $$;

-- Before anyone is ready, either of you can change the song to one that is open.
create or replace function public.du_pick(p_match uuid, p_song integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'du');
begin
  if m.state ->> 'phase' <> 'ready' or coalesce(m.state -> 'ready', '{}'::jsonb) <> '{}'::jsonb then raise exception 'too_late' using errcode = 'P0001'; end if;
  if not (coalesce(m.state -> 'unlocked', '[0]'::jsonb) @> to_jsonb(p_song)) then raise exception 'song_locked' using errcode = 'P0001'; end if;
  perform public.gm_set(p_match, m.state || jsonb_build_object('song', p_song));
end;
$$;

-- When a round closes, keep the best mark for that song and note what it opened.
create or replace function public.du_record(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m        public.game_matches;
  v_hits   integer;
  v_total  integer;
  v_pct    integer;
  v_song   integer;
  v_before jsonb;
  v_after  jsonb;
  v_old    integer;
  v_new_unlock integer := null;
begin
  select * into m from public.game_matches where id = p_match for update;
  if not found or m.status <> 'finished' or m.state ? 'recorded' then return; end if;
  v_total := coalesce((m.state -> 'done' -> m.player_a::text ->> 'total')::integer, 0) + coalesce((m.state -> 'done' -> m.player_b::text ->> 'total')::integer, 0);
  v_hits := coalesce((m.state -> 'done' -> m.player_a::text ->> 'hits')::integer, 0) + coalesce((m.state -> 'done' -> m.player_b::text ->> 'hits')::integer, 0);
  v_pct := case when v_total > 0 then floor(100.0 * v_hits / v_total)::integer else 0 end;
  v_song := coalesce((m.state ->> 'song')::integer, 0);
  v_before := public.du_progress(m.room_id);
  v_old := coalesce((v_before -> 'best' -> v_song::text ->> 'pct')::integer, 0);
  insert into public.duet_progress (room_id, song, best_pct, best_stars, plays)
  values (m.room_id, v_song, v_pct, public.du_stars(v_pct), 1)
  on conflict (room_id, song) do update
    set best_pct = greatest(public.duet_progress.best_pct, excluded.best_pct),
        best_stars = greatest(public.duet_progress.best_stars, excluded.best_stars),
        plays = public.duet_progress.plays + 1, updated_at = now();
  v_after := public.du_progress(m.room_id);
  if jsonb_array_length(v_after -> 'unlocked') > jsonb_array_length(v_before -> 'unlocked') then
    v_new_unlock := (v_after -> 'unlocked' ->> (jsonb_array_length(v_after -> 'unlocked') - 1))::integer;
  end if;
  update public.game_matches
     set state = state || jsonb_build_object('recorded', true, 'pct', v_pct, 'new_best', v_pct > v_old, 'unlock', v_new_unlock)
   where id = p_match;
end;
$$;

create or replace function public.du_done(p_match uuid, p_score integer, p_hits integer, p_miss integer, p_perfect integer, p_maxc integer, p_total integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'du');
  v_me   uuid := (select auth.uid());
  v_done jsonb := coalesce(m.state -> 'done', '{}'::jsonb);
  v_t    integer := least(greatest(coalesce(p_total, 0), 1), 400);
  v_h    integer := least(greatest(coalesce(p_hits, 0), 0), v_t);
begin
  if m.state ->> 'phase' <> 'run' then raise exception 'not_running' using errcode = 'P0001'; end if;
  if (v_done ->> v_me::text) is not null then return; end if;
  perform public.gm_set(p_match, m.state || jsonb_build_object('done', v_done || jsonb_build_object(
    v_me::text, jsonb_build_object('score', least(greatest(coalesce(p_score, 0), 0), v_t * 400), 'hits', v_h, 'miss', least(greatest(coalesce(p_miss, 0), 0), v_t),
                                   'perfect', least(greatest(coalesce(p_perfect, 0), 0), v_h), 'maxc', least(greatest(coalesce(p_maxc, 0), 0), v_t), 'total', v_t))));
  perform public.rt_settle(p_match, 'du', 15);
  perform public.du_record(p_match);
end;
$$;

create or replace function public.du_settle(p_match uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.rt_settle(p_match, 'du', 15);
  perform public.du_record(p_match);
end;
$$;

revoke all on function public.du_order(), public.du_stars(integer), public.du_progress(uuid), public.du_pick(uuid, integer), public.du_record(uuid),
  public.du_done(uuid, integer, integer, integer, integer, integer, integer), public.du_settle(uuid) from public, anon, authenticated;
grant execute on function public.du_pick(uuid, integer), public.du_done(uuid, integer, integer, integer, integer, integer, integer), public.du_settle(uuid) to authenticated;
