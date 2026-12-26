-- April 0058 — Starlight (game 36, key st): a cooperative clue game for two, in the spirit of Hanabi.
-- You can see your partner's five stars but not your own. Spend lantern light to give clues, play stars in order to
-- build five constellations (sun, moon, rose, sea, leaf; 1 to 5), and avoid three storms. Score is the sum of the five
-- constellations, 25 at best; 15 or more counts as a win for both. The deck and both hands live in a table no client can read.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp', 'st'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 36 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.st_secret (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  deck     jsonb not null,
  hands    jsonb not null
);
alter table public.st_secret enable row level security;
revoke all on public.st_secret from public, anon, authenticated;

create table public.st_done (
  id       uuid primary key default gen_random_uuid(),
  room_id  uuid not null references public.shared_rooms (id) on delete cascade,
  match_id uuid not null unique,
  score    integer not null,
  storms   integer not null,
  made_at  timestamptz not null default now()
);
alter table public.st_done enable row level security;
revoke all on public.st_done from public, anon, authenticated;
grant select on public.st_done to authenticated;
create policy st_done_select on public.st_done for select to authenticated using (public.is_room_member(room_id));

create or replace function public.st_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.game <> 'st' or new.status <> 'finished' or old.status = 'finished' then return new; end if;
  begin
    insert into public.st_done (room_id, match_id, score, storms)
    values (new.room_id, new.id, coalesce((new.state ->> 'score')::int, 0), coalesce((new.state ->> 'storms')::int, 0))
    on conflict (match_id) do nothing;
  exception when others then null;
  end;
  return new;
end;
$$;
revoke all on function public.st_record() from public, anon, authenticated;
create trigger game_matches_st_record after update on public.game_matches
  for each row execute function public.st_record();

create or replace function public.st_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'st' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'st');
end;
$$;

create or replace function public.st_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid; v_deck jsonb; v_ha jsonb := '[]'::jsonb; v_hb jsonb := '[]'::jsonb; i integer; blank jsonb := '{"c":null,"n":null,"nc":[],"nn":[]}'::jsonb;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  select jsonb_agg(jsonb_build_object('c', c, 'n', n) order by random()) into v_deck
    from unnest(array['sun', 'moon', 'rose', 'sea', 'leaf']) as c
    cross join unnest(array[1, 1, 1, 2, 2, 3, 3, 4, 4, 5]) as n;
  for i in 0..4 loop
    v_ha := v_ha || (v_deck -> i);
    v_hb := v_hb || (v_deck -> (i + 5));
  end loop;
  v_deck := (select coalesce(jsonb_agg(e.value order by e.ord), '[]'::jsonb) from jsonb_array_elements(v_deck) with ordinality as e(value, ord) where e.ord > 10);
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'st', p_a, p_b, p_a, jsonb_build_object(
    'phase', 'play', 'tokens', 8, 'storms', 0, 'score', 0, 'deck_n', jsonb_array_length(v_deck), 'final', null,
    'piles', '{"sun":0,"moon":0,"rose":0,"sea":0,"leaf":0}'::jsonb, 'discard', '[]'::jsonb, 'last', null, 'n', 0,
    'known', jsonb_build_object(p_a::text, jsonb_build_array(blank, blank, blank, blank, blank), p_b::text, jsonb_build_array(blank, blank, blank, blank, blank))))
  returning id into v_id;
  insert into public.st_secret (match_id, deck, hands) values (v_id, v_deck, jsonb_build_object(p_a::text, v_ha, p_b::text, v_hb));
  return v_id;
end;
$$;

-- Only your partner's hand is ever returned.
create or replace function public.st_view(p_match uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); m public.game_matches; v_ot uuid;
begin
  select * into m from public.game_matches where id = p_match and game = 'st';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  v_ot := case when v_me = m.player_a then m.player_b else m.player_a end;
  return (select hands -> (v_ot::text) from public.st_secret where match_id = p_match);
end;
$$;

