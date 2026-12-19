-- April's mode for Pool (0040): pick Normal or April's before the first shot.
-- April's adds "?" orbs the white ball can roll over (the server rolls the prize), a streak that pays out,
-- a bomb ball, power-ups you hold and use, and small perks that grow with the room's achievements.
-- The shooter still runs the physics; the server checks the structure and owns every roll of the dice.

create or replace function public.pl_remove_one(p_list jsonb, p_item text)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare v_out jsonb := '[]'::jsonb; v_done boolean := false; v_e jsonb;
begin
  for v_e in select * from jsonb_array_elements(p_list) loop
    if not v_done and (v_e #>> '{}') = p_item then v_done := true; else v_out := v_out || v_e; end if;
  end loop;
  return v_out;
end; $$;

do $$
declare v_def text;
begin
  select pg_get_functiondef('public.rt_create_match(text, uuid, uuid, uuid)'::regprocedure) into v_def;
  if position('''inhand'', false, ''shots'', 0,' in v_def) = 0 then raise exception 'rt_create_match: pool state not found'; end if;
  v_def := replace(v_def, '''inhand'', false, ''shots'', 0,', '''mode'', ''normal'', ''inhand'', false, ''shots'', 0,');
  execute v_def;
end $$;

drop function public.pl_shoot(uuid, numeric, numeric, jsonb, integer, jsonb);

create or replace function public.pl_shoot(p_match uuid, p_vx numeric, p_vy numeric, p_balls jsonb, p_first integer, p_cue jsonb default null,
  p_use text default null, p_sx numeric default 0, p_sy numeric default 0, p_got jsonb default '[]'::jsonb, p_burst integer default 0)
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
  -- April's mode
  v_april  boolean := coalesce(m.state ->> 'mode', 'normal') = 'april';
  v_held   jsonb := coalesce(m.state -> 'held', '{}'::jsonb);
  v_mine_h jsonb;
  v_streak jsonb := coalesce(m.state -> 'streak', '{}'::jsonb);
  v_st     integer := coalesce((m.state -> 'streak' ->> v_me::text)::integer, 0);
  v_perks  jsonb := coalesce(m.state -> 'perks', '[]'::jsonb);
  v_orbs   jsonb := coalesce(m.state -> 'orbs', '[]'::jsonb);
  v_orb_seq integer := coalesce((m.state ->> 'orb_seq')::integer, 0);
  v_bomb   integer := coalesce((m.state ->> 'bomb')::integer, 0);
  v_slow   text := m.state ->> 'slow';
  v_used   boolean := false;
  v_pb     integer := 0;
  v_gain   jsonb := '[]'::jsonb;
  v_o      jsonb;
  v_kind   text;
  v_i      integer;
  v_tries  integer;
  v_ok     boolean;
  v_bomb_potted boolean := false;
  v_fx     jsonb;
  v_orbs_before jsonb := coalesce(m.state -> 'orbs', '[]'::jsonb);
  v_kinds  text[] := array['ghost', 'magnet', 'longaim', 'shield', 'second', 'bouncer', 'freeze'];
begin
  if m.turn <> v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_vx is null or p_vy is null or p_vx * p_vx + p_vy * p_vy > 2000.0 * 2000.0 or (p_vx = 0 and p_vy = 0) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  -- a frozen shooter has a weaker cue
  if v_slow = v_me::text and p_vx * p_vx + p_vy * p_vy > 1100.0 * 1100.0 then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  if p_sx is null or p_sy is null or abs(p_sx) > 1 or abs(p_sy) > 1 then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  if p_burst is null or p_burst < 0 or p_burst > 15 or jsonb_typeof(p_got) <> 'array' then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  v_mine_h := coalesce(v_held -> v_me::text, '[]'::jsonb);
  if p_use is not null then
    if not v_april or not (v_mine_h ? p_use) then raise exception 'no_such_power' using errcode = 'P0001'; end if;
  end if;
  if not v_april and (jsonb_array_length(p_got) > 0 or p_burst <> 0) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  if p_burst <> 0 and p_burst <> v_bomb then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  for v_i in 0 .. jsonb_array_length(p_got) - 1 loop
    if not exists (select 1 from jsonb_array_elements(v_orbs) o where (o ->> 'id') = (p_got ->> v_i)) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
  end loop;
  v_pb := case when v_st >= 2 then 6 else 0 end + case when v_perks ? 'wide' then 3 else 0 end;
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

  -- the bomb that went off is gone but was not potted by anyone
  if p_burst <> 0 then
    if p_balls ? p_burst::text or not (v_prev ? p_burst::text) then raise exception 'bad_shot' using errcode = 'P0001'; end if;
    v_pocketed := array_remove(v_pocketed, p_burst);
  elsif v_april and v_bomb <> 0 and v_bomb = any (v_pocketed) then
    v_bomb_potted := true;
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
    if v_april then
      -- the streak counts balls potted legally in a row
      if v_next = v_me and not v_foul then v_st := v_st + 1; else v_st := 0; end if;
      -- shield: a foul costs no ball in hand. second chance: a turn that would pass comes back to me.
      if p_use = 'shield' and v_foul then v_inhand := false; v_used := true; end if;
      if p_use = 'second' and v_next = v_opp then v_next := v_me; v_used := true; end if;
    end if;
  end if;

  -- potted tray (for the little rack under each name)
  foreach v_b in array v_pocketed loop
    if v_b not in (0, 8) or v_end then
      v_potlist := jsonb_set(v_potlist, array[v_me::text], coalesce(v_potlist -> v_me::text, '[]'::jsonb) || to_jsonb(v_b));
    end if;
  end loop;

  v_fx := jsonb_build_object('use', p_use, 'sx', p_sx, 'sy', p_sy, 'pb', v_pb, 'bomb', v_bomb, 'orbs', v_orbs_before, 'got', p_got, 'burst', p_burst);
  v_lastp := jsonb_build_object('kind', 'shot', 'by', v_me, 'vx', p_vx, 'vy', p_vy, 'first', p_first, 'pocketed', to_jsonb(v_pocketed), 'foul', v_foul, 'reason', v_reason,
                                'from', v_from, 'seq', (m.state ->> 'shots')::integer + 1, 'fx', v_fx);
  v_state := m.state || jsonb_build_object('balls', p_balls, 'groups', v_groups, 'inhand', coalesce(v_inhand, false),
                                           'shots', (m.state ->> 'shots')::integer + 1, 'potted', v_potlist, 'last', v_lastp);
  if v_april and not v_end then
    -- power-up used up (shield and second chance only when they actually did something)
    if p_use is not null and (p_use not in ('shield', 'second') or v_used) then
      v_mine_h := public.pl_remove_one(v_mine_h, p_use);
    end if;
    if p_use = 'freeze' then v_slow := v_opp::text; elsif v_slow = v_me::text then v_slow := null; end if;
    -- orbs rolled over: each pays out a power-up the server rolls now
    for v_i in 0 .. jsonb_array_length(p_got) - 1 loop
      v_orbs := coalesce((select jsonb_agg(o) from jsonb_array_elements(v_orbs) o where (o ->> 'id') <> (p_got ->> v_i)), '[]'::jsonb);
      v_gain := v_gain || to_jsonb(v_kinds[1 + floor(random() * 7)::integer]);
    end loop;
    -- every third ball in a row, and a bomb potted safely, each pay out one more
    if v_st > 0 and v_st % 3 = 0 then v_gain := v_gain || to_jsonb(v_kinds[1 + floor(random() * 7)::integer]); end if;
    if v_bomb_potted and not v_foul then v_gain := v_gain || to_jsonb(v_kinds[1 + floor(random() * 7)::integer]); end if;
    for v_i in 0 .. jsonb_array_length(v_gain) - 1 loop
      if jsonb_array_length(v_mine_h) < 2 then v_mine_h := v_mine_h || (v_gain -> v_i); end if;
    end loop;
    -- a bomb that is gone gets a new fuse on a ball still on the table
    if p_burst <> 0 or v_bomb_potted then
      v_bomb := 0;
      select k::integer into v_bomb from jsonb_object_keys(p_balls) k where k::integer not in (0, 8) and k::integer <> p_burst order by random() limit 1;
      v_bomb := coalesce(v_bomb, 0);
    end if;
    -- a "?" orb appears now and then, away from the balls
    if jsonb_array_length(v_orbs) < 2 and random() < 0.75 then
      for v_tries in 1 .. 14 loop
        v_x := 70 + floor(random() * 660); v_y := 60 + floor(random() * 280); v_ok := true;
        for v_k in select jsonb_object_keys(p_balls) loop
          if ((p_balls -> v_k ->> 0)::numeric - v_x) ^ 2 + ((p_balls -> v_k ->> 1)::numeric - v_y) ^ 2 < 40 ^ 2 then v_ok := false; exit; end if;
        end loop;
        if v_ok then v_orb_seq := v_orb_seq + 1; v_orbs := v_orbs || jsonb_build_object('id', v_orb_seq, 'x', v_x, 'y', v_y); exit; end if;
      end loop;
    end if;
    v_state := v_state || jsonb_build_object(
      'held', jsonb_set(v_held, array[v_me::text], v_mine_h),
      'streak', jsonb_set(v_streak, array[v_me::text], to_jsonb(v_st)),
      'orbs', v_orbs, 'orb_seq', v_orb_seq, 'bomb', v_bomb, 'slow', to_jsonb(v_slow),
      'last', v_lastp || jsonb_build_object('gain', v_gain, 'streak', v_st));
  end if;
  if v_end then
    perform public.game_finish(p_match, v_winner, v_state || jsonb_build_object('inhand', false));
  else
    perform public.gm_set_turn(p_match, v_state, v_next);
  end if;
end;
$$;


-- Either player can choose the mode until the first shot.
create or replace function public.pl_set_mode(p_match uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m        public.game_matches := public.game_open(p_match, 'pl');
  v_n      integer;
  v_perks  jsonb := '[]'::jsonb;
  v_held   jsonb := '{}'::jsonb;
  v_kinds  text[] := array['ghost', 'magnet', 'longaim', 'shield', 'second', 'bouncer', 'freeze'];
  v_each   integer;
  v_list   jsonb;
  v_i      integer;
  v_state  jsonb;
  v_bomb   integer;
  v_who    text;
begin
  if p_mode not in ('normal', 'april') then raise exception 'bad_mode' using errcode = 'P0001'; end if;
  if (m.state ->> 'shots')::integer <> 0 then raise exception 'already_started' using errcode = 'P0001'; end if;
  v_state := m.state - 'orbs' - 'orb_seq' - 'held' - 'streak' - 'bomb' - 'slow' - 'perks';
  if p_mode = 'april' then
    select count(*) into v_n from public.room_achievements where room_id = m.room_id;
    if v_n >= 1 then v_perks := v_perks || to_jsonb('start'::text); end if;
    if v_n >= 4 then v_perks := v_perks || to_jsonb('wide'::text); end if;
    if v_n >= 8 then v_perks := v_perks || to_jsonb('eagle'::text); end if;
    if v_n >= 12 then v_perks := v_perks || to_jsonb('double'::text); end if;
    v_each := case when v_perks ? 'double' then 2 when v_perks ? 'start' then 1 else 0 end;
    foreach v_who in array array[m.player_a::text, m.player_b::text] loop
      v_list := '[]'::jsonb;
      for v_i in 1 .. v_each loop v_list := v_list || to_jsonb(v_kinds[1 + floor(random() * 7)::integer]); end loop;
      v_held := v_held || jsonb_build_object(v_who, v_list);
    end loop;
    select k::integer into v_bomb from jsonb_object_keys(m.state -> 'balls') k where k::integer not in (0, 8) order by random() limit 1;
    v_state := v_state || jsonb_build_object('mode', 'april', 'perks', v_perks, 'held', v_held,
      'streak', jsonb_build_object(m.player_a::text, 0, m.player_b::text, 0), 'bomb', coalesce(v_bomb, 0), 'slow', null,
      'orb_seq', 1, 'orbs', jsonb_build_array(jsonb_build_object('id', 1, 'x', 240 + floor(random() * 80), 'y', 90 + floor(random() * 220))));
  else
    v_state := v_state || jsonb_build_object('mode', 'normal');
  end if;
  update public.game_matches set state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
end;
$$;

revoke all on function public.pl_remove_one(jsonb, text), public.pl_set_mode(uuid, text),
  public.pl_shoot(uuid, numeric, numeric, jsonb, integer, jsonb, text, numeric, numeric, jsonb, integer) from public, anon, authenticated;
grant execute on function public.pl_set_mode(uuid, text),
  public.pl_shoot(uuid, numeric, numeric, jsonb, integer, jsonb, text, numeric, numeric, jsonb, integer) to authenticated;
