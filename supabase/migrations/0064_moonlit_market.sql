-- April 0064 — Moonlit Market (game 39, key mm): a set-collecting trading duel for two, best of three nights.
--
-- A market of five cards is shared. On your turn you do exactly one thing: take one good, take all the moths, swap
-- cards with the market, or sell a set of one good for tokens. Selling more at once earns a bonus, and the first sellers
-- take the best tokens, so the price of a good drops as it sells. The night ends when three kinds of goods have sold out
-- (or the deck can no longer fill the market). Whoever earned more wins the night and a moon seal; two seals win the match.
-- The deck, both hands and the scores are held in a table no client can read.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp', 'st', 'bw', 'cb', 'mm'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 39 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.mm_secret (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  deck     jsonb not null,   -- cards still to come into the market
  hands    jsonb not null,   -- { <uid>: [goods...] } (moths go straight to the herd)
  scores   jsonb not null,   -- { <uid>: { pts, bonus, goods } } for this night
  bonus    jsonb not null    -- { "3": [...], "4": [...], "5": [...] } face-down bonus tokens
);
alter table public.mm_secret enable row level security;
revoke all on public.mm_secret from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- A fresh night
-- ---------------------------------------------------------------------------
create or replace function public.mm_deal(p_a uuid, p_b uuid)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  v_all jsonb; v_ha jsonb := '[]'::jsonb; v_hb jsonb := '[]'::jsonb; v_ma int := 0; v_mb int := 0; i int;
begin
  v_all := public.bw_shuffle((
    select jsonb_agg(g.k) from (
      select k from unnest(array['moonstone', 'pearl', 'amber']) as k cross join generate_series(1, 6)
      union all select 'silk' from generate_series(1, 8)
      union all select 'tea' from generate_series(1, 8)
      union all select 'herbs' from generate_series(1, 10)
      union all select 'moth' from generate_series(1, 8)) g));
  for i in 0 .. 4 loop
    if v_all ->> i = 'moth' then v_ma := v_ma + 1; else v_ha := v_ha || jsonb_build_array(v_all -> i); end if;
    if v_all ->> (i + 5) = 'moth' then v_mb := v_mb + 1; else v_hb := v_hb || jsonb_build_array(v_all -> (i + 5)); end if;
  end loop;
  return jsonb_build_object(
    'deck', (select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) from jsonb_array_elements(v_all) with ordinality as e(value, ord) where e.ord > 12),
    'hands', jsonb_build_object(p_a::text, v_ha, p_b::text, v_hb),
    'herd', jsonb_build_object(p_a::text, v_ma, p_b::text, v_mb),
    'market', jsonb_build_array('moth', 'moth', 'moth', v_all -> 10, v_all -> 11),
    'tokens', '{"moonstone":[8,8,6,6,5],"pearl":[7,7,6,6,5],"amber":[6,6,5,4,3,2,2],"silk":[5,3,3,2,2,1,1],"tea":[4,3,3,2,2,1,1],"herbs":[5,3,3,2,1,1,1,1]}'::jsonb,
    'bonus', jsonb_build_object('3', public.bw_shuffle('[1,1,2,2,2,3,3]'::jsonb), '4', public.bw_shuffle('[4,4,5,5,6,6]'::jsonb), '5', public.bw_shuffle('[8,8,9,10,10]'::jsonb)));
end;
$$;
revoke all on function public.mm_deal(uuid, uuid) from public, anon, authenticated;

create or replace function public.mm_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'mm' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'mm');
end;
$$;

