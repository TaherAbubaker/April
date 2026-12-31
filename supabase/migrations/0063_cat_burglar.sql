-- April 0063 — Cat Burglar (game 38, key cb): a co-op heist. Five vaults, five locks, one guard on the way back.
--
-- One of you is the Burglar and sees the vault (symbols, wires, lights). The other holds Lucky's Manual, which says how
-- each lock works. Neither of you can see the other's screen, so you have to talk. Roles swap after every lock.
-- A wrong try raises the alert, and so does time passing. A good lock cools it down a little. Ten alerts and the guard is back.
-- Every answer and every manual page lives in a table no client can read.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp', 'st', 'bw', 'cb'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 38 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.cb_secret (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  locks    jsonb not null   -- [ { kind, vault, manual, answer } x 5 ]
);
alter table public.cb_secret enable row level security;
revoke all on public.cb_secret from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The five locks of one heist
-- ---------------------------------------------------------------------------
create or replace function public.cb_gen()
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  v_syms text[] := array['moon', 'key', 'fish', 'bell', 'leaf', 'star'];
  v_digs int[]; v_tab jsonb; v_pick text[]; v_a1 jsonb;
  v_cols text[] := array['red', 'blue', 'yellow', 'green', 'white'];
  v_two text[]; v_wires text[]; v_cnt int := 0; v_lastA int := -1; v_a2 int; i int;
  v_perm int[]; v_seq int[]; v_a3 jsonb;
  v_masks int[]; v_set int; v_l0 int;
  v_msyms text[] := array['anchor', 'crown', 'ring', 'pearl']; v_ops text[] := array['add17', 'double', 'sub9', 'swap']; v_mtab jsonb; v_n int; v_ms text; v_op text; v_a5 int;
begin
  -- 1. symbols to digits
  v_digs := array(select d from generate_series(1, 9) as d order by random() limit 6);
  select jsonb_object_agg(v_syms[g.k], v_digs[g.k]) into v_tab from generate_series(1, 6) as g(k);
  v_pick := array(select s from unnest(v_syms) as s order by random() limit 3);
  select jsonb_agg((v_tab ->> p.s)::int order by p.o) into v_a1 from unnest(v_pick) with ordinality as p(s, o);

  -- 2. wires
  v_two := array(select c from unnest(v_cols) as c order by random() limit 2);
  v_wires := array(select v_cols[1 + floor(random() * 5)::int] from generate_series(1, 5));
  for i in 1 .. 5 loop
    if v_wires[i] = v_two[1] then v_cnt := v_cnt + 1; v_lastA := i - 1; end if;
  end loop;
  v_a2 := case when v_cnt > 1 then v_lastA when v_wires[5] = v_two[2] then 0 when v_cnt = 0 then 2 else 4 end;

  -- 3. colour flashes (0 red, 1 blue, 2 green, 3 yellow) to the button to press
  v_perm := array(select x from generate_series(0, 3) as x order by random());
  v_seq := array(select floor(random() * 4)::int from generate_series(1, 4));
  select jsonb_agg(v_perm[s + 1]) into v_a3 from unnest(v_seq) as s;

  -- 4. switches that flip lamps; all lamps must go dark
  v_masks := array(select 1 + floor(random() * 15)::int from generate_series(1, 4));
  loop
    v_set := 1 + floor(random() * 15)::int;
    v_l0 := 0;
    for i in 0 .. 3 loop
      if (v_set >> i) & 1 = 1 then v_l0 := v_l0 # v_masks[i + 1]; end if;
    end loop;
    exit when v_l0 <> 0;
  end loop;

  -- 5. a number and a symbol
  v_ops := array(select o from unnest(v_ops) as o order by random());
  select jsonb_object_agg(v_msyms[g.k], v_ops[g.k]) into v_mtab from generate_series(1, 4) as g(k);
  v_n := 10 + floor(random() * 80)::int;
  v_ms := v_msyms[1 + floor(random() * 4)::int];
  v_op := v_mtab ->> v_ms;
  v_a5 := case v_op when 'add17' then v_n + 17 when 'double' then v_n * 2 when 'sub9' then v_n - 9 else (v_n % 10) * 10 + v_n / 10 end;

  return jsonb_build_array(
    jsonb_build_object('kind', 'symbols', 'vault', jsonb_build_object('symbols', to_jsonb(v_pick)), 'manual', jsonb_build_object('table', v_tab), 'answer', v_a1),
    jsonb_build_object('kind', 'wires', 'vault', jsonb_build_object('wires', to_jsonb(v_wires)), 'manual', jsonb_build_object('a', v_two[1], 'b', v_two[2]), 'answer', to_jsonb(v_a2)),
    jsonb_build_object('kind', 'colors', 'vault', jsonb_build_object('seq', to_jsonb(v_seq)), 'manual', jsonb_build_object('map', to_jsonb(v_perm)), 'answer', v_a3),
    jsonb_build_object('kind', 'switches', 'vault', jsonb_build_object('lamps', jsonb_build_array(v_l0 & 1, (v_l0 >> 1) & 1, (v_l0 >> 2) & 1, (v_l0 >> 3) & 1)),
      'manual', jsonb_build_object('masks', to_jsonb(v_masks)), 'answer', jsonb_build_object('masks', to_jsonb(v_masks), 'lamps', v_l0)),
    jsonb_build_object('kind', 'math', 'vault', jsonb_build_object('n', v_n, 'sym', v_ms), 'manual', jsonb_build_object('table', v_mtab), 'answer', to_jsonb(v_a5))
  );
