-- April 0027 — polish for the dice games and a deeper Forecast.
--
--   Snakes and Ladders  three boards (Garden, Jungle, Storm); the server picks one per match (state.map).
--   Bingo               a ball every 8 seconds, and you mark your own card: bg_mark, bg_view; a claim checks your marks.
--   Under the Cushion   5x4 = 20 hiding places, hot / warm / cool / cold by distance, winning needs 2 of 4 found.
--   Forecast            rebuilt: ten weathers, a pool of 200+ riddles, scenes, senses, critters, emoji, ciphers and thermometer sums,
--                       two attempts per case, shared umbrellas, a rainbow streak, and a live "lean" you can show your partner.

-- ---------------------------------------------------------------------------
-- Snakes and Ladders: three boards
-- ---------------------------------------------------------------------------
create or replace function public.sl_map(p_map integer)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case coalesce(p_map, 0)
    when 1 then '{"3":22,"8":30,"15":47,"27":53,"40":59,"58":77,"68":88,"75":96,"32":10,"41":20,"55":34,"63":44,"74":52,"82":61,"91":70,"97":79}'::jsonb
    when 2 then '{"2":23,"6":45,"20":39,"30":69,"52":72,"57":96,"71":92,"24":5,"35":7,"48":26,"61":18,"75":37,"84":58,"93":54,"99":41}'::jsonb
    else        '{"1":38,"4":14,"9":31,"21":42,"28":84,"36":44,"51":67,"71":91,"80":100,"16":6,"47":26,"49":11,"56":53,"62":19,"64":60,"87":24,"93":73,"95":75,"98":78}'::jsonb
  end
$$;

create or replace function public.sl_jump(p_map integer, p_sq integer)
returns integer
language sql
immutable
set search_path = ''
as $$
  select coalesce((public.sl_map(p_map) ->> p_sq::text)::integer, p_sq)
$$;

create or replace function public.gm_pick_map()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.game = 'sl' then
    new.state := new.state || jsonb_build_object('map', floor(random() * 3)::integer);
  end if;
  return new;
end;
$$;
drop trigger if exists game_matches_pick_map on public.game_matches;
create trigger game_matches_pick_map before insert on public.game_matches for each row execute function public.gm_pick_map();

create or replace function public.sl_roll(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'sl');
  v_me  uuid := (select auth.uid());
  v_opp uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_map integer := coalesce((m.state ->> 'map')::integer, 0);
  v_pos integer := (m.state -> 'pos' ->> v_me::text)::integer;
  v_r   integer := 1 + floor(random() * 6)::integer;
  v_to  integer;
  v_end integer;
  v_st  jsonb;
  v_kind text := 'move';
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  v_to := v_pos + v_r;
  if v_to > 100 then
    v_to := v_pos;
    v_kind := 'bounce';
  end if;
  v_end := public.sl_jump(v_map, v_to);
  if v_kind = 'move' and v_end > v_to then v_kind := 'ladder'; elsif v_kind = 'move' and v_end < v_to then v_kind := 'snake'; end if;
  v_st := jsonb_set(m.state, array['pos', v_me::text], to_jsonb(v_end))
          || jsonb_build_object('last', jsonb_build_object('kind', v_kind, 'by', v_me, 'roll', v_r, 'from', v_pos, 'land', v_to, 'to', v_end));
  if v_end = 100 then
    perform public.game_finish(p_match, v_me, v_st);
    return;
  end if;
  perform public.gm_set_turn(p_match, v_st, case when v_r = 6 then v_me else v_opp end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Bingo: slower balls, and you daub your own card
-- ---------------------------------------------------------------------------
alter table public.bg_secrets add column if not exists marks jsonb not null default '[]'::jsonb;

create or replace function public.bg_draw(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'bg');
  v_n  integer;
  v_now double precision := extract(epoch from clock_timestamp());
begin
  if v_now < (m.state ->> 'next_at')::double precision or jsonb_array_length(m.state -> 'called') >= 75 then return; end if;
  select n into v_n from generate_series(1, 75) n
   where not (m.state -> 'called') @> to_jsonb(n) order by random() limit 1;
  perform public.gm_set(p_match, m.state || jsonb_build_object('called', (m.state -> 'called') || to_jsonb(v_n), 'next_at', v_now + 8,
    'last', jsonb_build_object('kind', 'ball', 'n', v_n)));
end;
$$;

create or replace function public.bg_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game = 'bg';
  if not found or (select auth.uid()) not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return (select jsonb_build_object('card', card, 'marks', marks) from public.bg_secrets where match_id = p_match and user_id = (select auth.uid()));
end;
$$;

create or replace function public.bg_mark(p_match uuid, p_n integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'bg');
  v_me uuid := (select auth.uid());
  s    public.bg_secrets;
begin
  select * into s from public.bg_secrets where match_id = p_match and user_id = v_me for update;
  if p_n is null or p_n < 1 or p_n > 75 or not (s.card @> to_jsonb(p_n)) then raise exception 'not_on_card' using errcode = 'P0001'; end if;
  if not ((m.state -> 'called') @> to_jsonb(p_n)) then raise exception 'not_called' using errcode = 'P0001'; end if;
  if s.marks @> to_jsonb(p_n) then return; end if;
  update public.bg_secrets set marks = marks || to_jsonb(p_n) where match_id = p_match and user_id = v_me;
end;
$$;

create or replace function public.bg_claim(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'bg');
  v_me uuid := (select auth.uid());
  s    public.bg_secrets;
begin
  select * into s from public.bg_secrets where match_id = p_match and user_id = v_me;
  if not public.bg_has_line(s.card, s.marks) then raise exception 'not_yet' using errcode = 'P0001'; end if;
  perform public.game_finish(p_match, v_me, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'bingo', 'by', v_me), 'card', s.card));
end;
$$;