-- Finish when someone completes the sky, the third storm hits, or the final round is played out.
create or replace function public.st_check_end(p_match uuid, s jsonb)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare sc integer := (select coalesce(sum(value::int), 0) from jsonb_each_text(s -> 'piles'));
begin
  s := jsonb_set(s, '{score}', to_jsonb(sc));
  if sc = 25 then s := jsonb_set(s, '{ending}', '"perfect"');
  elsif (s ->> 'storms')::int >= 3 then s := jsonb_set(s, '{ending}', '"storms"');
  elsif jsonb_typeof(s -> 'final') = 'number' and (s ->> 'final')::int <= 0 then s := jsonb_set(s, '{ending}', '"deck"');
  else perform public.gm_set(p_match, s); return false; end if;
  perform public.coop_finish(p_match, s, sc >= 15);
  return true;
end;
$$;
revoke all on function public.st_check_end(uuid, jsonb) from public, anon, authenticated;

-- Shared by play and discard: remove the card from the hand, draw a replacement, tick the final round.
create or replace function public.st_replace(p_match uuid, s jsonb, v_me uuid, p_slot integer, p_card jsonb)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  sec public.st_secret; hand jsonb; v_deck jsonb; kn jsonb;
  blank jsonb := '{"c":null,"n":null,"nc":[],"nn":[]}'::jsonb;
begin
  select * into sec from public.st_secret where match_id = p_match for update;
  hand := sec.hands -> (v_me::text); v_deck := sec.deck; kn := s -> 'known' -> (v_me::text);
  hand := hand - p_slot; kn := kn - p_slot;
  if jsonb_array_length(v_deck) > 0 then
    hand := hand || (v_deck -> 0); kn := kn || blank; v_deck := v_deck - 0;
    if jsonb_array_length(v_deck) = 0 and jsonb_typeof(s -> 'final') <> 'number' then s := jsonb_set(s, '{final}', '2'); end if;
  end if;
  update public.st_secret set deck = v_deck, hands = jsonb_set(hands, array[v_me::text], hand) where match_id = p_match;
  s := jsonb_set(s, '{deck_n}', to_jsonb(jsonb_array_length(v_deck)));
  s := jsonb_set(s, array['known', v_me::text], kn);
  return s;
end;
$$;
revoke all on function public.st_replace(uuid, jsonb, uuid, integer, jsonb) from public, anon, authenticated;

create or replace function public.st_tick(s jsonb, p_fresh boolean) -- p_fresh: the final round was already running before this move
returns jsonb language sql immutable set search_path = ''
as $$
  select case when p_fresh and jsonb_typeof(s -> 'final') = 'number'
    then jsonb_set(s, '{final}', to_jsonb((s ->> 'final')::int - 1)) else s end
$$;
revoke all on function public.st_tick(jsonb, boolean) from public, anon, authenticated;

create or replace function public.st_next(p_match uuid, m public.game_matches, s jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  s := jsonb_set(s, '{n}', to_jsonb((s ->> 'n')::int + 1));
  if public.st_check_end(p_match, s) then return; end if;
  perform public.gm_set_turn(p_match, (select state from public.game_matches where id = p_match), case when v_me = m.player_a then m.player_b else m.player_a end);
end;
$$;
revoke all on function public.st_next(uuid, public.game_matches, jsonb) from public, anon, authenticated;

create or replace function public.st_clue(p_match uuid, p_kind text, p_value text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.st_open(p_match);
  v_me uuid := (select auth.uid());
  v_ot uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; sec public.st_secret; hand jsonb; kn jsonb; i integer; hit jsonb := '[]'::jsonb; card jsonb; k jsonb; fresh boolean;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if (s ->> 'tokens')::int < 1 then raise exception 'no_light' using errcode = 'P0001'; end if;
  if p_kind = 'color' then
    if p_value not in ('sun', 'moon', 'rose', 'sea', 'leaf') then raise exception 'bad_clue' using errcode = 'P0001'; end if;
  elsif p_kind = 'number' then
    if p_value not in ('1', '2', '3', '4', '5') then raise exception 'bad_clue' using errcode = 'P0001'; end if;
  else raise exception 'bad_clue' using errcode = 'P0001'; end if;
  select * into sec from public.st_secret where match_id = p_match;
  hand := sec.hands -> (v_ot::text); kn := s -> 'known' -> (v_ot::text);
  for i in 0..jsonb_array_length(hand) - 1 loop
    card := hand -> i; k := kn -> i;
    if (p_kind = 'color' and card ->> 'c' = p_value) or (p_kind = 'number' and card ->> 'n' = p_value) then
      hit := hit || to_jsonb(i);
      k := case when p_kind = 'color' then jsonb_set(k, '{c}', to_jsonb(p_value)) else jsonb_set(k, '{n}', to_jsonb(p_value::int)) end;
    else
      k := case when p_kind = 'color' then jsonb_set(k, '{nc}', (k -> 'nc') || to_jsonb(p_value))
                else jsonb_set(k, '{nn}', (k -> 'nn') || to_jsonb(p_value::int)) end;
    end if;
    kn := jsonb_set(kn, array[i::text], k);
  end loop;
  if jsonb_array_length(hit) = 0 then raise exception 'empty_clue' using errcode = 'P0001'; end if;
  s := jsonb_set(s, array['known', v_ot::text], kn);
  s := jsonb_set(s, '{tokens}', to_jsonb((s ->> 'tokens')::int - 1));
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'clue', 'what', case when p_kind = 'number' then to_jsonb(p_value::int) else to_jsonb(p_value) end, 'slots', hit, 'n', (s ->> 'n')::int));
  s := public.st_tick(s, jsonb_typeof(m.state -> 'final') = 'number');
  perform public.st_next(p_match, m, s);
