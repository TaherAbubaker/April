-- April 0062 — Bakery Wars (game 37, key bw): a small deck-building duel for two, in the spirit of Star Realms.
--
-- Each of you runs a bakery with a ten-card starter deck (flour and sugar). Every turn you draw five cards, spend the coins
-- on them to buy ingredients from a shared market, or use exact recipes from your hand to bake one of three customer
-- orders at the counter. Baked cards leave your deck for good, so you cannot just grow forever. One order each round is a
-- Lunch Rush worth +3. First to 25 points wins (the other still gets their turn); otherwise the leader after ten turns each.
--
-- Decks, hands and the market and order decks live in a table no client can read. You only ever see your own hand.
-- The shuffles are decided here, never in a browser.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp', 'st', 'bw'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 37 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.bw_secret (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  players  jsonb not null,   -- { <uid>: { deck: [...], hand: [...], discard: [...] } }
  mdeck    jsonb not null,   -- ingredient cards still to come into the market
  odeck    jsonb not null    -- orders still to come onto the counter
);
alter table public.bw_secret enable row level security;
revoke all on public.bw_secret from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- The cards
-- ---------------------------------------------------------------------------
create or replace function public.bw_ing()
returns jsonb language sql immutable set search_path = ''
as $$
  select '{"flour":{"coin":1,"cost":0},"sugar":{"coin":1,"cost":0},
           "butter":{"coin":1,"cost":2},"egg":{"coin":1,"cost":2},
           "cocoa":{"coin":1,"cost":3},"berries":{"coin":1,"cost":3},"almond":{"coin":1,"cost":3},
           "cream":{"coin":2,"cost":4},"honey":{"coin":2,"cost":4},"vanilla":{"coin":2,"cost":4}}'::jsonb
$$;

create or replace function public.bw_recipes()
returns jsonb language sql immutable set search_path = ''
as $$
  select '[
    {"k":"roll","pts":2,"need":["flour","butter"]},
    {"k":"cookie","pts":3,"need":["flour","sugar","butter"]},
    {"k":"pancakes","pts":4,"need":["flour","egg","butter"]},
    {"k":"sundae","pts":5,"need":["cream","berries","sugar"]},
    {"k":"biscotti","pts":5,"need":["flour","almond","egg","sugar"]},
    {"k":"tart","pts":6,"need":["flour","butter","berries","berries"]},
    {"k":"brownie","pts":6,"need":["flour","butter","cocoa","egg"]},
    {"k":"croissant","pts":6,"need":["flour","butter","butter","almond"]},
    {"k":"custard","pts":6,"need":["egg","cream","vanilla"]},
    {"k":"honeycake","pts":6,"need":["flour","egg","honey","sugar"]},
    {"k":"honeybar","pts":6,"need":["honey","almond","butter","flour"]},
    {"k":"berrycake","pts":7,"need":["flour","egg","berries","cream"]},
    {"k":"chococake","pts":8,"need":["flour","flour","egg","cocoa","sugar"]},
    {"k":"cocoapie","pts":8,"need":["flour","butter","cocoa","cream","sugar"]},
    {"k":"trifle","pts":9,"need":["egg","cream","vanilla","berries","sugar"]}
  ]'::jsonb
$$;
revoke all on function public.bw_ing(), public.bw_recipes() from public, anon, authenticated;

create or replace function public.bw_shuffle(a jsonb)
returns jsonb language sql volatile set search_path = ''
as $$ select coalesce(jsonb_agg(e.value order by random()), '[]'::jsonb) from jsonb_array_elements(a) as e $$;
revoke all on function public.bw_shuffle(jsonb) from public, anon, authenticated;

-- Draw n cards into a player's hand, shuffling the discard back in when the deck runs out.
create or replace function public.bw_draw(p jsonb, n integer)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare v_deck jsonb := p -> 'deck'; v_hand jsonb := p -> 'hand'; v_disc jsonb := p -> 'discard'; i integer;
begin
  for i in 1 .. n loop
    if jsonb_array_length(v_deck) = 0 then
      if jsonb_array_length(v_disc) = 0 then exit; end if;
      v_deck := public.bw_shuffle(v_disc);
      v_disc := '[]'::jsonb;
    end if;
    v_hand := v_hand || jsonb_build_array(v_deck -> 0);
    v_deck := v_deck - 0;
  end loop;
  return jsonb_build_object('deck', v_deck, 'hand', v_hand, 'discard', v_disc);
end;
$$;
revoke all on function public.bw_draw(jsonb, integer) from public, anon, authenticated;

