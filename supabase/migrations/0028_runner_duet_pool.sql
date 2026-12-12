-- April 0028 — Runner, Duet, Pool.
--
--   rn  Runner  a live race. Both of you run the same seeded course at the same time, three hearts each, 75 seconds.
--               Your partner is a ghost on your screen (their position is reported about three times a second).
--               Score is distance plus ten per coin. The higher score wins.
--   du  Duet    co-op rhythm. Each of you plays one part of the same song (melody / harmony). Notes are derived from the
--               song itself. Land them together for harmony hits. Win together with 60% of all the notes.
--   pl  Pool    turn-based 8-ball. The shooter's phone runs the physics (a fixed, deterministic simulation) and sends the
--               result; the server checks the rules (turn, groups, fouls, 8-ball) and the shape of the result.
--
-- The server never simulates physics or reads the keyboard. For this two-person room that is the honest trade: the
-- rules and who-wins live in the database, the feel lives on the phone.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl'));

-- ---------------------------------------------------------------------------
-- Creating the three
-- ---------------------------------------------------------------------------
create or replace function public.pl_rack()
returns jsonb
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_ids integer[];
  v_balls jsonb := jsonb_build_object('0', jsonb_build_array(200, 200));
  r integer; c integer; k integer := 0; v_id integer;
  v_x numeric; v_y numeric;
begin
  select array_agg(i order by random()) into v_ids from generate_series(1, 15) i where i <> 8;
  for r in 0 .. 4 loop
    for c in 0 .. r loop
      v_id := case when k = 4 then 8 when k < 4 then v_ids[k + 1] else v_ids[k] end;
      v_x := 560 + r * 19.6;
      v_y := 200 + (c - r / 2.0) * 22.6;
      v_balls := v_balls || jsonb_build_object(v_id::text, jsonb_build_array(round(v_x, 1), round(v_y, 1)));
      k := k + 1;
    end loop;
  end loop;
  return v_balls;
end;
$$;