-- ---------------------------------------------------------------------------
-- Under the Cushion: 5 x 4 hiding places
-- ---------------------------------------------------------------------------
create or replace function public.uc_hide(p_match uuid, p_spot integer, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_me uuid := (select auth.uid());
  v_n  text := btrim(coalesce(p_note, ''));
begin
  if v_me <> (m.state ->> 'hider')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'hide' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_spot is null or p_spot < 0 or p_spot > 19 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if char_length(v_n) < 1 or char_length(v_n) > 140 then raise exception 'bad_note' using errcode = 'P0001'; end if;
  insert into public.uc_secrets (match_id, spot, note) values (p_match, p_spot, v_n)
  on conflict (match_id) do update set spot = excluded.spot, note = excluded.note;
  perform public.gm_set(p_match, m.state || jsonb_build_object('phase', 'seek', 'guesses', '[]'::jsonb, 'cols', 5, 'last', jsonb_build_object('kind', 'hidden')));
end;
$$;

create or replace function public.uc_seek(p_match uuid, p_spot integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches := public.game_open(p_match, 'uc');
  s     public.uc_secrets;
  v_me  uuid := (select auth.uid());
  v_g   jsonb := m.state -> 'guesses';
  v_d   integer;
  v_heat text;
  v_st  jsonb;
begin
  if v_me = (m.state ->> 'hider')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'seek' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_spot is null or p_spot < 0 or p_spot > 19 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if exists (select 1 from jsonb_array_elements(v_g) x where (x ->> 'spot')::integer = p_spot) then raise exception 'cell_taken' using errcode = 'P0001'; end if;
  select * into s from public.uc_secrets where match_id = p_match;
  v_d := abs(s.spot % 5 - p_spot % 5) + abs(s.spot / 5 - p_spot / 5);
  v_heat := case when v_d = 0 then 'found' when v_d = 1 then 'hot' when v_d = 2 then 'warm' when v_d <= 4 then 'cool' else 'cold' end;
  v_g := v_g || jsonb_build_array(jsonb_build_object('spot', p_spot, 'heat', v_heat));
  v_st := m.state || jsonb_build_object('guesses', v_g, 'last', jsonb_build_object('kind', 'guess', 'heat', v_heat));
  if v_d = 0 then
    v_st := v_st || jsonb_build_object('phase', 'found', 'found', (m.state ->> 'found')::integer + 1, 'spot', s.spot, 'note', s.note);
  elsif jsonb_array_length(v_g) >= (m.state ->> 'tries')::integer then
    v_st := v_st || jsonb_build_object('phase', 'missed', 'spot', s.spot, 'note', s.note);
  end if;
  perform public.gm_set(p_match, v_st);
end;
$$;

create or replace function public.uc_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_r  integer := (m.state ->> 'round')::integer;
  v_h  uuid := (m.state ->> 'hider')::uuid;
begin
  if m.state ->> 'phase' not in ('found', 'missed') then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_r >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'end')), (m.state ->> 'found')::integer >= 2);
    return;
  end if;
  perform public.gm_set(p_match, (m.state - 'spot' - 'note') || jsonb_build_object('round', v_r + 1, 'phase', 'hide', 'guesses', '[]'::jsonb,
    'hider', case when v_h = m.player_a then m.player_b else m.player_a end, 'last', jsonb_build_object('kind', 'round')));
end;
$$;

-- ---------------------------------------------------------------------------
-- Forecast, rebuilt
-- ---------------------------------------------------------------------------
-- Games in flight use the old shape; they would not make sense now.
delete from public.game_matches where game = 'fs' and status = 'active';
drop table public.fs_secrets;

create table public.fs_clues (
  id     serial primary key,
  kind   text not null check (kind in ('scene', 'sense', 'critter', 'emoji', 'riddle', 'cipher', 'math')),
  tier   integer not null check (tier in (1, 2)),
  body   text not null,
  fits   text[] not null,
  answer text
);
alter table public.fs_clues enable row level security;
revoke all on public.fs_clues from public, anon, authenticated;