create or replace function public.mm_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid; v_d jsonb := public.mm_deal(p_a, p_b); v_first uuid := case when random() < 0.5 then p_a else p_b end; s jsonb;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  s := jsonb_build_object('phase', 'play', 'round', 1, 'seals', jsonb_build_object(p_a::text, 0, p_b::text, 0), 'results', '[]'::jsonb,
    'market', v_d -> 'market', 'deck_n', jsonb_array_length(v_d -> 'deck'), 'tokens', v_d -> 'tokens', 'herd', v_d -> 'herd',
    'hand_n', jsonb_build_object(p_a::text, jsonb_array_length(v_d -> 'hands' -> p_a::text), p_b::text, jsonb_array_length(v_d -> 'hands' -> p_b::text)),
    'bonus_n', jsonb_build_object('3', 7, '4', 6, '5', 5), 'last', null, 'n', 0, 'first', v_first);
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state) values (p_room, 'mm', p_a, p_b, v_first, s) returning id into v_id;
  insert into public.mm_secret (match_id, deck, hands, scores, bonus)
  values (v_id, v_d -> 'deck', v_d -> 'hands', jsonb_build_object(p_a::text, '{"pts":0,"bonus":0,"goods":0}'::jsonb, p_b::text, '{"pts":0,"bonus":0,"goods":0}'::jsonb), v_d -> 'bonus');
  return v_id;
end;
$$;