end;
$$;
revoke all on function public.cb_gen() from public, anon, authenticated;

-- Alert from time passing: one point every 150 seconds.
create or replace function public.cb_time(s jsonb)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare v_n int := floor((extract(epoch from now()) - (s ->> 'tick')::numeric) / 150)::int;
begin
  if v_n <= 0 then return s; end if;
  s := jsonb_set(s, '{alert}', to_jsonb(least((s ->> 'max')::int, (s ->> 'alert')::int + v_n)));
  return jsonb_set(s, '{tick}', to_jsonb((s ->> 'tick')::numeric + v_n * 150));
end;
$$;
revoke all on function public.cb_time(jsonb) from public, anon, authenticated;

create or replace function public.cb_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'cb' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'cb');
end;
$$;

create or replace function public.cb_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid; v_locks jsonb := public.cb_gen();
  v_names text[] := array(select n from unnest(array['The Museum Gallery', 'The Jeweller''s Back Room', 'The Bank of Pigeons', 'The Clocktower Safe', 'The Duke''s Cellar']) as n order by random());
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'cb', p_a, p_b, p_a, jsonb_build_object(
    'phase', 'play', 'lock', 0, 'cracked', 0, 'alert', 0, 'max', 10, 'tick', extract(epoch from now()),
    'kinds', (select jsonb_agg(l ->> 'kind') from jsonb_array_elements(v_locks) as l), 'names', to_jsonb(v_names),
    'burglar', case when random() < 0.5 then p_a else p_b end, 'last', null, 'n', 0))
  returning id into v_id;
  insert into public.cb_secret (match_id, locks) values (v_id, v_locks);
  return v_id;
end;
$$;

-- Your page: the vault if you are the Burglar, the Manual if you are not. Never both.
create or replace function public.cb_view(p_match uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); m public.game_matches; v_l jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'cb';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then return null; end if;
  select locks -> (m.state ->> 'lock')::int into v_l from public.cb_secret where match_id = p_match;
  if (m.state ->> 'burglar')::uuid = v_me then
    return jsonb_build_object('role', 'burglar', 'data', v_l -> 'vault');
  end if;
  return jsonb_build_object('role', 'manual', 'data', v_l -> 'manual');
end;
$$;

