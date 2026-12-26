-- April 0055 — The Long Road (game 33, key lr): a fantasy journey board game for two.
-- Forty tiles in four regions, three gate bosses and the Ember Wyrm at the Keep. Every roll, draw and result is made on the server.
--   coop   both heroes walk the road; the Wyrm needs three hits between you; 100 turns before dusk.
--   rival  same road, first to land two hits on the Wyrm wins; Snare cards slow the other hero.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 33 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

-- Tiles: S start, m monster, l loot, c camp, e event, . road, G gate boss, K keep.
create or replace function public.lr_layout() returns text language sql immutable set search_path = ''
as $$ select 'Sm.lmemcmG.mlme.mcmGmlem.mlcmGmelmcmlm.K' $$;

create or replace function public.lr_monster(p_region integer, p_boss boolean)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare
  mons text[] := array['Moor Rat|2|2','Bog Goblin|3|2','Hedge Wolf|3|3','Thorn Spider|3|3','Barrow Wight|4|3','Briar Troll|4|4',
                       'Ash Hound|4|3','Cinder Knight|4|4','Fell Harpy|5|4','Ember Imp|4|4','Obsidian Golem|5|4','Wyrmling|5|5'];
  boss text[] := array['The Hollow Stag|4|4','The Briar Queen|4|4','The Cinder Lord|5|5','The Ember Wyrm|5|5'];
  t text[];
begin
  if p_boss then t := string_to_array(boss[p_region + 1], '|');
  else t := string_to_array(mons[p_region * 3 + 1 + floor(random() * 3)::int], '|'); end if;
  return jsonb_build_object('kind', 'fight', 'name', t[1], 'need', t[2]::int, 'dmg', t[3]::int, 'boss', p_boss);
end;
$$;

create or replace function public.lr_p(s jsonb, u uuid) returns jsonb language sql immutable set search_path = ''
as $$ select s -> 'players' -> (u::text) $$;
create or replace function public.lr_put(s jsonb, u uuid, p jsonb) returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_set(s, array['players', u::text], p) $$;

create or replace function public.lr_log(s jsonb, t text) returns jsonb language plpgsql immutable set search_path = ''
as $$
declare l jsonb := coalesce(s -> 'log', '[]'::jsonb) || to_jsonb(t);
begin
  if jsonb_array_length(l) > 6 then l := l - 0; end if;
  return jsonb_set(s, '{log}', l);
end;
$$;

create or replace function public.lr_cure(p jsonb, n integer) returns jsonb language sql immutable set search_path = ''
as $$ select p || jsonb_build_object('hp', least((p ->> 'max')::int, (p ->> 'hp')::int + n)) $$;

create or replace function public.lr_add_card(p jsonb, c text) returns jsonb language sql immutable set search_path = ''
as $$ select case when jsonb_array_length(p -> 'cards') >= 3
  then p || jsonb_build_object('gold', (p ->> 'gold')::int + 2)
  else p || jsonb_build_object('cards', (p -> 'cards') || to_jsonb(c)) end $$;

create or replace function public.lr_hurt(s jsonb, u uuid, n integer)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare p jsonb := public.lr_p(s, u); hp integer;
begin
  if (p ->> 'shield')::boolean then
    return public.lr_log(public.lr_put(s, u, p || '{"shield": false}'), 'The shield soaks the blow.');
  end if;
  hp := greatest(0, (p ->> 'hp')::int - n);
  if hp = 0 then
    p := p || jsonb_build_object('hp', 4, 'pos', (p ->> 'camp')::int, 'gold', (p ->> 'gold')::int / 2, 'sword', 0, 'boots', 0);
    return public.lr_log(public.lr_put(s, u, p), 'A hero falls and wakes at the last camp.');
  end if;
  return public.lr_put(s, u, p || jsonb_build_object('hp', hp));
end;
$$;

create or replace function public.lr_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'lr' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'lr');
end;
$$;

create or replace function public.lr_blank(p_cls text)
returns jsonb language sql immutable set search_path = ''
as $$ select jsonb_build_object('cls', p_cls, 'hp', 0, 'max', 0, 'gold', 0, 'pos', 0, 'camp', 0, 'gates', 0, 'cards', '[]'::jsonb,
  'sword', 0, 'boots', 0, 'shield', false, 'snare', false, 'gift', 0, 'wyrm', 0) $$;