-- Your own hand, and nobody else's.
create or replace function public.mm_view(p_match uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'mm';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return jsonb_build_object('hand', (select hands -> (v_me::text) from public.mm_secret where match_id = p_match),
                            'pts', (select scores -> (v_me::text) -> 'pts' from public.mm_secret where match_id = p_match));
end;
$$;

-- Fill one market slot from the deck. Returns the new deck; sets p_fail when the deck has run dry.
create or replace function public.mm_fill(p_deck jsonb, p_market jsonb, p_slot int)
returns jsonb language plpgsql immutable set search_path = ''
as $$
begin
  if jsonb_array_length(p_deck) = 0 then
    return jsonb_build_object('deck', p_deck, 'market', jsonb_set(p_market, array[p_slot::text], 'null'::jsonb), 'dry', true);
  end if;
  return jsonb_build_object('deck', p_deck - 0, 'market', jsonb_set(p_market, array[p_slot::text], p_deck -> 0), 'dry', false);
end;
$$;
revoke all on function public.mm_fill(jsonb, jsonb, int) from public, anon, authenticated;

-- End of a turn: write everything back, then close the night if it is over.
create or replace function public.mm_settle(p_match uuid, p_state jsonb, p_deck jsonb, p_hands jsonb, p_scores jsonb, p_bonus jsonb, p_dry boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches; s jsonb := p_state; v_me uuid; v_ot uuid; v_e int; v_over boolean; v_winner uuid; v_loser uuid;
  v_sc jsonb := p_scores; v_ha int; v_hb int; v_pa int; v_pb int; v_d jsonb; v_seals int;
begin
  select * into m from public.game_matches where id = p_match;
  v_me := m.turn; v_ot := case when v_me = m.player_a then m.player_b else m.player_a end;
  s := jsonb_set(s, '{deck_n}', to_jsonb(jsonb_array_length(p_deck)));
  s := jsonb_set(s, '{hand_n}', jsonb_build_object(m.player_a::text, jsonb_array_length(p_hands -> m.player_a::text), m.player_b::text, jsonb_array_length(p_hands -> m.player_b::text)));
  s := jsonb_set(s, '{bonus_n}', jsonb_build_object('3', jsonb_array_length(p_bonus -> '3'), '4', jsonb_array_length(p_bonus -> '4'), '5', jsonb_array_length(p_bonus -> '5')));
  s := jsonb_set(s, '{n}', to_jsonb((s ->> 'n')::int + 1));
  select count(*) into v_e from jsonb_each(s -> 'tokens') as t where jsonb_array_length(t.value) = 0;
  v_over := v_e >= 3 or p_dry;

  if not v_over then
    update public.mm_secret set deck = p_deck, hands = p_hands, scores = p_scores, bonus = p_bonus where match_id = p_match;
    perform public.gm_set_turn(p_match, s, v_ot);
    return;
  end if;

  -- the night is over: the bigger herd earns 5
  v_ha := (s -> 'herd' ->> m.player_a::text)::int; v_hb := (s -> 'herd' ->> m.player_b::text)::int;
  if v_ha > v_hb then v_sc := jsonb_set(v_sc, array[m.player_a::text, 'pts'], to_jsonb((v_sc -> m.player_a::text ->> 'pts')::int + 5));
  elsif v_hb > v_ha then v_sc := jsonb_set(v_sc, array[m.player_b::text, 'pts'], to_jsonb((v_sc -> m.player_b::text ->> 'pts')::int + 5)); end if;
  v_pa := (v_sc -> m.player_a::text ->> 'pts')::int; v_pb := (v_sc -> m.player_b::text ->> 'pts')::int;
  v_winner := case
    when v_pa > v_pb then m.player_a when v_pb > v_pa then m.player_b
    when (v_sc -> m.player_a::text ->> 'bonus')::int > (v_sc -> m.player_b::text ->> 'bonus')::int then m.player_a
    when (v_sc -> m.player_b::text ->> 'bonus')::int > (v_sc -> m.player_a::text ->> 'bonus')::int then m.player_b
    when (v_sc -> m.player_a::text ->> 'goods')::int > (v_sc -> m.player_b::text ->> 'goods')::int then m.player_a
    when (v_sc -> m.player_b::text ->> 'goods')::int > (v_sc -> m.player_a::text ->> 'goods')::int then m.player_b
    else v_ot end;
  v_loser := case when v_winner = m.player_a then m.player_b else m.player_a end;
  v_seals := (s -> 'seals' ->> v_winner::text)::int + 1;
  s := jsonb_set(s, array['seals', v_winner::text], to_jsonb(v_seals));
  s := jsonb_set(s, '{results}', (s -> 'results') || jsonb_build_array(jsonb_build_object('winner', v_winner,
    'pts', jsonb_build_object(m.player_a::text, v_pa, m.player_b::text, v_pb), 'herd', jsonb_build_object(m.player_a::text, v_ha, m.player_b::text, v_hb))));

  if v_seals >= 2 then
    s := jsonb_set(s, '{phase}', '"done"');
    update public.mm_secret set deck = p_deck, hands = p_hands, scores = v_sc, bonus = p_bonus where match_id = p_match;
    perform public.game_finish(p_match, v_winner, s);
    return;
  end if;

  v_d := public.mm_deal(m.player_a, m.player_b);
  s := s || jsonb_build_object('round', (s ->> 'round')::int + 1, 'market', v_d -> 'market', 'deck_n', jsonb_array_length(v_d -> 'deck'), 'tokens', v_d -> 'tokens', 'herd', v_d -> 'herd',
    'hand_n', jsonb_build_object(m.player_a::text, jsonb_array_length(v_d -> 'hands' -> m.player_a::text), m.player_b::text, jsonb_array_length(v_d -> 'hands' -> m.player_b::text)),
    'bonus_n', jsonb_build_object('3', 7, '4', 6, '5', 5), 'last', jsonb_build_object('kind', 'night', 'by', v_winner));
  update public.mm_secret set deck = v_d -> 'deck', hands = v_d -> 'hands', bonus = v_d -> 'bonus',
    scores = jsonb_build_object(m.player_a::text, '{"pts":0,"bonus":0,"goods":0}'::jsonb, m.player_b::text, '{"pts":0,"bonus":0,"goods":0}'::jsonb) where match_id = p_match;
  perform public.gm_set_turn(p_match, s, v_loser);
end;
$$;
revoke all on function public.mm_settle(uuid, jsonb, jsonb, jsonb, jsonb, jsonb, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The four things you can do
-- ---------------------------------------------------------------------------
create or replace function public.mm_take(p_match uuid, p_slot integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.mm_open(p_match); v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.mm_secret; v_card text; v_f jsonb; v_hand jsonb;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_slot is null or p_slot < 0 or p_slot > 4 or jsonb_typeof(s -> 'market' -> p_slot) is distinct from 'string' then raise exception 'bad_slot' using errcode = 'P0001'; end if;
  v_card := s -> 'market' ->> p_slot;
  if v_card = 'moth' then raise exception 'take_moths' using errcode = 'P0001'; end if;
  select * into sec from public.mm_secret where match_id = p_match for update;
  v_hand := sec.hands -> (v_me::text);
  if jsonb_array_length(v_hand) >= 7 then raise exception 'hand_full' using errcode = 'P0001'; end if;
  v_f := public.mm_fill(sec.deck, s -> 'market', p_slot);
  s := jsonb_set(s, '{market}', v_f -> 'market');
  s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'take', 'by', v_me, 'good', v_card));
  perform public.mm_settle(p_match, s, v_f -> 'deck', jsonb_set(sec.hands, array[v_me::text], v_hand || to_jsonb(v_card)), sec.scores, sec.bonus, (v_f ->> 'dry')::boolean);
end;
$$;

create or replace function public.mm_moths(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.mm_open(p_match); v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.mm_secret; v_n int := 0; v_deck jsonb; v_mk jsonb; v_f jsonb; v_dry boolean := false; i int;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into sec from public.mm_secret where match_id = p_match for update;
  v_deck := sec.deck; v_mk := s -> 'market';
  for i in 0 .. 4 loop
    if v_mk ->> i = 'moth' then
      v_n := v_n + 1;
      v_f := public.mm_fill(v_deck, v_mk, i);
      v_deck := v_f -> 'deck'; v_mk := v_f -> 'market'; v_dry := v_dry or (v_f ->> 'dry')::boolean;
    end if;
  end loop;
  if v_n = 0 then raise exception 'no_moths' using errcode = 'P0001'; end if;
  s := jsonb_set(s, '{market}', v_mk);
  s := jsonb_set(s, array['herd', v_me::text], to_jsonb((s -> 'herd' ->> v_me::text)::int + v_n));
  s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'moths', 'by', v_me, 'n', v_n));
  perform public.mm_settle(p_match, s, v_deck, sec.hands, sec.scores, sec.bonus, v_dry);
end;
$$;

-- Give p_give (goods from your hand, or 'moth' from your herd) for market goods in p_slots. Same number each way, at least two.
create or replace function public.mm_swap(p_match uuid, p_give jsonb, p_slots integer[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.mm_open(p_match); v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.mm_secret; v_hand jsonb; v_mk jsonb; v_slot int; v_take text[] := '{}'; v_g text; v_gives text[] := '{}'; v_moths int := 0; v_rest jsonb; v_pos int; v_k int; v_i int;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_give) is distinct from 'array' or p_slots is null or jsonb_array_length(p_give) <> array_length(p_slots, 1) or jsonb_array_length(p_give) < 2 or jsonb_array_length(p_give) > 5 then
    raise exception 'bad_swap' using errcode = 'P0001';
  end if;
  if (select count(distinct x) from unnest(p_slots) as x) <> array_length(p_slots, 1) then raise exception 'bad_swap' using errcode = 'P0001'; end if;
  select * into sec from public.mm_secret where match_id = p_match for update;
  v_hand := sec.hands -> (v_me::text); v_mk := s -> 'market';
  foreach v_slot in array p_slots loop
    if v_slot < 0 or v_slot > 4 or jsonb_typeof(v_mk -> v_slot) is distinct from 'string' or v_mk ->> v_slot = 'moth' then raise exception 'bad_swap' using errcode = 'P0001'; end if;
    v_take := v_take || (v_mk ->> v_slot);
  end loop;
  for v_g in select e.value #>> '{}' from jsonb_array_elements(p_give) as e loop
    if v_g = 'moth' then v_moths := v_moths + 1;
    elsif v_g = any (v_take) then raise exception 'bad_swap' using errcode = 'P0001';
    end if;
    v_gives := v_gives || v_g;
  end loop;
  if v_moths > (s -> 'herd' ->> v_me::text)::int then raise exception 'bad_swap' using errcode = 'P0001'; end if;
  -- the goods you give must all be in your hand
  v_rest := v_hand;
  foreach v_g in array v_gives loop
    if v_g = 'moth' then continue; end if;
    v_pos := null;
    for v_i in 0 .. jsonb_array_length(v_rest) - 1 loop
      if v_rest ->> v_i = v_g then v_pos := v_i; exit; end if;
    end loop;
    if v_pos is null then raise exception 'bad_swap' using errcode = 'P0001'; end if;
    v_rest := v_rest - v_pos;
  end loop;
  foreach v_g in array v_take loop v_rest := v_rest || to_jsonb(v_g); end loop;
  if jsonb_array_length(v_rest) > 7 then raise exception 'hand_full' using errcode = 'P0001'; end if;
  -- the market gets what you gave, in the slots you took from
  v_k := 0;
  foreach v_slot in array p_slots loop
    v_k := v_k + 1;
    v_mk := jsonb_set(v_mk, array[v_slot::text], to_jsonb(v_gives[v_k]));
  end loop;
  s := jsonb_set(s, '{market}', v_mk);
  s := jsonb_set(s, array['herd', v_me::text], to_jsonb((s -> 'herd' ->> v_me::text)::int - v_moths));
  s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'swap', 'by', v_me, 'n', array_length(p_slots, 1)));
  perform public.mm_settle(p_match, s, sec.deck, jsonb_set(sec.hands, array[v_me::text], v_rest), sec.scores, sec.bonus, false);