-- Apply the clock; ends the heist if the guard is back. Either of you may call it.
create or replace function public.cb_check(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare m public.game_matches := public.cb_open(p_match); s jsonb;
begin
  s := public.cb_time(m.state);
  if (s ->> 'alert')::int >= (s ->> 'max')::int then
    s := jsonb_set(jsonb_set(s, '{phase}', '"done"'), '{ending}', '"caught"');
    perform public.coop_finish(p_match, s, false);
  elsif s <> m.state then
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

create or replace function public.cb_try(p_match uuid, p_answer jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.cb_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; v_l jsonb; v_kind text; v_ok boolean := false; v_x int := 0; v_i int; v_sw int[]; v_len int;
begin
  if (s ->> 'burglar')::uuid is distinct from v_me then raise exception 'not_burglar' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_answer) is distinct from 'array' or jsonb_array_length(p_answer) > 8 then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  select locks -> (s ->> 'lock')::int into v_l from public.cb_secret where match_id = p_match;
  v_kind := v_l ->> 'kind';
  s := public.cb_time(s);

  if v_kind = 'switches' then
    -- the switches you flip, each 0 to 3 once; the lamps must all go dark
    for v_i in select (e.value #>> '{}')::int from jsonb_array_elements(p_answer) as e loop
      if v_i < 0 or v_i > 3 then raise exception 'bad_answer' using errcode = 'P0001'; end if;
      v_sw := v_sw || v_i;
    end loop;
    if v_sw is not null and (select count(distinct x) from unnest(v_sw) as x) <> array_length(v_sw, 1) then raise exception 'bad_answer' using errcode = 'P0001'; end if;
    v_x := (v_l -> 'answer' ->> 'lamps')::int;
    for v_i in select unnest(coalesce(v_sw, '{}')) loop
      v_x := v_x # ((v_l -> 'answer' -> 'masks' ->> v_i)::int);
    end loop;
    v_ok := v_x = 0;
  else
    v_ok := (v_l -> 'answer') = case when v_kind in ('wires', 'math') then p_answer -> 0 else p_answer end;
  end if;

  if v_ok then
    s := jsonb_set(s, '{cracked}', to_jsonb((s ->> 'cracked')::int + 1));
    s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'ok', 'lock', (s ->> 'lock')::int, 'by', v_me));
    if (s ->> 'cracked')::int >= 5 then
      s := jsonb_set(jsonb_set(s, '{phase}', '"done"'), '{ending}', '"clean"');
      perform public.coop_finish(p_match, s, true);
      return;
    end if;
    s := jsonb_set(s, '{lock}', to_jsonb((s ->> 'lock')::int + 1));
    s := jsonb_set(s, '{burglar}', to_jsonb(case when v_me = m.player_a then m.player_b else m.player_a end));
    s := jsonb_set(s, '{alert}', to_jsonb(greatest(0, (s ->> 'alert')::int - 2)));
  else
    s := jsonb_set(s, '{alert}', to_jsonb(least((s ->> 'max')::int, (s ->> 'alert')::int + 1)));
    s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'bad', 'lock', (s ->> 'lock')::int, 'by', v_me));
  end if;
  s := jsonb_set(s, '{n}', to_jsonb((s ->> 'n')::int + 1));
  if (s ->> 'alert')::int >= (s ->> 'max')::int then
    s := jsonb_set(jsonb_set(s, '{phase}', '"done"'), '{ending}', '"caught"');
    perform public.coop_finish(p_match, s, false);
    return;
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''bw'' then return public.bw_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''bw'' then return public.bw_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''cb'' then return public.cb_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''bw'', ''st'', ''kp''', 'not in (''cb'', ''bw'', ''st'', ''kp''');
  if position('cb_create' in v_def) = 0 or position('''cb'', ''bw''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.cb_open(uuid), public.cb_create(uuid, uuid, uuid), public.cb_view(uuid), public.cb_check(uuid),
  public.cb_try(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cb_view(uuid), public.cb_check(uuid), public.cb_try(uuid, jsonb) to authenticated;
