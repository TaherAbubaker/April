-- April 0056 — The Land of Oddments (game 34, key od) and the Museum shelves for it and for The Long Road.
--   od  Five odd realms, ten encounters. Each of you secretly picks Brave, Clever or Silly; the server rolls.
--       Co-op: share six hearts, collect trinkets, earn one of four endings. Rival: whoever has the most glee wins.
-- What each encounter loves and hates lives in od_encounters and stays on the server until the round is revealed.
-- The story text is bundled with the app (src/features/arcade/oddments/encounters.json).

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 34 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.od_encounters (
  id    text primary key,
  realm integer not null check (realm between 0 and 4),
  loves text not null check (loves in ('brave', 'clever', 'silly')),
  hates text not null check (hates in ('brave', 'clever', 'silly') and hates <> loves)
);
alter table public.od_encounters enable row level security;
revoke all on public.od_encounters from public, anon, authenticated;
insert into public.od_encounters (id, realm, loves, hates) values
('o01', 0, 'brave', 'silly'),
('o02', 0, 'clever', 'brave'),
('o03', 0, 'silly', 'clever'),
('o04', 0, 'silly', 'brave'),
('o05', 1, 'clever', 'brave'),
('o06', 1, 'brave', 'clever'),
('o07', 1, 'clever', 'silly'),
('o08', 1, 'silly', 'brave'),
('o09', 2, 'brave', 'silly'),
('o10', 2, 'clever', 'brave'),
('o11', 2, 'silly', 'clever'),
('o12', 2, 'clever', 'silly'),
('o13', 3, 'brave', 'clever'),
('o14', 3, 'clever', 'brave'),
('o15', 3, 'silly', 'clever'),
('o16', 3, 'brave', 'silly'),
('o17', 4, 'clever', 'brave'),
('o18', 4, 'silly', 'clever'),
('o19', 4, 'brave', 'silly'),
('o20', 4, 'clever', 'brave');

create table public.od_votes (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  round    integer not null,
  uid      uuid not null,
  pick     text not null check (pick in ('brave', 'clever', 'silly')),
  primary key (match_id, round, uid)
);
alter table public.od_votes enable row level security;
revoke all on public.od_votes from public, anon, authenticated;

-- Museum: finished Long Road journeys and Land of Oddments quests.
create table public.lr_done (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  match_id  uuid not null unique,
  mode      text not null,
  ok        boolean not null,
  winner    uuid,
  turns     integer not null,
  gates     integer not null,
  hero_a    text,
  hero_b    text,
  made_at   timestamptz not null default now()
);
create table public.od_done (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  match_id  uuid not null unique,
  mode      text not null,
  ending    text not null,
  trinkets  integer not null,
  hearts    integer not null,
  winner    uuid,
  made_at   timestamptz not null default now()
);
alter table public.lr_done enable row level security;
alter table public.od_done enable row level security;
revoke all on public.lr_done, public.od_done from public, anon, authenticated;
grant select on public.lr_done, public.od_done to authenticated;
create policy lr_done_select on public.lr_done for select to authenticated using (public.is_room_member(room_id));
create policy od_done_select on public.od_done for select to authenticated using (public.is_room_member(room_id));

create or replace function public.lr_od_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  s jsonb := new.state;
  pa jsonb; pb jsonb;
begin
  if new.status <> 'finished' or old.status = 'finished' then return new; end if;
  -- A Museum record must never stop a game from finishing.
  begin
  if new.game = 'lr' then
    pa := s -> 'players' -> (new.player_a::text);
    pb := s -> 'players' -> (new.player_b::text);
    insert into public.lr_done (room_id, match_id, mode, ok, winner, turns, gates, hero_a, hero_b)
    values (new.room_id, new.id, coalesce(s ->> 'mode', 'coop'), coalesce((s ->> 'ok')::boolean, new.winner is not null), new.winner,
            coalesce((s ->> 'turn_n')::int, 0), greatest(coalesce((pa ->> 'gates')::int, 0), coalesce((pb ->> 'gates')::int, 0)), pa ->> 'cls', pb ->> 'cls')
    on conflict (match_id) do nothing;
  elsif new.game = 'od' then
    insert into public.od_done (room_id, match_id, mode, ending, trinkets, hearts, winner)
    values (new.room_id, new.id, coalesce(s ->> 'mode', 'coop'), coalesce(s ->> 'ending', 'unknown'),
            coalesce((s ->> 'trinket_count')::int, 0), coalesce((s ->> 'hearts')::int, 0), new.winner)
    on conflict (match_id) do nothing;
  end if;
  exception when others then null;
  end;
  return new;