create or replace function public.bw_coins(hand jsonb)
returns integer language sql immutable set search_path = ''
as $$ select coalesce(sum((public.bw_ing() -> (e.value #>> '{}') ->> 'coin')::int), 0)::int from jsonb_array_elements(hand) as e $$;
revoke all on function public.bw_coins(jsonb) from public, anon, authenticated;

-- Public counts of every deck, hand and discard.
create or replace function public.bw_counts(s jsonb, players jsonb)
returns jsonb language sql immutable set search_path = ''
as $$
  select s || jsonb_build_object(
    'deck_n', (select jsonb_object_agg(e.key, jsonb_array_length(e.value -> 'deck')) from jsonb_each(players) as e),
    'hand_n', (select jsonb_object_agg(e.key, jsonb_array_length(e.value -> 'hand')) from jsonb_each(players) as e),
    'disc_n', (select jsonb_object_agg(e.key, jsonb_array_length(e.value -> 'discard')) from jsonb_each(players) as e));
$$;
revoke all on function public.bw_counts(jsonb, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Opening and dealing
-- ---------------------------------------------------------------------------
create or replace function public.bw_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'bw' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'bw');
end;
$$;

create or replace function public.bw_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid; v_first uuid := case when random() < 0.5 then p_a else p_b end;
  v_start jsonb; v_pa jsonb; v_pb jsonb; v_players jsonb; v_mdeck jsonb; v_odeck jsonb; v_market jsonb := '[]'::jsonb; v_orders jsonb := '[]'::jsonb;
  v_rec jsonb := public.bw_recipes(); i integer; s jsonb;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  v_start := public.bw_shuffle((select jsonb_agg(c) from (select 'flour' as c from generate_series(1, 7) union all select 'sugar' from generate_series(1, 3)) x));
  v_pa := public.bw_draw(jsonb_build_object('deck', v_start, 'hand', '[]'::jsonb, 'discard', '[]'::jsonb), 5);
  v_start := public.bw_shuffle((select jsonb_agg(c) from (select 'flour' as c from generate_series(1, 7) union all select 'sugar' from generate_series(1, 3)) x));
  v_pb := public.bw_draw(jsonb_build_object('deck', v_start, 'hand', '[]'::jsonb, 'discard', '[]'::jsonb), 5);
  v_players := jsonb_build_object(p_a::text, v_pa, p_b::text, v_pb);

  v_mdeck := public.bw_shuffle((
    select jsonb_agg(c) from (
      select k as c from unnest(array['butter', 'egg', 'cocoa', 'berries', 'almond']) as k cross join generate_series(1, 4)
      union all
      select k from unnest(array['cream', 'honey', 'vanilla']) as k cross join generate_series(1, 3)
    ) x));
  for i in 0 .. 4 loop v_market := v_market || jsonb_build_array(v_mdeck -> i); end loop;
  v_mdeck := (select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) from jsonb_array_elements(v_mdeck) with ordinality as e(value, ord) where e.ord > 5);

  v_odeck := public.bw_shuffle((select jsonb_agg(to_jsonb(r.value ->> 'k')) from jsonb_array_elements(v_rec) as r));
  for i in 0 .. 2 loop
    v_orders := v_orders || jsonb_build_array((select r.value from jsonb_array_elements(v_rec) as r where r.value ->> 'k' = v_odeck ->> i));
  end loop;
  v_odeck := (select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) from jsonb_array_elements(v_odeck) with ordinality as e(value, ord) where e.ord > 3);

  s := jsonb_build_object(
    'phase', 'play', 'target', 25, 'n', 0, 'round', 1, 'first', v_first, 'closing', false, 'spent', 0,
    'left', jsonb_build_object(p_a::text, 10, p_b::text, 10),
    'score', jsonb_build_object(p_a::text, 0, p_b::text, 0),
    'baked', jsonb_build_object(p_a::text, 0, p_b::text, 0),
    'market', v_market, 'market_n', jsonb_array_length(v_mdeck),
    'orders', v_orders, 'orders_n', jsonb_array_length(v_odeck),
    'rush', floor(random() * 3)::int,
    'ing', public.bw_ing(), 'last', null);
  s := public.bw_counts(s, v_players);
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'bw', p_a, p_b, v_first, s) returning id into v_id;
  insert into public.bw_secret (match_id, players, mdeck, odeck) values (v_id, v_players, v_mdeck, v_odeck);
  return v_id;
end;
$$;

-- Your own hand, and nobody else's.
create or replace function public.bw_view(p_match uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'bw';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return (select players -> (v_me::text) -> 'hand' from public.bw_secret where match_id = p_match);
end;
$$;

-- ---------------------------------------------------------------------------
-- Moves
-- ---------------------------------------------------------------------------
create or replace function public.bw_buy(p_match uuid, p_slot integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.bw_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.bw_secret; v_key text; v_cost integer; v_mine jsonb; v_next jsonb;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_slot is null or p_slot < 0 or p_slot > 4 or jsonb_typeof(s -> 'market' -> p_slot) is distinct from 'string' then
    raise exception 'bad_slot' using errcode = 'P0001';
  end if;
  select * into sec from public.bw_secret where match_id = p_match for update;
  v_key := s -> 'market' ->> p_slot;
  v_cost := (public.bw_ing() -> v_key ->> 'cost')::int;
  v_mine := sec.players -> (v_me::text);
  if v_cost > public.bw_coins(v_mine -> 'hand') - (s ->> 'spent')::int then raise exception 'cant_afford' using errcode = 'P0001'; end if;

  v_mine := jsonb_set(v_mine, '{discard}', (v_mine -> 'discard') || to_jsonb(v_key));
  if jsonb_array_length(sec.mdeck) > 0 then
    v_next := sec.mdeck -> 0;
    sec.mdeck := sec.mdeck - 0;
  else
    v_next := 'null'::jsonb;
  end if;
  s := jsonb_set(s, array['market', p_slot::text], v_next);
  s := jsonb_set(s, '{market_n}', to_jsonb(jsonb_array_length(sec.mdeck)));
  s := jsonb_set(s, '{spent}', to_jsonb((s ->> 'spent')::int + v_cost));
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'buy', 'card', v_key, 'n', (s ->> 'n')::int));
  update public.bw_secret set players = jsonb_set(sec.players, array[v_me::text], v_mine), mdeck = sec.mdeck where match_id = p_match;
  s := public.bw_counts(s, jsonb_set(sec.players, array[v_me::text], v_mine));
  perform public.gm_set(p_match, s);
end;
$$;

create or replace function public.bw_bake(p_match uuid, p_slot integer, p_cards integer[])
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.bw_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.bw_secret; v_mine jsonb; v_hand jsonb; v_order jsonb; v_need text[]; v_got text[]; i integer; v_idx integer;
  v_pts integer; v_new jsonb; v_remaining jsonb := '[]'::jsonb; v_score integer;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_slot is null or p_slot < 0 or p_slot > 2 or jsonb_typeof(s -> 'orders' -> p_slot) is distinct from 'object' then
    raise exception 'bad_slot' using errcode = 'P0001';
  end if;
  if p_cards is null or array_length(p_cards, 1) is null then raise exception 'bad_recipe' using errcode = 'P0001'; end if;
  select * into sec from public.bw_secret where match_id = p_match for update;
  v_mine := sec.players -> (v_me::text); v_hand := v_mine -> 'hand';
  v_order := s -> 'orders' -> p_slot;

  -- the chosen cards must be distinct cards in your hand, and exactly the recipe
  if (select count(distinct x) from unnest(p_cards) as x) <> array_length(p_cards, 1) then raise exception 'bad_recipe' using errcode = 'P0001'; end if;
  v_got := '{}';
  foreach v_idx in array p_cards loop
    if v_idx < 0 or v_idx >= jsonb_array_length(v_hand) then raise exception 'bad_recipe' using errcode = 'P0001'; end if;
    v_got := v_got || (v_hand ->> v_idx);
  end loop;
  select array_agg(e.value #>> '{}' order by e.value #>> '{}') into v_need from jsonb_array_elements(v_order -> 'need') as e;
  if (select array_agg(x order by x) from unnest(v_got) as x) is distinct from v_need then raise exception 'bad_recipe' using errcode = 'P0001'; end if;

  -- what is left must still cover the coins you have already spent this turn
  for i in 0 .. jsonb_array_length(v_hand) - 1 loop
    if not (i = any (p_cards)) then v_remaining := v_remaining || jsonb_build_array(v_hand -> i); end if;
  end loop;
  if public.bw_coins(v_remaining) < (s ->> 'spent')::int then raise exception 'need_coins' using errcode = 'P0001'; end if;

  v_pts := (v_order ->> 'pts')::int + case when (s ->> 'rush')::int = p_slot then 3 else 0 end;
  v_mine := jsonb_set(v_mine, '{hand}', v_remaining);
  if jsonb_array_length(sec.odeck) > 0 then
    v_new := (select r.value from jsonb_array_elements(public.bw_recipes()) as r where r.value ->> 'k' = sec.odeck ->> 0);
    sec.odeck := sec.odeck - 0;
  else
    v_new := 'null'::jsonb;
  end if;
  s := jsonb_set(s, array['orders', p_slot::text], v_new);
  s := jsonb_set(s, '{orders_n}', to_jsonb(jsonb_array_length(sec.odeck)));
  if (s ->> 'rush')::int = p_slot then s := jsonb_set(s, '{rush}', 'null'::jsonb); end if;
  v_score := (s -> 'score' ->> v_me::text)::int + v_pts;
  s := jsonb_set(s, array['score', v_me::text], to_jsonb(v_score));
  s := jsonb_set(s, array['baked', v_me::text], to_jsonb((s -> 'baked' ->> v_me::text)::int + 1));
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'bake', 'order', v_order ->> 'k', 'pts', v_pts, 'rush', (s ->> 'rush') is null and (m.state ->> 'rush')::int = p_slot, 'n', (s ->> 'n')::int));
  if v_score >= (s ->> 'target')::int then s := jsonb_set(s, '{closing}', 'true'::jsonb); end if;
  update public.bw_secret set players = jsonb_set(sec.players, array[v_me::text], v_mine), odeck = sec.odeck where match_id = p_match;
  s := public.bw_counts(s, jsonb_set(sec.players, array[v_me::text], v_mine));
  perform public.gm_set(p_match, s);