create or replace function public.lr_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'lr', p_a, p_b, null, jsonb_build_object(
    'phase', 'class', 'mode', 'coop', 'turn_n', 0, 'boss_hp', 3, 'pending', null, 'log', '[]'::jsonb, 'last', null,
    'players', jsonb_build_object(p_a::text, public.lr_blank(null), p_b::text, public.lr_blank(null))))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.lr_set_mode(p_match uuid, p_mode text)
returns void language plpgsql security definer set search_path = ''
as $$
declare m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'lr' and status = 'active' for update;
  if not found or m.state ->> 'phase' <> 'class' or p_mode not in ('coop', 'rival') then return; end if;
  update public.game_matches set state = jsonb_set(state, '{mode}', to_jsonb(p_mode)), seq = seq + 1, updated_at = now() where id = p_match;
end;
$$;

create or replace function public.lr_class(p_match uuid, p_cls text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  v_pa uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; p jsonb; hp integer;
begin
  if s ->> 'phase' <> 'class' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if p_cls not in ('knight', 'ranger', 'mage', 'rogue') then raise exception 'bad_class' using errcode = 'P0001'; end if;
  if public.lr_p(s, v_pa) ->> 'cls' = p_cls then raise exception 'class_taken' using errcode = 'P0001'; end if;
  hp := case p_cls when 'knight' then 14 when 'ranger' then 11 when 'mage' then 10 else 11 end;
  p := public.lr_blank(p_cls) || jsonb_build_object('hp', hp, 'max', hp, 'gift', case when p_cls = 'mage' then 1 else 0 end);
  s := public.lr_put(s, v_me, p);
  if public.lr_p(s, v_pa) ->> 'cls' is not null then
    s := jsonb_set(s, '{phase}', '"roll"');
    s := public.lr_log(s, 'The road opens.');
    perform public.gm_set_turn(p_match, s, m.player_a);
  else
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

-- Hand the turn on; in co-op, dusk ends the story.
create or replace function public.lr_end(p_match uuid, m public.game_matches, s jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  s := jsonb_set(s, '{turn_n}', to_jsonb((s ->> 'turn_n')::int + 1));
  s := jsonb_set(s, '{pending}', 'null'::jsonb);
  s := jsonb_set(s, '{phase}', '"roll"');
  if s ->> 'mode' = 'coop' and (s ->> 'turn_n')::int >= 100 then
    perform public.coop_finish(p_match, public.lr_log(s, 'Dusk falls on the road.'), false);
    return;
  end if;
  perform public.gm_set_turn(p_match, s, case when v_me = m.player_a then m.player_b else m.player_a end);
end;
$$;

create or replace function public.lr_draw(s jsonb, u uuid)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare p jsonb := public.lr_p(s, u); r integer := 1 + floor(random() * 6)::int; c text;
begin
  if r <= 2 then c := 'potion'; elsif r = 3 then c := 'sword'; elsif r = 4 then c := 'shield'; elsif r = 5 then c := 'boots';
  elsif s ->> 'mode' = 'rival' then c := 'snare';
  else p := p || jsonb_build_object('gold', (p ->> 'gold')::int + 3); c := null; end if;
  if c is not null then p := public.lr_add_card(p, c); end if;
  return public.lr_log(public.lr_put(s, u, p), case when c is null then 'A pouch of coins.' else 'Found a ' || c || '.' end);
end;
$$;

-- Resolve the tile a hero stands on: sets s.pending for fights and events, or applies the effect at once.
create or replace function public.lr_land(s jsonb, u uuid)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare p jsonb := public.lr_p(s, u); pos integer := (p ->> 'pos')::int; k text := substr(public.lr_layout(), pos + 1, 1);
begin
  if k = 'm' then
    s := jsonb_set(s, '{pending}', public.lr_monster(pos / 10, false)); s := jsonb_set(s, '{phase}', '"pend"');
  elsif k in ('G', 'K') then
    s := jsonb_set(s, '{pending}', public.lr_monster(pos / 10, true)); s := jsonb_set(s, '{phase}', '"pend"');
  elsif k = 'l' then s := public.lr_draw(s, u);
  elsif k = 'c' then
    s := public.lr_put(s, u, p || jsonb_build_object('camp', pos));
    s := jsonb_set(s, '{pending}', '{"kind":"event","id":0}'::jsonb); s := jsonb_set(s, '{phase}', '"pend"');
  elsif k = 'e' then
    s := jsonb_set(s, '{pending}', jsonb_build_object('kind', 'event', 'id', 1 + floor(random() * 5)::int)); s := jsonb_set(s, '{phase}', '"pend"');
  elsif k = '.' then
    s := public.lr_put(s, u, p || jsonb_build_object('gold', (p ->> 'gold')::int + 1)); s := public.lr_log(s, 'A quiet stretch of road. +1 gold.');
  end if;
  return s;
end;
$$;

create or replace function public.lr_roll(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; p jsonb; r integer := 1 + floor(random() * 6)::int; mv integer; cap integer; k text; reg integer;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'roll' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  p := public.lr_p(s, v_me);
  reg := (p ->> 'pos')::int / 10;
  k := substr(public.lr_layout(), (p ->> 'pos')::int + 1, 1);
  if k in ('G', 'K') and (p ->> 'gates')::int <= reg then
    s := jsonb_set(s, '{pending}', public.lr_monster(reg, true)); s := jsonb_set(s, '{phase}', '"pend"');
    s := public.lr_log(s, 'The way is barred.');
    perform public.gm_set(p_match, s); return;
  end if;
  mv := r + case when p ->> 'cls' = 'ranger' then 1 else 0 end + (p ->> 'boots')::int;
  if (p ->> 'snare')::boolean then mv := (mv + 1) / 2; end if;
  cap := case when (p ->> 'gates')::int >= 3 then 39 else ((p ->> 'gates')::int + 1) * 10 - 1 end;
  p := p || jsonb_build_object('pos', least((p ->> 'pos')::int + mv, cap), 'boots', 0, 'snare', false);
  s := public.lr_put(s, v_me, p);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'move', 'roll', r, 'n', (s ->> 'turn_n')::int));
  s := public.lr_log(s, 'Rolled ' || r || ', walked ' || mv || '.');
  s := public.lr_land(s, v_me);
  if s -> 'pending' = 'null'::jsonb or s -> 'pending' is null then perform public.lr_end(p_match, m, s);
  else perform public.gm_set(p_match, s); end if;
end;
$$;

create or replace function public.lr_fight(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; p jsonb; pd jsonb; r integer; bonus integer; need integer; win boolean; rr boolean := false; n integer;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  pd := s -> 'pending';
  if s ->> 'phase' <> 'pend' or pd ->> 'kind' <> 'fight' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  p := public.lr_p(s, v_me); need := (pd ->> 'need')::int;
  bonus := case when p ->> 'cls' = 'knight' then 1 else 0 end + (p ->> 'sword')::int;
  r := 1 + floor(random() * 6)::int;
  win := r = 6 or (r <> 1 and r + bonus >= need);
  if not win and p ->> 'cls' = 'mage' and (p ->> 'gift')::int > 0 then
    p := p || jsonb_build_object('gift', 0); rr := true;
    r := 1 + floor(random() * 6)::int;
    win := r = 6 or (r <> 1 and r + bonus >= need);
  end if;
  p := p || jsonb_build_object('sword', 0);
  s := public.lr_put(s, v_me, p);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'fight', 'roll', r, 'win', win, 'reroll', rr, 'n', (s ->> 'turn_n')::int));
  if win then
    n := need + case when p ->> 'cls' = 'rogue' then 2 else 0 end;
    p := p || jsonb_build_object('gold', (p ->> 'gold')::int + n);
    if (pd ->> 'boss')::boolean then
      if (p ->> 'pos')::int = 39 then
        if s ->> 'mode' = 'coop' then
          s := jsonb_set(s, '{boss_hp}', to_jsonb((s ->> 'boss_hp')::int - 1));
          s := public.lr_put(s, v_me, p);
          if (s ->> 'boss_hp')::int <= 0 then
            perform public.coop_finish(p_match, public.lr_log(s, 'The Ember Wyrm falls.'), true); return;
          end if;
          s := public.lr_log(s, 'A hit on the Wyrm! ' || (s ->> 'boss_hp') || ' to go.');
        else
          p := p || jsonb_build_object('wyrm', (p ->> 'wyrm')::int + 1);
          s := public.lr_put(s, v_me, p);
          if (p ->> 'wyrm')::int >= 2 then
            perform public.game_finish(p_match, v_me, public.lr_log(s, 'The Ember Wyrm falls.')); return;
          end if;
          s := public.lr_log(s, 'A hit on the Wyrm! One more.');
        end if;
      else
        p := public.lr_cure(public.lr_add_card(p || jsonb_build_object('gates', (p ->> 'gates')::int + 1, 'gift', case when p ->> 'cls' = 'mage' then 1 else 0 end), 'potion'), 2);
        s := public.lr_put(s, v_me, p);
        s := public.lr_log(s, (pd ->> 'name') || ' is beaten. The gate opens.');
      end if;
    else
      s := public.lr_put(s, v_me, p);
      s := public.lr_log(s, (pd ->> 'name') || ' falls. +' || n || ' gold.');
    end if;
  else
    s := public.lr_log(s, (pd ->> 'name') || ' hits back for ' || (pd ->> 'dmg') || '.');
    s := public.lr_hurt(s, v_me, (pd ->> 'dmg')::int);
  end if;
  perform public.lr_end(p_match, m, s);