end;
$$;

create or replace function public.mm_sell(p_match uuid, p_good text, p_n integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.mm_open(p_match); v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.mm_secret; v_hand jsonb; v_rest jsonb := '[]'::jsonb; v_have int := 0; v_stack jsonb; v_pts int := 0; v_got int := 0; v_b jsonb; v_bk text; v_bonus int := 0; v_bn int := 0; v_sc jsonb; i int; e jsonb;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_good is null or p_n is null or p_n < 1 or not ((s -> 'tokens') ? p_good) then raise exception 'bad_sale' using errcode = 'P0001'; end if;
  if p_good in ('moonstone', 'pearl', 'amber') and p_n < 2 then raise exception 'sell_two' using errcode = 'P0001'; end if;
  select * into sec from public.mm_secret where match_id = p_match for update;
  v_hand := sec.hands -> (v_me::text);
  for e in select value from jsonb_array_elements(v_hand) loop
    if e #>> '{}' = p_good and v_have < p_n then v_have := v_have + 1; else v_rest := v_rest || jsonb_build_array(e); end if;
  end loop;
  if v_have < p_n then raise exception 'bad_sale' using errcode = 'P0001'; end if;
  v_stack := s -> 'tokens' -> p_good;
  for i in 1 .. p_n loop
    exit when jsonb_array_length(v_stack) = 0;
    v_pts := v_pts + (v_stack ->> 0)::int; v_got := v_got + 1; v_stack := v_stack - 0;
  end loop;
  s := jsonb_set(s, array['tokens', p_good], v_stack);
  v_b := sec.bonus;
  if p_n >= 3 then
    v_bk := least(p_n, 5)::text;
    if jsonb_array_length(v_b -> v_bk) > 0 then
      v_bonus := (v_b -> v_bk ->> 0)::int; v_bn := 1;
      v_b := jsonb_set(v_b, array[v_bk], (v_b -> v_bk) - 0);
    end if;
  end if;
  v_sc := sec.scores;
  v_sc := jsonb_set(v_sc, array[v_me::text], jsonb_build_object(
    'pts', (v_sc -> v_me::text ->> 'pts')::int + v_pts + v_bonus,
    'bonus', (v_sc -> v_me::text ->> 'bonus')::int + v_bn,
    'goods', (v_sc -> v_me::text ->> 'goods')::int + v_got));
  s := jsonb_set(s, '{last}', jsonb_build_object('kind', 'sell', 'by', v_me, 'good', p_good, 'n', p_n, 'bonus', v_bn = 1));
  perform public.mm_settle(p_match, s, sec.deck, jsonb_set(sec.hands, array[v_me::text], v_rest), v_sc, v_b, false);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''cb'' then return public.cb_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''cb'' then return public.cb_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''mm'' then return public.mm_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''cb'', ''bw'', ''st'', ''kp''', 'not in (''mm'', ''cb'', ''bw'', ''st'', ''kp''');
  if position('mm_create' in v_def) = 0 or position('''mm'', ''cb''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.mm_open(uuid), public.mm_create(uuid, uuid, uuid), public.mm_view(uuid), public.mm_take(uuid, integer), public.mm_moths(uuid),
  public.mm_swap(uuid, jsonb, integer[]), public.mm_sell(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.mm_view(uuid), public.mm_take(uuid, integer), public.mm_moths(uuid), public.mm_swap(uuid, jsonb, integer[]), public.mm_sell(uuid, text, integer) to authenticated;