end;
$$;
revoke all on function public.lr_od_record() from public, anon, authenticated;
create trigger game_matches_record_done after update on public.game_matches
  for each row execute function public.lr_od_record();

create or replace function public.od_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'od' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'od');
end;
$$;

create or replace function public.od_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_order jsonb := '[]'::jsonb; r integer; ids text[];
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  for r in 0..4 loop
    select array_agg(id) into ids from (select id from public.od_encounters where realm = r order by random() limit 2) q;
    v_order := v_order || to_jsonb(ids[1]) || to_jsonb(ids[2]);
  end loop;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'od', p_a, p_b, null, jsonb_build_object(
    'phase', 'pick', 'mode', 'coop', 'round', 1, 'order', v_order, 'hearts', 6, 'trinkets', '[]'::jsonb, 'trinket_count', 0,
    'glee', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'pts', jsonb_build_object(p_a::text, 0, p_b::text, 0),
    'tr', jsonb_build_object(p_a::text, 0, p_b::text, 0),
    'voted', jsonb_build_object(p_a::text, false, p_b::text, false), 'last', null))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.od_set_mode(p_match uuid, p_mode text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_mode not in ('coop', 'rival') then return; end if;
  update public.game_matches set state = jsonb_set(state, '{mode}', to_jsonb(p_mode)), seq = seq + 1, updated_at = now()
   where id = p_match and game = 'od' and status = 'active' and (state ->> 'round')::int = 1
     and not exists (select 1 from public.od_votes v where v.match_id = p_match);
end;
$$;

create or replace function public.od_pick(p_match uuid, p_pick text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.od_open(p_match);
  v_me uuid := (select auth.uid());
  v_ot uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; rd integer := (s ->> 'round')::int;
  enc public.od_encounters; pa text; pb text; ra integer; rb integer;
  tier_a text; tier_b text; ba integer; bb integer;
  coop boolean := s ->> 'mode' = 'coop';
  hearts integer := (s ->> 'hearts')::int; lost integer := 0;
  tra integer; trb integer; sa integer; sb integer; ending text; winner uuid;
  gl jsonb; pts jsonb; tr jsonb; w uuid;
begin
  if s ->> 'phase' <> 'pick' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if p_pick not in ('brave', 'clever', 'silly') then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  if exists (select 1 from public.od_votes where match_id = p_match and round = rd and uid = v_me) then raise exception 'already_picked' using errcode = 'P0001'; end if;
  insert into public.od_votes (match_id, round, uid, pick) values (p_match, rd, v_me, p_pick);
  s := jsonb_set(s, array['voted', v_me::text], 'true'::jsonb);
  if not exists (select 1 from public.od_votes where match_id = p_match and round = rd and uid = v_ot) then
    perform public.gm_set(p_match, s); return;
  end if;
  select * into enc from public.od_encounters where id = (s -> 'order') ->> (rd - 1);
  select pick into pa from public.od_votes where match_id = p_match and round = rd and uid = m.player_a;
  select pick into pb from public.od_votes where match_id = p_match and round = rd and uid = m.player_b;
  tra := case when coop then (s ->> 'trinket_count')::int else (s -> 'tr' ->> m.player_a::text)::int end;
  trb := case when coop then (s ->> 'trinket_count')::int else (s -> 'tr' ->> m.player_b::text)::int end;
  ba := case when pa = enc.loves then 2 when pa = enc.hates then -1 else 0 end + tra;
  bb := case when pb = enc.loves then 2 when pb = enc.hates then -1 else 0 end + trb;
  ra := 1 + floor(random() * 6)::int; rb := 1 + floor(random() * 6)::int;
  tier_a := case when ra + ba >= 5 then 'great' when ra + ba >= 3 then 'ok' else 'oops' end;
  tier_b := case when rb + bb >= 5 then 'great' when rb + bb >= 3 then 'ok' else 'oops' end;
  gl := s -> 'glee'; pts := s -> 'pts'; tr := s -> 'tr';
  sa := case tier_a when 'great' then 2 when 'ok' then 1 else 0 end;
  sb := case tier_b when 'great' then 2 when 'ok' then 1 else 0 end;
  gl := jsonb_set(gl, array[m.player_a::text], to_jsonb((gl ->> m.player_a::text)::int + sa));
  gl := jsonb_set(gl, array[m.player_b::text], to_jsonb((gl ->> m.player_b::text)::int + sb));
  pts := jsonb_set(pts, array[m.player_a::text], to_jsonb((pts ->> m.player_a::text)::int + sa));
  pts := jsonb_set(pts, array[m.player_b::text], to_jsonb((pts ->> m.player_b::text)::int + sb));
  if coop then lost := (tier_a = 'oops')::int + (tier_b = 'oops')::int; hearts := greatest(0, hearts - lost); end if;
  s := jsonb_set(s, '{glee}', gl); s := jsonb_set(s, '{hearts}', to_jsonb(hearts));
  s := jsonb_set(s, '{voted}', jsonb_build_object(m.player_a::text, false, m.player_b::text, false));
  s := jsonb_set(s, '{last}', jsonb_build_object('round', rd, 'enc', enc.id, 'loves', enc.loves, 'hates', enc.hates,
    'picks', jsonb_build_object(m.player_a::text, pa, m.player_b::text, pb),
    'rolls', jsonb_build_object(m.player_a::text, ra, m.player_b::text, rb),
    'tiers', jsonb_build_object(m.player_a::text, tier_a, m.player_b::text, tier_b), 'lost', lost));
  if rd % 2 = 0 then
    sa := (pts ->> m.player_a::text)::int; sb := (pts ->> m.player_b::text)::int;
    if coop and sa + sb >= 5 then
      s := jsonb_set(s, '{trinkets}', (s -> 'trinkets') || to_jsonb(rd / 2 - 1));
      s := jsonb_set(s, '{trinket_count}', to_jsonb((s ->> 'trinket_count')::int + 1));
    elsif not coop and sa <> sb then
      w := case when sa > sb then m.player_a else m.player_b end;
      tr := jsonb_set(tr, array[w::text], to_jsonb((tr ->> w::text)::int + 1));
      s := jsonb_set(s, '{tr}', tr);
    end if;
    pts := jsonb_build_object(m.player_a::text, 0, m.player_b::text, 0);
  end if;
  s := jsonb_set(s, '{pts}', pts);
  delete from public.od_votes where match_id = p_match and round = rd;
  if coop and hearts = 0 then
    s := jsonb_set(s, '{ending}', '"lost"');
    perform public.coop_finish(p_match, s, false); return;
  end if;
  if rd >= 10 then
    if coop then
      ending := case when (s ->> 'trinket_count')::int >= 5 then 'feast' when (s ->> 'trinket_count')::int >= 3 then 'hum' else 'wobble' end;
      s := jsonb_set(s, '{ending}', to_jsonb(ending));
      perform public.coop_finish(p_match, s, true);
    else
      sa := (gl ->> m.player_a::text)::int + 2 * (s -> 'tr' ->> m.player_a::text)::int;
      sb := (gl ->> m.player_b::text)::int + 2 * (s -> 'tr' ->> m.player_b::text)::int;
      winner := case when sa > sb then m.player_a when sb > sa then m.player_b else null end;
      s := jsonb_set(s, '{ending}', '"rival"');
      s := jsonb_set(s, '{score}', jsonb_build_object(m.player_a::text, sa, m.player_b::text, sb));
      perform public.game_finish(p_match, winner, s);
    end if;
    return;
  end if;
  s := jsonb_set(s, '{round}', to_jsonb(rd + 1));
  perform public.gm_set(p_match, s);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''lr'' then return public.lr_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''lr'' then return public.lr_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''od'' then return public.od_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''lr'', ''uno''', 'not in (''od'', ''lr'', ''uno''');
  if position('od_create' in v_def) = 0 or position('''od'', ''lr''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_game  text; v_mode  text; v_story text; v_diff  text; v_id uuid;
begin
  select payload ->> 'game', payload ->> 'mode', payload ->> 'story', payload ->> 'diff' into v_game, v_mode, v_story, v_diff
    from public.requests where id = p_request;
  v_id := public.game_accept_invite_base(p_request);
  if v_game = 'pl' and v_mode = 'april' then perform public.pl_set_mode(v_id, 'april');
  elsif v_game = 'os' and v_mode = 'rival' then perform public.os_set_mode(v_id, 'rival');
  elsif v_game = 'dg' and v_story is not null then perform public.dg_set_story(v_id, v_story);
  elsif v_game in ('tt', 'sd') then perform public.pz_setup(v_id, v_mode, v_diff);
  elsif v_game = 'lr' and v_mode is not null then perform public.lr_set_mode(v_id, v_mode);
  elsif v_game = 'od' and v_mode is not null then perform public.od_set_mode(v_id, v_mode);
  end if;
  return v_id;
end;
$$;

revoke all on function public.od_open(uuid), public.od_create(uuid, uuid, uuid), public.od_set_mode(uuid, text), public.od_pick(uuid, text),
  public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.od_pick(uuid, text), public.game_accept_invite(uuid) to authenticated;