end;
$$;

create or replace function public.lr_flee(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; p jsonb; r integer := 1 + floor(random() * 6)::int;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'pend' or s -> 'pending' ->> 'kind' <> 'fight' or (s -> 'pending' ->> 'boss')::boolean then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  p := public.lr_p(s, v_me);
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'flee', 'roll', r, 'n', (s ->> 'turn_n')::int));
  if r >= 4 or p ->> 'cls' = 'rogue' then s := public.lr_log(s, 'Slipped away.');
  else s := public.lr_log(s, 'Caught while fleeing.'); s := public.lr_hurt(s, v_me, 1); end if;
  perform public.lr_end(p_match, m, s);
end;
$$;

create or replace function public.lr_move_bonus(s jsonb, u uuid, n integer)
returns jsonb language plpgsql immutable set search_path = ''
as $$
declare p jsonb := public.lr_p(s, u); cap integer := case when (p ->> 'gates')::int >= 3 then 39 else ((p ->> 'gates')::int + 1) * 10 - 1 end;
begin
  return public.lr_put(s, u, p || jsonb_build_object('pos', least((p ->> 'pos')::int + n, cap)));
end;
$$;

create or replace function public.lr_choose(p_match uuid, p_idx integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; p jsonb; id integer; r integer := 1 + floor(random() * 6)::int; txt text := 'You move on.';
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if s ->> 'phase' <> 'pend' or s -> 'pending' ->> 'kind' <> 'event' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if p_idx not in (0, 1) then raise exception 'bad_choice' using errcode = 'P0001'; end if;
  id := (s -> 'pending' ->> 'id')::int; p := public.lr_p(s, v_me);
  if id = 0 then
    if p_idx = 0 then s := public.lr_put(s, v_me, public.lr_cure(p, 4)); txt := 'You rest by the fire. +4 hearts.';
    else
      if (p ->> 'gold')::int < 4 then raise exception 'need_gold' using errcode = 'P0001'; end if;
      s := public.lr_put(s, v_me, public.lr_cure(public.lr_add_card(p || jsonb_build_object('gold', (p ->> 'gold')::int - 4), 'potion'), 2));
      txt := 'You buy a potion and rest. +2 hearts.';
    end if;
  elsif id = 1 and p_idx = 0 then
    if r >= 3 then s := public.lr_put(s, v_me, public.lr_cure(p, 3)); txt := 'The well is sweet. +3 hearts.';
    else s := public.lr_hurt(s, v_me, 2); txt := 'The water is foul. -2 hearts.'; end if;
  elsif id = 2 and p_idx = 0 then
    if (p ->> 'gold')::int < 5 then raise exception 'need_gold' using errcode = 'P0001'; end if;
    s := public.lr_put(s, v_me, public.lr_add_card(p || jsonb_build_object('gold', (p ->> 'gold')::int - 5), 'sword')); txt := 'You buy a sword.';
  elsif id = 3 then
    if p_idx = 0 then s := public.lr_move_bonus(s, v_me, 2); txt := 'The lantern leads you on. +2 steps.';
    else s := public.lr_put(s, v_me, p || jsonb_build_object('gold', (p ->> 'gold')::int + 2)); txt := 'You pocket a few coins. +2 gold.'; end if;
  elsif id = 4 then
    if p_idx = 1 then s := public.lr_put(s, v_me, public.lr_cure(p, 1)); txt := 'A quiet rest. +1 heart.';
    elsif r >= 5 then s := public.lr_put(s, v_me, public.lr_add_card(p, 'shield')); txt := 'The altar glows. A shield.';
    elsif r <= 2 then s := public.lr_hurt(s, v_me, 1); txt := 'The altar bites back. -1 heart.';
    else s := public.lr_put(s, v_me, p || jsonb_build_object('gold', (p ->> 'gold')::int + 2)); txt := 'A small offering returns. +2 gold.'; end if;
  elsif id = 5 then
    if p_idx = 0 then s := public.lr_move_bonus(s, v_me, 3); s := public.lr_hurt(s, v_me, 2); txt := 'The shortcut is rough. +3 steps, -2 hearts.';
    else s := public.lr_put(s, v_me, public.lr_cure(p, 1)); txt := 'The safe road. +1 heart.'; end if;
  end if;
  s := jsonb_set(s, '{last}', jsonb_build_object('by', v_me, 'kind', 'event', 'roll', r, 'n', (s ->> 'turn_n')::int));
  perform public.lr_end(p_match, m, public.lr_log(s, txt));
end;
$$;

create or replace function public.lr_take(p jsonb, c text) returns jsonb language plpgsql immutable set search_path = ''
as $$
declare out jsonb := '[]'::jsonb; done boolean := false; x jsonb;
begin
  for x in select * from jsonb_array_elements(p -> 'cards') loop
    if not done and x #>> '{}' = c then done := true; else out := out || x; end if;
  end loop;
  if not done then raise exception 'no_card' using errcode = 'P0001'; end if;
  return p || jsonb_build_object('cards', out);
end;
$$;

create or replace function public.lr_use(p_match uuid, p_card text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  v_ot uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; p jsonb;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if s ->> 'phase' not in ('roll', 'pend') then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  p := public.lr_take(public.lr_p(s, v_me), p_card);
  if p_card = 'potion' then p := public.lr_cure(p, 4);
  elsif p_card = 'sword' then p := p || '{"sword": 2}';
  elsif p_card = 'shield' then p := p || '{"shield": true}';
  elsif p_card = 'boots' then p := p || '{"boots": 2}';
  elsif p_card = 'snare' then
    if s ->> 'mode' <> 'rival' then raise exception 'no_card' using errcode = 'P0001'; end if;
    s := public.lr_put(s, v_ot, public.lr_p(s, v_ot) || '{"snare": true}');
  else raise exception 'no_card' using errcode = 'P0001'; end if;
  s := public.lr_put(s, v_me, p);
  perform public.gm_set(p_match, public.lr_log(s, 'Used a ' || p_card || '.'));
end;
$$;

create or replace function public.lr_give(p_match uuid, p_card text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.lr_open(p_match);
  v_me uuid := (select auth.uid());
  v_ot uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  s jsonb := m.state; q jsonb;
begin
  if s ->> 'mode' <> 'coop' then raise exception 'no_card' using errcode = 'P0001'; end if;
  if s ->> 'phase' = 'class' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  q := public.lr_p(s, v_ot);
  if jsonb_array_length(q -> 'cards') >= 3 then raise exception 'hand_full' using errcode = 'P0001'; end if;
  s := public.lr_put(s, v_me, public.lr_take(public.lr_p(s, v_me), p_card));
  s := public.lr_put(s, v_ot, public.lr_add_card(q, p_card));
  perform public.gm_set(p_match, public.lr_log(s, 'Passed a ' || p_card || ' to your partner.'));
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game in (''tt'', ''sd'') then return public.pz_create(r.room_id, r.from_user, v_uid, v_game); end if;',
    'if v_game in (''tt'', ''sd'') then return public.pz_create(r.room_id, r.from_user, v_uid, v_game); end if;' || chr(10) ||
    '  if v_game = ''lr'' then return public.lr_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''uno''', 'not in (''lr'', ''uno''');
  if position('lr_create' in v_def) = 0 or position('''lr'', ''uno''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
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
  end if;
  return v_id;
end;
$$;

revoke all on function public.lr_layout(), public.lr_monster(integer, boolean), public.lr_p(jsonb, uuid), public.lr_put(jsonb, uuid, jsonb),
  public.lr_log(jsonb, text), public.lr_cure(jsonb, integer), public.lr_add_card(jsonb, text), public.lr_hurt(jsonb, uuid, integer),
  public.lr_open(uuid), public.lr_blank(text), public.lr_create(uuid, uuid, uuid), public.lr_set_mode(uuid, text), public.lr_end(uuid, public.game_matches, jsonb),
  public.lr_draw(jsonb, uuid), public.lr_land(jsonb, uuid), public.lr_move_bonus(jsonb, uuid, integer), public.lr_take(jsonb, text),
  public.lr_class(uuid, text), public.lr_roll(uuid), public.lr_fight(uuid), public.lr_flee(uuid), public.lr_choose(uuid, integer),
  public.lr_use(uuid, text), public.lr_give(uuid, text), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.lr_class(uuid, text), public.lr_roll(uuid), public.lr_fight(uuid), public.lr_flee(uuid),
  public.lr_choose(uuid, integer), public.lr_use(uuid, text), public.lr_give(uuid, text), public.game_accept_invite(uuid) to authenticated;