insert into public.fs_clues (kind, tier, body, fits, answer) values
  ('scene', 1, 'The whole park is wearing sunglasses and hunting for shade.', array['heat', 'clear']::text[], null),
  ('scene', 1, 'The school moves sports day indoors and the corridor smells of wet coats.', array['snow', 'rain', 'storm']::text[], null),
  ('scene', 1, 'Someone hangs the washing out and it is dry before the kettle boils.', array['heat', 'clear', 'breeze']::text[], null),
  ('scene', 1, 'The ice-cream van is doing a roaring trade.', array['rainbow', 'heat', 'clear']::text[], null),
  ('scene', 1, 'Everyone walks with one hand clamped on their hat.', array['storm', 'breeze']::text[], null),
  ('scene', 1, 'A cyclist wobbles, leaning hard into the air.', array['storm', 'breeze']::text[], null),
  ('scene', 1, 'Streetlights flicker on at lunchtime.', array['fog', 'snow', 'rain', 'storm']::text[], null),
  ('scene', 1, 'A farmer grins: soft rain, then sunshine, the fields will love it.', array['rainbow', 'rain']::text[], null),
  ('scene', 1, 'Frost sparkles on the car windows and you have to scrape them.', array['snow', 'frost']::text[], null),
  ('scene', 1, 'Cars crawl along with their lights on, the end of the street has vanished.', array['fog', 'snow', 'storm']::text[], null),
  ('scene', 1, 'A picnic is spread out on the grass with nothing to worry about.', array['rainbow', 'cloudy', 'heat', 'clear']::text[], null),
  ('scene', 1, 'Beach day: towels, a cool box and hardly a cloud.', array['heat', 'clear']::text[], null),
  ('scene', 1, 'People jump over puddles and splash about.', array['rainbow', 'rain', 'storm']::text[], null),
  ('scene', 1, 'The pond has a crust of ice and the pipes are frozen.', array['snow', 'frost']::text[], null),
  ('scene', 1, 'Kids pull on thick mittens and run out giddy.', array['snow', 'frost']::text[], null),
  ('scene', 1, 'A ferry is cancelled and the harbour is a washing machine.', array['storm', 'breeze']::text[], null),
  ('scene', 1, 'The football pitch is a lake and the match is off.', array['snow', 'rain', 'storm']::text[], null),
  ('scene', 1, 'The bus driver goes slow and honks at every corner.', array['fog', 'snow', 'storm']::text[], null),
  ('scene', 1, 'Nobody wants to stand near the tall tree in the field.', array['storm']::text[], null),
  ('scene', 1, 'The market stalls tie everything down twice.', array['storm', 'breeze']::text[], null),
  ('scene', 1, 'The village fete is a success: bunting, lemonade, a perfect afternoon.', array['rainbow', 'cloudy', 'heat', 'clear']::text[], null),
  ('scene', 1, 'The pool is packed and the lifeguard is reapplying sunscreen.', array['heat', 'clear']::text[], null),
  ('scene', 1, 'A grandmother wraps a scarf round the dog.', array['cloudy', 'fog', 'snow', 'frost']::text[], null),
  ('scene', 1, 'Everyone drives with the wipers going.', array['snow', 'rain', 'storm']::text[], null),
  ('scene', 1, 'Kites crowd the sky above the dunes.', array['cloudy', 'clear', 'breeze']::text[], null),
  ('scene', 1, 'The air-conditioning shop sells out by noon.', array['heat', 'storm']::text[], null),
  ('scene', 1, 'Nobody can sleep: the night is as warm as the day.', array['heat', 'storm']::text[], null),
  ('scene', 1, 'The air is thick and sticky and a yellow haze hangs over the roofs.', array['fog', 'heat', 'storm']::text[], null),
  ('scene', 1, 'Roads shimmer in the distance and a hot wind pushes the dust around.', array['fog', 'heat', 'breeze']::text[], null),
  ('scene', 1, 'Fans spin in every window and the street is empty at noon.', array['heat', 'storm']::text[], null),
  ('scene', 1, 'The grass is turning to straw, the hosepipe ban starts tomorrow.', array['heat', 'breeze']::text[], null),
  ('scene', 1, 'Commuters shuffle on, collars up, breath steaming.', array['cloudy', 'fog', 'snow', 'frost']::text[], null),
  ('scene', 1, 'A photographer rushes to the hill with a tripod and a huge grin.', array['rainbow', 'snow']::text[], null),
  ('scene', 1, 'The airport delays flights because nobody can see the runway.', array['fog', 'snow', 'storm']::text[], null),
  ('scene', 1, 'The gardener is happy, the lawn is drinking.', array['rainbow', 'rain']::text[], null),
  ('sense', 1, 'You smell wet earth and the air feels heavy.', array['rainbow', 'fog', 'rain', 'storm']::text[], null),
  ('sense', 1, 'Your breath makes little clouds in front of your face.', array['cloudy', 'fog', 'snow', 'frost']::text[], null),
  ('sense', 1, 'The air is so still the flag hangs limp.', array['cloudy', 'fog', 'heat', 'clear', 'frost']::text[], null),
  ('sense', 1, 'You squint against a glaring sky.', array['heat', 'clear', 'frost']::text[], null),
  ('sense', 1, 'A low rumble rolls through the floor and the windows hum.', array['storm', 'breeze']::text[], null),
  ('sense', 1, 'Everything sounds muffled, as if the world is stuffed with cotton.', array['fog', 'snow', 'frost']::text[], null),
  ('sense', 1, 'Your hair whips across your face and your hat is long gone.', array['storm', 'breeze']::text[], null),
  ('sense', 1, 'Your shirt is soaked just from walking to the door.', array['heat', 'clear']::text[], null),
  ('sense', 1, 'The pavement is sticky-warm under your sandals.', array['heat', 'clear']::text[], null),
  ('sense', 1, 'The dry cold bites your cheeks and cracks your lips.', array['snow', 'breeze', 'frost']::text[], null),
  ('sense', 1, 'You taste salt on the air and hear flags clapping.', array['storm', 'breeze']::text[], null),
  ('sense', 1, 'A steady drumming on the roof, soft and sleepy.', array['rain', 'storm']::text[], null),
  ('sense', 1, 'Everything smells of woodsmoke and pine.', array['cloudy', 'fog', 'snow', 'frost']::text[], null),
  ('sense', 1, 'Sun on one cheek, drizzle on the other.', array['rainbow', 'rain']::text[], null),
  ('sense', 1, 'Your shadow is crisp and black on the ground.', array['rainbow', 'heat', 'clear', 'breeze', 'frost']::text[], null),
  ('sense', 1, 'You cannot see your own feet in the milky air.', array['fog', 'snow']::text[], null),
  ('sense', 1, 'The scent of cut grass and a gentle warmth.', array['rainbow', 'cloudy', 'clear', 'breeze']::text[], null),
  ('sense', 1, 'The hairs on your arms rise and the air feels electric.', array['storm', 'breeze', 'frost']::text[], null),
  ('sense', 1, 'Frozen puddles crunch under your boots.', array['snow', 'frost']::text[], null),
  ('sense', 1, 'The rain tastes warm on your tongue.', array['rainbow', 'rain', 'storm']::text[], null),
  ('sense', 1, 'One huge drop hits your hand, then another.', array['rain', 'storm']::text[], null),
  ('sense', 1, 'Colours look washed clean and the air smells brand new.', array['rainbow', 'rain']::text[], null),
  ('sense', 1, 'Church bells sound strangely close.', array['cloudy', 'fog', 'snow']::text[], null),
  ('sense', 1, 'A hot breath of air blows over you, like an oven door opened.', array['heat', 'breeze']::text[], null),
  ('critter', 1, 'The frogs are singing like crazy and worms crawl onto the path.', array['rainbow', 'rain', 'storm']::text[], null),
  ('critter', 1, 'Birds huddle low on the wires, silent.', array['cloudy', 'rain', 'storm']::text[], null),
  ('critter', 1, 'The cat curls up by the radiator, refusing to go out.', array['snow', 'rain', 'storm', 'frost']::text[], null),
  ('critter', 1, 'The dog pants in the shade, tongue out.', array['heat', 'clear']::text[], null),
  ('critter', 1, 'Seagulls all face one way, feathers ruffled.', array['storm', 'breeze']::text[], null),
  ('critter', 1, 'Bees are busy in the flowers, buzzing everywhere.', array['rainbow', 'heat', 'clear']::text[], null),
  ('critter', 1, 'The dog hides under the bed and shakes.', array['storm', 'breeze']::text[], null),
  ('critter', 1, 'Spiderwebs sparkle with tiny beads.', array['rainbow', 'fog', 'frost']::text[], null),
  ('critter', 1, 'Ducks waddle about as if nothing is wrong.', array['rainbow', 'fog', 'rain']::text[], null),
  ('critter', 1, 'Snails come out in dozens.', array['rainbow', 'fog', 'rain']::text[], null),
  ('critter', 1, 'Birds fluff themselves to twice their size.', array['cloudy', 'snow', 'frost']::text[], null),
  ('critter', 1, 'Butterflies flutter across the lavender.', array['rainbow', 'heat', 'clear']::text[], null),
  ('critter', 1, 'A robin hops on the hard ground, puffed up.', array['fog', 'snow', 'frost']::text[], null),
  ('critter', 1, 'Ants march in long lines carrying crumbs.', array['cloudy', 'heat', 'clear']::text[], null),
  ('critter', 1, 'The horse stamps, its mane streaming sideways.', array['storm', 'breeze']::text[], null),
  ('critter', 1, 'A heron stands motionless at the pond.', array['cloudy', 'fog', 'frost']::text[], null),
  ('critter', 1, 'Dozens of kites, and every dog wants to chase them.', array['clear', 'breeze']::text[], null),
  ('critter', 1, 'The squirrel is hoarding nuts as if it is the end of the world.', array['cloudy', 'snow', 'frost']::text[], null),
  ('critter', 1, 'The lizards bask on the rocks and will not budge.', array['heat', 'clear']::text[], null),
  ('critter', 1, 'The sheep crowd under the hedge with their backs to the sky.', array['snow', 'rain', 'storm', 'breeze']::text[], null),
  ('emoji', 1, '🕶️ 🍦 🏖️', array['rainbow', 'heat', 'clear']::text[], null),
  ('emoji', 1, '🧣 🧤 ☕', array['fog', 'snow', 'frost']::text[], null),
  ('emoji', 1, '☔ 🐸 👢', array['rainbow', 'rain', 'storm']::text[], null),
  ('emoji', 1, '🪁 🍂 🧢', array['cloudy', 'breeze']::text[], null),
  ('emoji', 1, '🌫️ 🔦 🚗', array['fog', 'snow']::text[], null),
  ('emoji', 1, '🌡️ 🥵 🧊', array['heat', 'clear']::text[], null),
  ('emoji', 1, '⛄ 🛷 🍫', array['snow', 'frost']::text[], null),
  ('emoji', 1, '🌱 🌈 🧺', array['rainbow', 'rain']::text[], null),
  ('emoji', 1, '🧺 👕 ☀️', array['heat', 'clear', 'breeze']::text[], null),
  ('emoji', 1, '🌂 🥾 🫖', array['rain', 'storm']::text[], null),
  ('emoji', 1, '🕯️ 🎲 🛋️', array['snow', 'rain', 'storm', 'frost']::text[], null),
  ('emoji', 1, '🛶 🌫️ 🦆', array['cloudy', 'fog']::text[], null),
  ('emoji', 1, '🔥 🍉 🌴', array['heat', 'clear']::text[], null),
  ('emoji', 1, '🧥 🍵 🍂', array['cloudy', 'breeze', 'frost']::text[], null),
  ('emoji', 1, '💨 🎩 🏃', array['storm', 'breeze']::text[], null),
  ('emoji', 1, '🔌 🐕 🙈', array['storm', 'breeze']::text[], null),
  ('emoji', 1, '🌤️ 🌧️ 🚶', array['rainbow', 'cloudy', 'rain']::text[], null),
  ('emoji', 1, '🧊 🪟 🪞', array['snow', 'frost']::text[], null),
  ('riddle', 2, 'I am a blanket nobody knitted; I make the ground soft and the buses late.', array['fog', 'snow']::text[], 'snow or mist'),
  ('riddle', 2, 'I hold no water yet I am full of it, and I sit on the hills like a sleeping beast.', array['cloudy', 'fog']::text[], 'fog'),
  ('riddle', 2, 'I am invisible, yet I bend the trees and steal your hat.', array['storm', 'breeze']::text[], 'wind'),
  ('riddle', 2, 'I have no wings but I fly, no tail but kites chase me.', array['storm', 'breeze']::text[], 'wind'),
  ('riddle', 2, 'I need a sky that is both cloudy and bright to exist.', array['rainbow', 'rain']::text[], 'sun and rain'),
  ('riddle', 2, 'The more of me there is, the less you see.', array['fog', 'snow', 'storm']::text[], 'fog, snow or storm'),
  ('riddle', 2, 'A thousand tiny mirrors on the grass at dawn, gone by lunch.', array['fog', 'frost']::text[], 'frost or dew'),
  ('riddle', 2, 'I am grey but I''m not sad; I''m a lid on the day.', array['cloudy', 'fog', 'rain', 'storm']::text[], 'overcast sky'),
  ('riddle', 2, 'I make the sidewalk shine and the sparrows complain.', array['rainbow', 'rain', 'storm']::text[], 'rain'),
  ('riddle', 2, 'You can ride me but you cannot hold me, and I whistle through the keyhole.', array['storm', 'breeze']::text[], 'wind'),
  ('riddle', 2, 'Cold enough to make the lake a floor, and bright enough to make you squint.', array['snow', 'frost']::text[], 'frost or snow'),
  ('riddle', 2, 'I come in drops, in sheets, in buckets, but never in a bottle.', array['rain', 'storm']::text[], 'rain'),
  ('riddle', 2, 'Wear a hat and drink water; I make the asphalt soft.', array['heat', 'clear']::text[], 'heat'),
  ('riddle', 2, 'I sit on a still lake and paint the whole morning white.', array['fog', 'frost']::text[], 'mist or frost'),
  ('riddle', 2, 'I flash, I roar, I''m gone: you count between my two halves.', array['storm']::text[], 'storm'),
  ('riddle', 2, 'Seven colours, no paint, and nobody has ever reached my end.', array['rainbow']::text[], 'rainbow'),
  ('riddle', 2, 'I fall in flakes but never twice the same.', array['snow']::text[], 'snow'),
  ('riddle', 2, 'I lay silver lace on the window and you can write in me with a finger.', array['frost']::text[], 'frost'),
  ('riddle', 2, 'The tarmac shimmers and the shade is the only place to be.', array['heat']::text[], 'heat'),
  ('riddle', 2, 'The ice in my glass gives up before I finish, even at midnight.', array['heat', 'storm']::text[], 'muggy heat'),
  ('riddle', 2, 'I make the air so heavy you could cut it, then something breaks the spell.', array['heat', 'storm']::text[], 'sticky heat or storm'),
  ('riddle', 2, 'I bake the roofs and bend the horizon, and the wind only brings more of me.', array['heat', 'breeze']::text[], 'hot wind'),
  ('riddle', 2, 'Pea soup, they call me, and the lighthouse needs a horn for me.', array['fog']::text[], 'fog'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: CODLU', array['cloudy', 'snow', 'rain', 'storm']::text[], 'Cloud'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: MRALBLUE', array['rainbow', 'rain', 'storm']::text[], 'Umbrella'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: FRSCA', array['cloudy', 'fog', 'snow', 'frost']::text[], 'Scarf'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: UATNHS', array['heat', 'clear']::text[], 'Sunhat'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: IKET', array['cloudy', 'clear', 'breeze']::text[], 'Kite'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: STLEE', array['snow', 'rain', 'frost']::text[], 'Sleet'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: DUPEDL', array['rainbow', 'rain', 'storm']::text[], 'Puddle'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: SLPRAOA', array['heat', 'clear']::text[], 'Parasol'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: NIMESTT', array['snow', 'frost']::text[], 'Mittens'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: AORNTICA', array['rain', 'storm']::text[], 'Raincoat'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: LIESLWE', array['rainbow', 'rain', 'storm']::text[], 'Wellies'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: ASSDALN', array['rainbow', 'heat', 'clear']::text[], 'Sandals'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: HDSEA', array['heat', 'clear']::text[], 'Shade'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: OWDKNSIC', array['storm', 'breeze']::text[], 'Windsock'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: SDEL', array['snow', 'frost']::text[], 'Sled'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: TANENLR', array['fog', 'snow', 'storm']::text[], 'Lantern'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: MITS', array['cloudy', 'fog']::text[], 'Mist'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: EDW', array['rainbow', 'fog', 'frost']::text[], 'Dew'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: IICLCE', array['snow', 'frost']::text[], 'Icicle'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: LRRPSNIEK', array['heat', 'clear']::text[], 'Sprinkler'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: IICNPC', array['rainbow', 'cloudy', 'heat', 'clear']::text[], 'Picnic'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: RMEJUP', array['cloudy', 'snow', 'rain', 'breeze', 'frost']::text[], 'Jumper'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: HNGRFOO', array['cloudy', 'fog']::text[], 'Foghorn'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: UPWOHSONLG', array['snow', 'frost']::text[], 'Snowplough'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: NEEUSRSNC', array['heat', 'clear']::text[], 'Sunscreen'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: RENDHUT', array['storm']::text[], 'Thunder'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: TOFBTIESR', array['frost']::text[], 'Frostbite'),
  ('cipher', 2, 'Unscramble this word, then think where it turns up: OBUCALRED', array['rainbow']::text[], 'Double Arc'),
  ('math', 2, 'The thermometer reads 7 × 6 − 22 degrees.', array['rainbow', 'clear', 'storm', 'breeze']::text[], '20°'),
  ('math', 2, 'The thermometer reads 2 × (3 + 5) + 5 degrees.', array['rainbow', 'clear', 'storm']::text[], '21°'),
  ('math', 2, 'The thermometer reads 32 − 9 degrees.', array['clear', 'storm']::text[], '23°'),
  ('math', 2, 'The thermometer reads 30 − 6 degrees.', array['clear', 'storm']::text[], '24°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 6) + 5 degrees.', array['clear', 'storm']::text[], '25°'),
  ('math', 2, 'The thermometer reads 35 − 8 degrees.', array['heat', 'clear', 'storm']::text[], '27°'),
  ('math', 2, 'The thermometer reads 3 × 3 + 19 degrees.', array['heat', 'clear', 'storm']::text[], '28°'),
  ('math', 2, 'The thermometer reads 32 − 24 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '8°'),
  ('math', 2, 'The thermometer reads 6 × 3 − 8 degrees.', array['cloudy', 'rain', 'breeze']::text[], '10°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 5) − 7 degrees.', array['cloudy', 'rain', 'breeze']::text[], '11°'),
  ('math', 2, 'The thermometer reads 3 × 5 − 2 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '13°'),
  ('math', 2, 'The thermometer reads 6 × 2 + 3 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '15°'),
  ('math', 2, 'The thermometer reads 4 × 9 − 20 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '16°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 6) − 6 degrees.', array['rainbow', 'cloudy', 'storm', 'breeze']::text[], '18°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 5) − 12 degrees.', array['fog', 'rain']::text[], '6°'),
  ('math', 2, 'The thermometer reads 40 − 32 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '8°'),
  ('math', 2, 'The thermometer reads 7 × 8 − 47 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '9°'),
  ('math', 2, 'The thermometer reads 14 − 3 degrees.', array['cloudy', 'rain', 'breeze']::text[], '11°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 5) − 5 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '13°'),
  ('math', 2, 'The thermometer reads 15 − 1 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '14°'),
  ('math', 2, 'The thermometer reads 5 × 8 − 24 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '16°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 6) − 6 degrees.', array['rainbow', 'cloudy', 'storm', 'breeze']::text[], '18°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 2) + 4 degrees.', array['rainbow', 'clear', 'storm', 'breeze']::text[], '20°'),
  ('math', 2, 'The thermometer reads 9 × 2 + 5 degrees.', array['clear', 'storm']::text[], '23°'),
  ('math', 2, 'The thermometer reads 2 × (3 + 2) + 15 degrees.', array['clear', 'storm']::text[], '25°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 3) + 13 degrees.', array['heat', 'clear', 'storm']::text[], '27°'),
  ('math', 2, 'The thermometer reads 7 × 3 + 9 degrees.', array['heat', 'storm']::text[], '30°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 5) + 10 degrees.', array['heat', 'storm']::text[], '32°'),
  ('math', 2, 'The thermometer reads -6 − 2 degrees.', array['snow', 'frost']::text[], '-8°'),
  ('math', 2, 'The thermometer reads 8 × 7 − 62 degrees.', array['snow', 'frost']::text[], '-6°'),
  ('math', 2, 'The thermometer reads 2 × (5 + 5) − 25 degrees.', array['snow', 'frost']::text[], '-5°'),
  ('math', 2, 'The thermometer reads 10 − 14 degrees.', array['snow', 'frost']::text[], '-4°'),
  ('math', 2, 'The thermometer reads 2 × (3 + 3) − 14 degrees.', array['snow', 'frost']::text[], '-2°'),
  ('math', 2, 'The thermometer reads 2 × (4 + 6) − 14 degrees.', array['fog', 'rain']::text[], '6°'),
  ('math', 2, 'The thermometer reads 12 − 5 degrees.', array['fog', 'rain']::text[], '7°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 4) − 12 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '8°'),
  ('math', 2, 'The thermometer reads 13 − 4 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '9°'),
  ('math', 2, 'The thermometer reads 2 × 6 − 4 degrees.', array['cloudy', 'fog', 'rain', 'breeze']::text[], '8°'),
  ('math', 2, 'The thermometer reads 21 − 11 degrees.', array['cloudy', 'rain', 'breeze']::text[], '10°'),
  ('math', 2, 'The thermometer reads 37 − 25 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '12°'),
  ('math', 2, 'The thermometer reads 2 × (3 + 2) + 4 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '14°'),
  ('math', 2, 'The thermometer reads 18 − 2 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '16°'),
  ('math', 2, 'The thermometer reads 29 − 11 degrees.', array['rainbow', 'cloudy', 'storm', 'breeze']::text[], '18°'),
  ('math', 2, 'The thermometer reads 6 × 6 − 16 degrees.', array['rainbow', 'clear', 'storm', 'breeze']::text[], '20°'),
  ('math', 2, 'The thermometer reads 25 + 2 degrees.', array['heat', 'clear', 'storm']::text[], '27°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 5) + 7 degrees.', array['heat', 'storm']::text[], '29°'),
  ('math', 2, 'The thermometer reads 12 + 19 degrees.', array['heat', 'storm']::text[], '31°'),
  ('math', 2, 'The thermometer reads 9 × 9 − 89 degrees.', array['snow', 'frost']::text[], '-8°'),
  ('math', 2, 'The thermometer reads 11 − 18 degrees.', array['snow', 'frost']::text[], '-7°'),
  ('math', 2, 'The thermometer reads 0 − 6 degrees.', array['snow', 'frost']::text[], '-6°'),
  ('math', 2, 'The thermometer reads 0 − 4 degrees.', array['snow', 'frost']::text[], '-4°'),
  ('math', 2, 'The thermometer reads 2 × 9 − 20 degrees.', array['snow', 'frost']::text[], '-2°'),
  ('math', 2, 'The thermometer reads 18 − 19 degrees.', array['snow', 'frost']::text[], '-1°'),
  ('math', 2, 'The thermometer reads 39 − 27 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '12°'),
  ('math', 2, 'The thermometer reads 6 × 3 − 4 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '14°'),
  ('math', 2, 'The thermometer reads 2 × (6 + 4) − 5 degrees.', array['rainbow', 'cloudy', 'rain', 'breeze']::text[], '15°'),
  ('math', 2, 'The thermometer reads 2 × (3 + 3) + 5 degrees.', array['rainbow', 'cloudy', 'breeze']::text[], '17°'),
  ('math', 2, 'The thermometer reads 6 × 4 − 5 degrees.', array['rainbow', 'storm', 'breeze']::text[], '19°'),
  ('math', 2, 'The thermometer reads 6 × 2 + 8 degrees.', array['rainbow', 'clear', 'storm', 'breeze']::text[], '20°'),
  ('math', 2, 'The thermometer reads 2 × (5 + 4) + 4 degrees.', array['rainbow', 'clear', 'storm']::text[], '22°');


create table public.fs_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  weather  text not null,
  clue_a   integer not null,
  clue_b   integer not null,
  bonus    integer,
  used     integer[] not null default '{}',
  seen     text[] not null default '{}',
  picks    jsonb not null default '{}'::jsonb
);
alter table public.fs_secrets enable row level security;
revoke all on public.fs_secrets from public, anon, authenticated;

create or replace function public.gm_fs_state()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.game = 'fs' then
    new.state := jsonb_build_object('round', 1, 'rounds', 6, 'phase', 'pick', 'attempt', 1, 'umbrellas', 3, 'stars', 0, 'streak', 0,
      'picked', '{}'::jsonb, 'leans', '{}'::jsonb, 'clashes', 0, 'days', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start'));
  end if;
  return new;
end;
$$;
drop trigger if exists game_matches_fs_state on public.game_matches;
create trigger game_matches_fs_state before insert on public.game_matches for each row execute function public.gm_fs_state();

create or replace function public.fs_deal(p_match uuid, p_round integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches;
  old    public.fs_secrets;
  v_all  text[] := array['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'breeze', 'heat', 'frost', 'rainbow'];
  v_pool text[];
  v_w    text;
  v_a    integer;
  v_b    integer;
  v_bon  integer;
  v_try  integer;
  v_swap boolean := random() < 0.5;
begin
  select * into m from public.game_matches where id = p_match;
  select * into old from public.fs_secrets where match_id = p_match;
  select coalesce(array_agg(w), v_all) into v_pool from unnest(v_all) w where w <> all(coalesce(old.seen, '{}'));
  if cardinality(v_pool) = 0 then v_pool := v_all; end if;
  for v_try in 1..4 loop
    v_w := v_pool[1 + floor(random() * cardinality(v_pool))::integer];
    select a.id, b.id into v_a, v_b
      from public.fs_clues a join public.fs_clues b on a.id <> b.id and a.kind <> b.kind
     where v_w = any(a.fits) and v_w = any(b.fits)
       and cardinality(a.fits) between 2 and 6 and cardinality(b.fits) between 2 and 6
       and (select count(*) from unnest(a.fits) f where f = any(b.fits)) = 1
       and (v_try >= 2 or case when p_round <= 2 then a.tier = 1 and b.tier = 1 when p_round <= 4 then a.tier + b.tier >= 3 else a.tier = 2 and b.tier = 2 end)
       and (v_try >= 3 or (a.id <> all(coalesce(old.used, '{}')) and b.id <> all(coalesce(old.used, '{}'))))
     order by random() limit 1;
    exit when v_a is not null;
  end loop;
  select id into v_bon from public.fs_clues c
   where v_w = any(c.fits) and cardinality(c.fits) <= 3 and c.id not in (v_a, v_b) and c.id <> all(coalesce(old.used, '{}'))
   order by random() limit 1;
  if v_bon is null then
    select id into v_bon from public.fs_clues c where v_w = any(c.fits) and c.id not in (v_a, v_b) order by random() limit 1;
  end if;
  insert into public.fs_secrets (match_id, weather, clue_a, clue_b, bonus, used, seen, picks)
  values (p_match, v_w, case when v_swap then v_b else v_a end, case when v_swap then v_a else v_b end, v_bon,
          coalesce(old.used, '{}') || array[v_a, v_b, v_bon], coalesce(old.seen, '{}') || v_w, '{}'::jsonb)
  on conflict (match_id) do update set weather = excluded.weather, clue_a = excluded.clue_a, clue_b = excluded.clue_b, bonus = excluded.bonus,
    used = excluded.used, seen = excluded.seen, picks = '{}'::jsonb;
end;
$$;
revoke all on function public.fs_deal(uuid, integer) from public, anon, authenticated;

create or replace function public.fs_clue(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  s    public.fs_secrets;
  v_me uuid := (select auth.uid());
  c    public.fs_clues;
  b    public.fs_clues;
begin
  select * into m from public.game_matches where id = p_match and game = 'fs';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  select * into s from public.fs_secrets where match_id = p_match;
  select * into c from public.fs_clues where id = case when v_me = m.player_a then s.clue_a else s.clue_b end;
  if (m.state ->> 'attempt')::integer >= 2 then select * into b from public.fs_clues where id = s.bonus; end if;
  return jsonb_build_object('mine', jsonb_build_object('kind', c.kind, 'text', c.body),
                            'bonus', case when b.id is null then null else jsonb_build_object('kind', b.kind, 'text', b.body) end);
end;
$$;

create or replace function public.fs_lean(p_match uuid, p_weather text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'fs');
  v_me uuid := (select auth.uid());
  v_l  jsonb;
begin
  if m.state ->> 'phase' <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if (m.state -> 'picked') ? v_me::text then raise exception 'already_picked' using errcode = 'P0001'; end if;
  if p_weather is not null and p_weather not in ('clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'breeze', 'heat', 'frost', 'rainbow') then
    raise exception 'bad_pick' using errcode = 'P0001';
  end if;
  v_l := case when p_weather is null then (m.state -> 'leans') - v_me::text else (m.state -> 'leans') || jsonb_build_object(v_me::text, p_weather) end;
  perform public.gm_set(p_match, jsonb_set(m.state, '{leans}', v_l));
end;
$$;

create or replace function public.fs_clue_json(p_id integer)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('kind', kind, 'text', body, 'answer', answer, 'fits', to_jsonb(fits)) from public.fs_clues where id = p_id
$$;

create or replace function public.fs_pick(p_match uuid, p_weather text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'fs');
  s      public.fs_secrets;
  v_me   uuid := (select auth.uid());
  v_st   jsonb := m.state;
  v_pa   text;
  v_pb   text;
  v_att  integer := (m.state ->> 'attempt')::integer;
  v_umb  integer := (m.state ->> 'umbrellas')::integer;
  v_str  integer := (m.state ->> 'streak')::integer;
  v_stars integer;
  v_day  jsonb;
  v_end  boolean := false;
  v_rain boolean := false;
begin
  if m.state ->> 'phase' <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_weather is null or p_weather not in ('clear', 'cloudy', 'rain', 'storm', 'snow', 'fog', 'breeze', 'heat', 'frost', 'rainbow') then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  if (m.state -> 'picked') ? v_me::text then raise exception 'already_picked' using errcode = 'P0001'; end if;
  update public.fs_secrets set picks = picks || jsonb_build_object(v_me::text, p_weather) where match_id = p_match returning * into s;
  v_st := jsonb_set(jsonb_set(v_st, '{picked}', (v_st -> 'picked') || jsonb_build_object(v_me::text, true)), '{leans}', (v_st -> 'leans') - v_me::text);
  v_pa := s.picks ->> m.player_a::text;
  v_pb := s.picks ->> m.player_b::text;
  if v_pa is null or v_pb is null then
    perform public.gm_set(p_match, v_st || jsonb_build_object('last', jsonb_build_object('kind', 'locked', 'by', v_me)));
    return;
  end if;

  if v_pa <> v_pb then
    -- they disagree: nothing is revealed, nobody pays; talk it through and choose again
    update public.fs_secrets set picks = '{}'::jsonb where match_id = p_match;
    perform public.gm_set(p_match, v_st || jsonb_build_object('picked', '{}'::jsonb, 'leans', '{}'::jsonb, 'clashes', (v_st ->> 'clashes')::integer + 1,
      'last', jsonb_build_object('kind', 'clash', 'picks', s.picks)));
    return;
  end if;

  if v_pa = s.weather then
    v_stars := case when v_att = 1 then 3 else 2 end;
    v_str := case when v_att = 1 then v_str + 1 else 0 end;
    if v_att = 1 and v_str % 3 = 0 and v_umb < 3 then v_umb := v_umb + 1; v_rain := true; end if;
    v_day := jsonb_build_object('weather', s.weather, 'stars', v_stars, 'attempt', v_att, 'picks', s.picks,
      'clues', jsonb_build_array(public.fs_clue_json(s.clue_a), public.fs_clue_json(s.clue_b)),
      'bonus', case when v_att >= 2 then public.fs_clue_json(s.bonus) else null end);
    perform public.gm_set(p_match, v_st || jsonb_build_object('phase', 'reveal', 'stars', (v_st ->> 'stars')::integer + v_stars, 'streak', v_str, 'umbrellas', v_umb,
      'days', (v_st -> 'days') || jsonb_build_array(v_day),
      'last', jsonb_build_object('kind', 'solved', 'stars', v_stars, 'streak', v_str, 'rainbow', v_rain, 'weather', s.weather)));
    return;
  end if;

  -- they agree, and they are wrong
  if v_att = 1 then v_umb := v_umb - 1; end if; -- the umbrella is lost at the first miss; a second miss only costs the stars
  v_str := 0;
  if v_att = 1 and v_umb > 0 then
    update public.fs_secrets set picks = '{}'::jsonb where match_id = p_match;
    perform public.gm_set(p_match, v_st || jsonb_build_object('attempt', 2, 'picked', '{}'::jsonb, 'leans', '{}'::jsonb, 'umbrellas', v_umb, 'streak', 0,
      'last', jsonb_build_object('kind', 'miss', 'picks', s.picks)));
    return;
  end if;
  v_end := v_umb <= 0;
  v_day := jsonb_build_object('weather', s.weather, 'stars', 0, 'attempt', v_att, 'picks', s.picks,
    'clues', jsonb_build_array(public.fs_clue_json(s.clue_a), public.fs_clue_json(s.clue_b)),
    'bonus', case when v_att >= 2 then public.fs_clue_json(s.bonus) else null end);
  perform public.gm_set(p_match, v_st || jsonb_build_object('phase', 'reveal', 'umbrellas', v_umb, 'streak', 0, 'out', v_end,
    'days', (v_st -> 'days') || jsonb_build_array(v_day),
    'last', jsonb_build_object('kind', 'failed', 'weather', s.weather)));
end;
$$;

create or replace function public.fs_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'fs');
  v_r  integer := (m.state ->> 'round')::integer;
begin
  if m.state ->> 'phase' <> 'reveal' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if coalesce((m.state ->> 'out')::boolean, false) or v_r >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'end')), (m.state ->> 'umbrellas')::integer > 0);
    return;
  end if;
  perform public.fs_deal(p_match, v_r + 1);
  perform public.gm_set(p_match, m.state || jsonb_build_object('round', v_r + 1, 'phase', 'pick', 'attempt', 1, 'picked', '{}'::jsonb, 'leans', '{}'::jsonb,
    'clashes', 0, 'last', jsonb_build_object('kind', 'day')));
end;
$$;

revoke all on function public.sl_roll(uuid), public.bg_draw(uuid), public.bg_view(uuid), public.bg_mark(uuid, integer), public.bg_claim(uuid),
  public.uc_hide(uuid, integer, text), public.uc_seek(uuid, integer), public.uc_next(uuid),
  public.fs_clue(uuid), public.fs_lean(uuid, text), public.fs_pick(uuid, text), public.fs_next(uuid) from public, anon, authenticated;
grant execute on function public.sl_roll(uuid), public.bg_draw(uuid), public.bg_view(uuid), public.bg_mark(uuid, integer), public.bg_claim(uuid),
  public.uc_hide(uuid, integer, text), public.uc_seek(uuid, integer), public.uc_next(uuid),
  public.fs_clue(uuid), public.fs_lean(uuid, text), public.fs_pick(uuid, text), public.fs_next(uuid) to authenticated;