end;
$$;

create or replace function public.bw_end(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.bw_open(p_match);
  v_me uuid := (select auth.uid());
  v_ot uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; sec public.bw_secret; v_mine jsonb; v_sa integer; v_sb integer; v_winner uuid; v_round_done boolean; v_open jsonb; v_slots integer[] := '{}'; i integer;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into sec from public.bw_secret where match_id = p_match for update;
  v_mine := sec.players -> (v_me::text);
  -- the hand goes to the discard pile, then a fresh five
  v_mine := jsonb_set(v_mine, '{discard}', (v_mine -> 'discard') || (v_mine -> 'hand'));
  v_mine := jsonb_set(v_mine, '{hand}', '[]'::jsonb);
  v_mine := public.bw_draw(v_mine, 5);
  update public.bw_secret set players = jsonb_set(sec.players, array[v_me::text], v_mine) where match_id = p_match;

  s := jsonb_set(s, array['left', v_me::text], to_jsonb((s -> 'left' ->> v_me::text)::int - 1));
  s := jsonb_set(s, '{n}', to_jsonb((s ->> 'n')::int + 1));
  s := jsonb_set(s, '{spent}', '0'::jsonb);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'end', 'n', (s ->> 'n')::int));
  s := public.bw_counts(s, jsonb_set(sec.players, array[v_me::text], v_mine));
  v_round_done := v_me is distinct from (s ->> 'first')::uuid;

  if v_round_done then
    s := jsonb_set(s, '{round}', to_jsonb((s ->> 'round')::int + 1));
    -- a new Lunch Rush: one of the orders still on the counter
    for i in 0 .. 2 loop
      if jsonb_typeof(s -> 'orders' -> i) = 'object' then v_slots := v_slots || i; end if;
    end loop;
    s := jsonb_set(s, '{rush}', case when array_length(v_slots, 1) is null then 'null'::jsonb else to_jsonb(v_slots[1 + floor(random() * array_length(v_slots, 1))::int]) end);
  end if;

  -- the game ends when the round that reached the target is complete, or when nobody has turns left
  if (v_round_done and (s ->> 'closing')::boolean) or ((s -> 'left' ->> v_me::text)::int = 0 and (s -> 'left' ->> v_ot::text)::int = 0) then
    v_sa := (s -> 'score' ->> m.player_a::text)::int; v_sb := (s -> 'score' ->> m.player_b::text)::int;
    v_winner := case when v_sa > v_sb then m.player_a when v_sb > v_sa then m.player_b else null end;
    s := jsonb_set(s, '{phase}', '"done"');
    perform public.game_finish(p_match, v_winner, s);
    return;
  end if;
  perform public.gm_set_turn(p_match, s, v_ot);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''st'' then return public.st_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''st'' then return public.st_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''bw'' then return public.bw_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''st'', ''kp''', 'not in (''bw'', ''st'', ''kp''');
  if position('bw_create' in v_def) = 0 or position('''bw'', ''st''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.bw_open(uuid), public.bw_create(uuid, uuid, uuid), public.bw_view(uuid), public.bw_buy(uuid, integer),
  public.bw_bake(uuid, integer, integer[]), public.bw_end(uuid) from public, anon, authenticated;
grant execute on function public.bw_view(uuid), public.bw_buy(uuid, integer), public.bw_bake(uuid, integer, integer[]), public.bw_end(uuid) to authenticated;