create or replace function public.rt_create_match(p_game text, p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_first uuid := case when random() < 0.5 then p_a else p_b end;
  v_other uuid := case when v_first = p_a then p_b else p_a end;
  v_turn  uuid := null;
  v_state jsonb;
begin
  if p_game = 'rn' then
    v_state := jsonb_build_object('seed', 1 + floor(random() * 2000000000)::bigint, 'phase', 'ready', 'ready', '{}'::jsonb, 'start_at', null,
                                  'limit', 75, 'live', '{}'::jsonb, 'done', '{}'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'du' then
    v_state := jsonb_build_object('song', floor(random() * 3)::integer, 'parts', jsonb_build_object(p_a::text, 0, p_b::text, 1),
                                  'phase', 'ready', 'ready', '{}'::jsonb, 'start_at', null, 'live', '{}'::jsonb, 'done', '{}'::jsonb,
                                  'last', jsonb_build_object('kind', 'start'));
  elsif p_game = 'pl' then
    v_turn := v_first;
    v_state := jsonb_build_object('balls', public.pl_rack(), 'groups', '{}'::jsonb, 'inhand', false, 'shots', 0, 'first', v_first,
                                  'potted', jsonb_build_object(p_a::text, '[]'::jsonb, p_b::text, '[]'::jsonb),
                                  'last', jsonb_build_object('kind', 'start'));
  else
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, p_game, p_a, p_b, v_turn, v_state) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.pl_rack(), public.rt_create_match(text, uuid, uuid, uuid) from public, anon, authenticated;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  r      public.requests;
  v_game text;
begin
  select * into r from public.requests where id = p_request for update;
  if not found or r.kind <> 'game_invite' or r.status <> 'pending' or r.expires_at <= now()
     or r.from_user = v_uid or not public.is_room_member(r.room_id) then
    raise exception 'request_closed' using errcode = 'P0001';
  end if;
  v_game := coalesce(r.payload ->> 'game', '');
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl') then
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game in ('rn', 'du', 'pl') then return public.rt_create_match(v_game, r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

-- ---------------------------------------------------------------------------
-- The two live games share their shape: ready, a countdown, a run, a result.
-- ---------------------------------------------------------------------------
create or replace function public.rt_ready(p_match uuid, p_game text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, p_game);
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_ready jsonb := coalesce(m.state -> 'ready', '{}'::jsonb) || jsonb_build_object(v_me::text, true);
  v_state jsonb;
begin
  if m.state ->> 'phase' <> 'ready' then return; end if;
  v_state := m.state || jsonb_build_object('ready', v_ready);
  if (v_ready ->> v_opp::text) is not null then
    v_state := v_state || jsonb_build_object('phase', 'run', 'start_at', extract(epoch from clock_timestamp()) + 4);
  end if;
  perform public.gm_set(p_match, v_state);
end;
$$;

-- Both players are done (or the partner went quiet): close the match.
create or replace function public.rt_settle(p_match uuid, p_game text, p_stale integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, p_game);
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_now   numeric := extract(epoch from clock_timestamp());
  v_done  jsonb := coalesce(m.state -> 'done', '{}'::jsonb);
  v_live  jsonb := coalesce(m.state -> 'live', '{}'::jsonb);
  v_end   numeric;
  v_sa    integer; v_sb integer; v_ok boolean; v_total integer;
  v_state jsonb;
begin
  if m.state ->> 'phase' <> 'run' then return; end if;
  if (v_done ->> v_me::text) is null then return; end if;
  v_end := (m.state ->> 'start_at')::numeric + coalesce((m.state ->> 'limit')::numeric, 240);
  if (v_done ->> v_opp::text) is null then
    -- the partner is still going; only close if they have been silent or the clock ran out
    if v_now < v_end + 12 and v_now - coalesce((v_live -> v_opp::text ->> 'at')::numeric, (m.state ->> 'start_at')::numeric) < p_stale then return; end if;
    v_done := v_done || jsonb_build_object(v_opp::text, case when p_game = 'rn'
      then jsonb_build_object('dist', coalesce((v_live -> v_opp::text ->> 'd')::integer, 0), 'coins', coalesce((v_live -> v_opp::text ->> 'c')::integer, 0),
                              'score', coalesce((v_live -> v_opp::text ->> 'd')::integer, 0) + 10 * coalesce((v_live -> v_opp::text ->> 'c')::integer, 0))
      else jsonb_build_object('score', coalesce((v_live -> v_opp::text ->> 's')::integer, 0), 'hits', coalesce((v_live -> v_opp::text ->> 'h')::integer, 0),
                              'miss', coalesce((v_live -> v_opp::text ->> 'm')::integer, 0), 'total', 0, 'perfect', 0, 'maxc', 0) end);
  end if;
  v_state := (m.state - 'ready') || jsonb_build_object('done', v_done, 'phase', 'done');
  if p_game = 'rn' then
    v_sa := (v_done -> m.player_a::text ->> 'score')::integer;
    v_sb := (v_done -> m.player_b::text ->> 'score')::integer;
    perform public.game_finish(p_match, case when v_sa > v_sb then m.player_a when v_sb > v_sa then m.player_b else null end, v_state);
  else
    v_total := coalesce((v_done -> m.player_a::text ->> 'total')::integer, 0) + coalesce((v_done -> m.player_b::text ->> 'total')::integer, 0);
    v_ok := v_total > 0 and (coalesce((v_done -> m.player_a::text ->> 'hits')::integer, 0) + coalesce((v_done -> m.player_b::text ->> 'hits')::integer, 0)) >= 0.6 * v_total;
    perform public.coop_finish(p_match, v_state, v_ok);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Runner
-- ---------------------------------------------------------------------------
create or replace function public.rn_ready(p_match uuid)
returns void language sql security definer set search_path = '' as $$ select public.rt_ready(p_match, 'rn') $$;

create or replace function public.rn_report(p_match uuid, p_dist integer, p_lane integer, p_hearts integer, p_coins integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'rn');
  v_me   uuid := (select auth.uid());
  v_now  numeric := extract(epoch from clock_timestamp());
  v_el   numeric;
  v_d    integer;
begin
  if m.state ->> 'phase' <> 'run' then return; end if;
  v_el := greatest(0, v_now - (m.state ->> 'start_at')::numeric);
  v_d := least(greatest(coalesce(p_dist, 0), 0), floor((v_el + 2) * 40)::integer);
  perform public.gm_set(p_match, m.state || jsonb_build_object('live', coalesce(m.state -> 'live', '{}'::jsonb) || jsonb_build_object(
    v_me::text, jsonb_build_object('d', v_d, 'l', least(greatest(coalesce(p_lane, 1), 0), 2), 'h', least(greatest(coalesce(p_hearts, 0), 0), 3),
                                   'c', least(greatest(coalesce(p_coins, 0), 0), v_d / 3 + 3), 'at', v_now))));
end;
$$;

create or replace function public.rn_done(p_match uuid, p_dist integer, p_coins integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'rn');
  v_me   uuid := (select auth.uid());
  v_now  numeric := extract(epoch from clock_timestamp());
  v_el   numeric;
  v_d    integer;
  v_c    integer;
  v_done jsonb := coalesce(m.state -> 'done', '{}'::jsonb);
begin
  if m.state ->> 'phase' <> 'run' then raise exception 'not_running' using errcode = 'P0001'; end if;
  if (v_done ->> v_me::text) is not null then return; end if;
  v_el := greatest(0, v_now - (m.state ->> 'start_at')::numeric);
  v_d := least(greatest(coalesce(p_dist, 0), 0), floor((v_el + 3) * 40)::integer);
  v_c := least(greatest(coalesce(p_coins, 0), 0), v_d / 3 + 3);
  perform public.gm_set(p_match, m.state || jsonb_build_object('done', v_done || jsonb_build_object(
    v_me::text, jsonb_build_object('dist', v_d, 'coins', v_c, 'score', v_d + 10 * v_c))));
  perform public.rt_settle(p_match, 'rn', 12);
end;
$$;

create or replace function public.rn_settle(p_match uuid)
returns void language sql security definer set search_path = '' as $$ select public.rt_settle(p_match, 'rn', 12) $$;

-- ---------------------------------------------------------------------------
-- Duet
-- ---------------------------------------------------------------------------
create or replace function public.du_ready(p_match uuid)
returns void language sql security definer set search_path = '' as $$ select public.rt_ready(p_match, 'du') $$;

create or replace function public.du_report(p_match uuid, p_score integer, p_combo integer, p_hits integer, p_miss integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'du');
  v_me  uuid := (select auth.uid());
  v_now numeric := extract(epoch from clock_timestamp());
  v_h   integer := least(greatest(coalesce(p_hits, 0), 0), 400);
begin
  if m.state ->> 'phase' <> 'run' then return; end if;
  perform public.gm_set(p_match, m.state || jsonb_build_object('live', coalesce(m.state -> 'live', '{}'::jsonb) || jsonb_build_object(
    v_me::text, jsonb_build_object('s', least(greatest(coalesce(p_score, 0), 0), v_h * 400), 'c', least(greatest(coalesce(p_combo, 0), 0), 400),
                                   'h', v_h, 'm', least(greatest(coalesce(p_miss, 0), 0), 400), 'at', v_now))));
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
end;
$$;

create or replace function public.du_settle(p_match uuid)
returns void language sql security definer set search_path = '' as $$ select public.rt_settle(p_match, 'du', 15) $$;

-- ---------------------------------------------------------------------------
-- Pool
-- ---------------------------------------------------------------------------
create or replace function public.pl_group(p_ball integer)
returns text language sql immutable set search_path = '' as $$
  select case when p_ball between 1 and 7 then 'solid' when p_ball between 9 and 15 then 'stripe' else null end
$$;

-- p_balls: where every ball still on the table ended up ({"0":[x,y], ...}). p_first: the first ball the cue ball touched (0 = none).
-- p_cue: where the cue ball was placed first, when the shooter had it in hand.
create or replace function public.pl_shoot(p_match uuid, p_vx numeric, p_vy numeric, p_balls jsonb, p_first integer, p_cue jsonb default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m        public.game_matches := public.game_open(p_match, 'pl');
  v_me     uuid := (select auth.uid());
  v_opp    uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_prev   jsonb := m.state -> 'balls';
  v_from   jsonb;
  v_groups jsonb := coalesce(m.state -> 'groups', '{}'::jsonb);
  v_mine   text := m.state -> 'groups' ->> v_me::text;
  v_break  boolean := (m.state ->> 'shots')::integer = 0;
  v_k      text;
  v_pocketed integer[] := '{}';
  v_own_left integer;
  v_cleared boolean;
  v_scratch boolean;
  v_foul   boolean := false;
  v_reason text := null;
  v_potted_own boolean := false;
  v_potted_any boolean := false;
  v_8      boolean;
  v_winner uuid := null;
  v_end    boolean := false;
  v_next   uuid;
  v_inhand boolean := false;
  v_state  jsonb;
  v_potlist jsonb := m.state -> 'potted';
  v_b      integer;
  v_x      numeric; v_y numeric;
  v_cx     numeric; v_cy numeric;
  v_lastp  jsonb;
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_vx is null or p_vy is null or p_vx * p_vx + p_vy * p_vy > 2000.0 * 2000.0 or (p_vx = 0 and p_vy = 0) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  if p_first is null or p_first < 0 or p_first > 15 then raise exception 'bad_shot' using errcode = 'P0001'; end if;

  -- ball in hand: the cue ball goes where the shooter put it
  if coalesce((m.state ->> 'inhand')::boolean, false) then
    if p_cue is null then raise exception 'place_cue' using errcode = 'P0001'; end if;
    v_cx := (p_cue ->> 0)::numeric; v_cy := (p_cue ->> 1)::numeric;
    if v_cx < 11 or v_cx > 789 or v_cy < 11 or v_cy > 389 then raise exception 'bad_cue' using errcode = 'P0001'; end if;
    for v_k in select jsonb_object_keys(v_prev) loop
      if v_k <> '0' and ((v_prev -> v_k ->> 0)::numeric - v_cx) ^ 2 + ((v_prev -> v_k ->> 1)::numeric - v_cy) ^ 2 < 21.5 ^ 2 then raise exception 'bad_cue' using errcode = 'P0001'; end if;
    end loop;
    v_prev := v_prev || jsonb_build_object('0', jsonb_build_array(v_cx, v_cy));
  elsif p_cue is not null then
    raise exception 'bad_cue' using errcode = 'P0001';
  end if;
  v_from := v_prev;

  -- the result must be a subset of what was on the table, inside the cloth
  if jsonb_typeof(p_balls) <> 'object' then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  for v_k in select jsonb_object_keys(p_balls) loop
    if not (v_prev ? v_k) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
    v_x := (p_balls -> v_k ->> 0)::numeric; v_y := (p_balls -> v_k ->> 1)::numeric;
    if v_x is null or v_y is null or v_x < 10 or v_x > 790 or v_y < 10 or v_y > 390 then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  end loop;
  for v_k in select jsonb_object_keys(v_prev) loop
    if not (p_balls ? v_k) and v_k <> '0' then v_pocketed := v_pocketed || v_k::integer; end if;
  end loop;
  v_scratch := not (p_balls ? '0');
  if p_first > 0 and not (v_prev ? p_first::text) then raise exception 'bad_shot' using errcode = 'P0001'; end if;

  -- how many of my balls were still up before this shot
  if v_mine is not null then
    select count(*) into v_own_left from jsonb_object_keys(v_prev) k where public.pl_group(k::integer) = v_mine;
    v_cleared := v_own_left = 0;
  else
    v_cleared := false;
  end if;

  -- fouls: scratch, hitting nothing, hitting the wrong thing first
  if v_scratch then v_foul := true; v_reason := 'scratch';
  elsif p_first = 0 then v_foul := true; v_reason := 'no_hit';
  elsif v_mine is not null then
    if v_cleared then
      if p_first <> 8 then v_foul := true; v_reason := 'wrong_ball'; end if;
    elsif public.pl_group(p_first) is distinct from v_mine then v_foul := true; v_reason := 'wrong_ball';
    end if;
  elsif p_first = 8 then v_foul := true; v_reason := 'wrong_ball';
  end if;

  v_8 := 8 = any (v_pocketed);
  v_pocketed := array(select x from unnest(v_pocketed) x order by x);

  if v_8 then
    if v_mine is null then
      -- the 8 dropped on the break or on an open table: put it back on the foot spot
      p_balls := p_balls || jsonb_build_object('8', jsonb_build_array(560, 200));
      v_pocketed := array_remove(v_pocketed, 8);
      v_foul := true; v_reason := coalesce(v_reason, 'eight_early');
    else
      v_end := true;
      v_winner := case when v_cleared and not v_foul then v_me else v_opp end;
    end if;
  end if;

  if not v_end then
    -- first legal pot on an open table (not the break) hands out the groups
    if v_mine is null and not v_foul and not v_break and cardinality(v_pocketed) > 0 then
      v_mine := public.pl_group(v_pocketed[1]);
      if v_mine is not null then
        v_groups := jsonb_build_object(v_me::text, v_mine, v_opp::text, case when v_mine = 'solid' then 'stripe' else 'solid' end);
      end if;
    end if;
    foreach v_b in array v_pocketed loop
      v_potted_any := true;
      if v_mine is not null and public.pl_group(v_b) = v_mine then v_potted_own := true; end if;
    end loop;
    v_next := case when not v_foul and ((v_mine is not null and v_potted_own) or (v_mine is null and v_potted_any)) then v_me else v_opp end;
    v_inhand := v_foul;
  end if;

  -- potted tray (for the little rack under each name)
  foreach v_b in array v_pocketed loop
    if v_b not in (0, 8) or v_end then
      v_potlist := jsonb_set(v_potlist, array[v_me::text], coalesce(v_potlist -> v_me::text, '[]'::jsonb) || to_jsonb(v_b));
    end if;
  end loop;

  v_lastp := jsonb_build_object('kind', 'shot', 'by', v_me, 'vx', p_vx, 'vy', p_vy, 'first', p_first, 'pocketed', to_jsonb(v_pocketed), 'foul', v_foul, 'reason', v_reason,
                                'from', v_from, 'seq', (m.state ->> 'shots')::integer + 1);
  v_state := m.state || jsonb_build_object('balls', p_balls, 'groups', v_groups, 'inhand', coalesce(v_inhand, false),
                                           'shots', (m.state ->> 'shots')::integer + 1, 'potted', v_potlist, 'last', v_lastp);
  if v_end then
    perform public.game_finish(p_match, v_winner, v_state || jsonb_build_object('inhand', false));
  else
    perform public.gm_set_turn(p_match, v_state, v_next);
  end if;
end;
$$;

revoke all on function public.rt_ready(uuid, text), public.rt_settle(uuid, text, integer), public.pl_group(integer) from public, anon, authenticated;
revoke all on function public.rn_ready(uuid), public.rn_report(uuid, integer, integer, integer, integer), public.rn_done(uuid, integer, integer), public.rn_settle(uuid),
  public.du_ready(uuid), public.du_report(uuid, integer, integer, integer, integer), public.du_done(uuid, integer, integer, integer, integer, integer, integer), public.du_settle(uuid),
  public.pl_shoot(uuid, numeric, numeric, jsonb, integer, jsonb), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.rn_ready(uuid), public.rn_report(uuid, integer, integer, integer, integer), public.rn_done(uuid, integer, integer), public.rn_settle(uuid),
  public.du_ready(uuid), public.du_report(uuid, integer, integer, integer, integer), public.du_done(uuid, integer, integer, integer, integer, integer, integer), public.du_settle(uuid),
  public.pl_shoot(uuid, numeric, numeric, jsonb, integer, jsonb), public.game_accept_invite(uuid) to authenticated;