end;
$$;

create or replace function public.st_play(p_match uuid, p_slot integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.st_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.st_secret; card jsonb; ok boolean; c text; n integer; fresh boolean;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  select * into sec from public.st_secret where match_id = p_match;
  if p_slot < 0 or p_slot >= jsonb_array_length(sec.hands -> (v_me::text)) then raise exception 'bad_slot' using errcode = 'P0001'; end if;
  card := sec.hands -> (v_me::text) -> p_slot;
  c := card ->> 'c'; n := (card ->> 'n')::int;
  ok := n = (s -> 'piles' ->> c)::int + 1;
  if ok then
    s := jsonb_set(s, array['piles', c], to_jsonb(n));
    if n = 5 and (s ->> 'tokens')::int < 8 then s := jsonb_set(s, '{tokens}', to_jsonb((s ->> 'tokens')::int + 1)); end if;
  else
    s := jsonb_set(s, '{storms}', to_jsonb((s ->> 'storms')::int + 1));
    s := jsonb_set(s, '{discard}', (s -> 'discard') || card);
  end if;
  fresh := jsonb_typeof(m.state -> 'final') = 'number';
  s := public.st_replace(p_match, s, v_me, p_slot, card);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'play', 'card', card, 'ok', ok, 'n', (s ->> 'n')::int));
  s := public.st_tick(s, fresh); -- the move that empties the deck starts the final round and does not tick it
  perform public.st_next(p_match, m, s);
end;
$$;

create or replace function public.st_discard(p_match uuid, p_slot integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.st_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; sec public.st_secret; card jsonb; fresh boolean;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if (s ->> 'tokens')::int >= 8 then raise exception 'light_full' using errcode = 'P0001'; end if;
  select * into sec from public.st_secret where match_id = p_match;
  if p_slot < 0 or p_slot >= jsonb_array_length(sec.hands -> (v_me::text)) then raise exception 'bad_slot' using errcode = 'P0001'; end if;
  card := sec.hands -> (v_me::text) -> p_slot;
  s := jsonb_set(s, '{discard}', (s -> 'discard') || card);
  s := jsonb_set(s, '{tokens}', to_jsonb((s ->> 'tokens')::int + 1));
  fresh := jsonb_typeof(m.state -> 'final') = 'number';
  s := public.st_replace(p_match, s, v_me, p_slot, card);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'discard', 'card', card, 'n', (s ->> 'n')::int));
  s := public.st_tick(s, fresh);
  perform public.st_next(p_match, m, s);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''kp'' then return public.kp_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''kp'' then return public.kp_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''st'' then return public.st_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''kp'', ''od''', 'not in (''st'', ''kp'', ''od''');
  if position('st_create' in v_def) = 0 or position('''st'', ''kp''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.st_open(uuid), public.st_create(uuid, uuid, uuid), public.st_view(uuid), public.st_clue(uuid, text, text),
  public.st_play(uuid, integer), public.st_discard(uuid, integer) from public, anon, authenticated;
grant execute on function public.st_view(uuid), public.st_clue(uuid, text, text), public.st_play(uuid, integer), public.st_discard(uuid, integer) to authenticated;
