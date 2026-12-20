-- ---------------------------------------------------------------------------
-- A new case: 9 suspects, 9 reasons, and a mode (Co-op or Rival).
-- ---------------------------------------------------------------------------
-- Suspect i belongs to group (i div 3) for the first clue and group (i mod 3) for the second, so one group of each
-- always leaves exactly one suspect. Each player saw one of the two groupings and overheard three of the nine reasons:
-- the true one and two others that the partner did not hear.

create or replace function public.os_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_story integer;
  v_data  jsonb;
  v_k     integer := floor(random() * 9)::integer;
  v_mk    integer := floor(random() * 9)::integer;
  v_others integer[];
  v_aw    uuid := case when random() < 0.5 then p_a else p_b end;
  v_oa    integer;
  v_ob    integer;
  v_id    uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  -- the story this room has seen least; ties at random
  select st.id into v_story
    from public.os_stories st
    left join (select (state ->> 'story')::integer as sid, count(*) as n from public.game_matches
                where room_id = p_room and game = 'os' group by 1) c on c.sid = st.id
   order by coalesce(c.n, 0), random() limit 1;
  select data into v_data from public.os_stories where id = v_story;
  -- four other reasons, two for each player to have overheard
  select array_agg(i) into v_others from (select i from generate_series(0, 8) i where i <> v_mk order by random() limit 4) q;
  -- each player's hunch points at an innocent suspect inside their own group of three
  select i into v_oa from generate_series((v_k / 3) * 3, (v_k / 3) * 3 + 2) i where i <> v_k order by random() limit 1;
  select i into v_ob from generate_series(0, 8) i where i % 3 = v_k % 3 and i <> v_k order by random() limit 1;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'os', p_a, p_b, null,
          jsonb_build_object('v', 2, 'mode', 'coop', 'story', v_story, 'title', v_data ->> 'title', 'intro', v_data ->> 'intro', 'suspects', v_data -> 'suspects',
                             'motives', (select jsonb_agg(jsonb_build_object('name', x ->> 'name', 'text', x ->> 'text')) from jsonb_array_elements(v_data -> 'motives') x),
                             'evidence', jsonb_build_array(v_data -> 'a' -> 'vals' -> (v_k / 3) ->> 'ev', v_data -> 'b' -> 'vals' -> (v_k % 3) ->> 'ev'),
                             'attempt', 0, 'max', 3, 'locked', '{}'::jsonb, 'tries', '{}'::jsonb, 'history', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.os_secrets (match_id, truth)
  values (v_id, jsonb_build_object('k', v_k, 'mk', v_mk, 'aw', v_aw, 'ma', jsonb_build_array(v_others[1], v_others[2]), 'mb', jsonb_build_array(v_others[3], v_others[4]),
                                   'oa', v_oa, 'ob', v_ob));
  return v_id;
end;
$$;

-- Co-op or Rival, until somebody has made a first accusation.
create or replace function public.os_set_mode(p_match uuid, p_mode text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches := public.game_open(p_match, 'os');
begin
  if p_mode not in ('coop', 'rival') then raise exception 'bad_mode' using errcode = 'P0001'; end if;
  if (m.state ->> 'attempt')::integer <> 0 or m.state -> 'locked' <> '{}'::jsonb or coalesce(m.state -> 'tries', '{}'::jsonb) <> '{}'::jsonb then
    raise exception 'already_started' using errcode = 'P0001';
  end if;
  update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
  perform public.gm_set(p_match, m.state || jsonb_build_object('mode', p_mode, 'max', case when p_mode = 'rival' then 2 else 3 end));
end;
$$;

-- Your own slice of the story. Nobody else's.
create or replace function public.os_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  t    jsonb;
  d    jsonb;
  v_me uuid := (select auth.uid());
  v_a  boolean;
  v_at jsonb;
  v_groups jsonb;
  v_heard jsonb;
  v_op integer;
  v_ids jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'os';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if (m.state ->> 'v') is distinct from '2' then raise exception 'old_case' using errcode = 'P0001'; end if;
  select truth into t from public.os_secrets where match_id = p_match;
  select data into d from public.os_stories where id = (m.state ->> 'story')::integer;
  v_a := (t ->> 'aw')::uuid = v_me;
  v_at := case when v_a then d -> 'a' else d -> 'b' end;
  -- the three groups this player could tell apart
  select jsonb_agg(jsonb_build_object('label', v_at -> 'vals' -> j ->> 'label',
           'idx', (select jsonb_agg(i order by i) from generate_series(0, 8) i where (case when v_a then i / 3 else i % 3 end) = j)) order by j)
    into v_groups from generate_series(0, 2) j;
  v_op := case when v_a then (t ->> 'oa')::integer else (t ->> 'ob')::integer end;
  v_ids := case when v_a then t -> 'ma' else t -> 'mb' end || jsonb_build_array((t ->> 'mk')::integer);
  select jsonb_agg(jsonb_build_object('idx', i, 'line', d -> 'motives' -> i ->> (case when v_a then 'l0' else 'l1' end)) order by random())
    into v_heard from jsonb_array_elements_text(v_ids) e(i2), lateral (select i2::integer as i) q;
  return jsonb_build_object(
    'where', v_at ->> 'where',
    'seen', v_at ->> 'seen',
    'groups', v_groups,
    'think', replace(d -> 'opinions' ->> (case when v_a then 0 else 1 end), '{name}', d -> 'suspects' -> v_op ->> 'name'),
    'heard', v_heard);
end;
$$;

-- Co-op: lock in an accusation. When both locks are in and match, the case is judged; if they differ, both are told and unlocked.
-- Rival: each player accuses alone, with two tries. The first right answer wins; a miss is only a "not quite".
create or replace function public.os_accuse(p_match uuid, p_culprit integer, p_motive integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'os');
  s    jsonb := m.state;
  t    jsonb;
  pk   jsonb;
  v_me uuid := (select auth.uid());
  v_o  uuid;
  v_ca integer;
  v_ma integer;
  v_cok boolean;
  v_mok boolean;
  v_n  integer;
  v_done boolean;
  d    jsonb;
begin
  if p_culprit not between 0 and 8 or p_motive not between 0 and 8 then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  v_o := case when v_me = m.player_a then m.player_b else m.player_a end;
  select truth, picks into t, pk from public.os_secrets where match_id = p_match for update;
  select data into d from public.os_stories where id = (s ->> 'story')::integer;

  if coalesce(s ->> 'mode', 'coop') = 'rival' then
    v_n := coalesce((s -> 'tries' ->> v_me::text)::integer, 0);
    if v_n >= (s ->> 'max')::integer then raise exception 'no_tries' using errcode = 'P0001'; end if;
    v_cok := p_culprit = (t ->> 'k')::integer;
    v_mok := p_motive = (t ->> 'mk')::integer;
    s := s || jsonb_build_object('attempt', (s ->> 'attempt')::integer + 1,
                                 'tries', coalesce(s -> 'tries', '{}'::jsonb) || jsonb_build_object(v_me::text, v_n + 1),
                                 'last', jsonb_build_object('kind', case when v_cok and v_mok then 'solved' else 'miss' end, 'by', v_me));
    v_done := (v_cok and v_mok)
      or ((s -> 'tries' ->> v_me::text)::integer >= (s ->> 'max')::integer and coalesce((s -> 'tries' ->> v_o::text)::integer, 0) >= (s ->> 'max')::integer);
    if v_done then
      s := s || jsonb_build_object('phase', 'done', 'ok', v_cok and v_mok, 'reveal', jsonb_build_object(
        'culprit', (t ->> 'k')::integer, 'motive', (t ->> 'mk')::integer,
        'text', replace(replace(d ->> 'epilogue', '{culprit}', d -> 'suspects' -> (t ->> 'k')::integer ->> 'name'),
                        '{confession}', d -> 'motives' -> (t ->> 'mk')::integer ->> 'confession')));
      perform public.game_finish(p_match, case when v_cok and v_mok then v_me else null end, s);
    else
      perform public.gm_set(p_match, s);
    end if;
    return;
  end if;

  pk := pk || jsonb_build_object(v_me::text, jsonb_build_object('c', p_culprit, 'm', p_motive));
  s := jsonb_set(s, array['locked', v_me::text], 'true'::jsonb);
  if pk -> v_o::text is null then
    update public.os_secrets set picks = pk where match_id = p_match;
    perform public.gm_set(p_match, s || jsonb_build_object('last', jsonb_build_object('kind', 'lock', 'by', v_me)));
    return;
  end if;
  v_ca := (pk -> v_me::text ->> 'c')::integer;
  v_ma := (pk -> v_me::text ->> 'm')::integer;
  if v_ca <> (pk -> v_o::text ->> 'c')::integer or v_ma <> (pk -> v_o::text ->> 'm')::integer then
    update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
    perform public.gm_set(p_match, (s || jsonb_build_object('locked', '{}'::jsonb))
      || jsonb_build_object('last', jsonb_build_object('kind', 'disagree', 'picks', pk)));
    return;
  end if;
  v_cok := v_ca = (t ->> 'k')::integer;
  v_mok := v_ma = (t ->> 'mk')::integer;
  update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
  s := s || jsonb_build_object('attempt', (s ->> 'attempt')::integer + 1, 'locked', '{}'::jsonb,
                               'history', (s -> 'history') || jsonb_build_array(jsonb_build_object('c', v_ca, 'm', v_ma, 'cok', v_cok, 'mok', v_mok)),
                               'last', jsonb_build_object('kind', case when v_cok and v_mok then 'solved' else 'wrong' end));
  if (v_cok and v_mok) or (s ->> 'attempt')::integer >= (s ->> 'max')::integer then
    s := s || jsonb_build_object('phase', 'done', 'reveal', jsonb_build_object(
      'culprit', (t ->> 'k')::integer, 'motive', (t ->> 'mk')::integer,
      'text', replace(replace(d ->> 'epilogue', '{culprit}', d -> 'suspects' -> (t ->> 'k')::integer ->> 'name'),
                      '{confession}', d -> 'motives' -> (t ->> 'mk')::integer ->> 'confession')));
    perform public.coop_finish(p_match, s, v_cok and v_mok);
  else
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

revoke all on function public.os_create(uuid, uuid, uuid), public.os_view(uuid), public.os_accuse(uuid, integer, integer), public.os_set_mode(uuid, text) from public, anon, authenticated;
grant execute on function public.os_view(uuid), public.os_accuse(uuid, integer, integer), public.os_set_mode(uuid, text) to authenticated;
