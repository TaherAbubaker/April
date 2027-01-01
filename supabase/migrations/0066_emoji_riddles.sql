-- April 0066 — Emoji Riddles (game 40, key em): guess the phrase from a row of emojis.
--
-- Sources: a built-in bank of puzzles, puzzles the two of you write for each other, or a mix.
-- Formats: Race (built-in puzzles are guessed by both at once, fastest earns most) or Turns (guessers alternate).
-- A puzzle someone wrote is always guessed by the other person. Each round has 45 seconds, 3 tries and 2 hints
-- (each hint costs 10). After ten rounds (fewer for "Our puzzles") the higher score wins.
-- The answers live in tables no client can read; you only ever see your own puzzles.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp', 'st', 'bw', 'cb', 'mm', 'em'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 40 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.em_bank (
  id       integer generated always as identity primary key,
  emojis   text not null,
  answers  text[] not null,
  category text not null,
  level    integer not null check (level between 1 and 3)
);
alter table public.em_bank enable row level security;
revoke all on public.em_bank from public, anon, authenticated;

create table public.em_seen (
  room_id uuid not null references public.shared_rooms (id) on delete cascade,
  bank_id integer not null references public.em_bank (id) on delete cascade,
  primary key (room_id, bank_id)
);
alter table public.em_seen enable row level security;
revoke all on public.em_seen from public, anon, authenticated;

-- Puzzles you wrote. You can read your own; never your person's (they hold the answers).
create table public.em_puzzles (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  author    uuid not null references public.profiles (id) on delete cascade,
  emojis    text not null check (char_length(emojis) between 1 and 40),
  answer    text not null check (char_length(answer) between 2 and 50),
  hint      text check (hint is null or char_length(hint) <= 60),
  last_used timestamptz,
  created_at timestamptz not null default now()
);
create index em_puzzles_author_idx on public.em_puzzles (room_id, author);
alter table public.em_puzzles enable row level security;
revoke all on public.em_puzzles from public, anon, authenticated;
grant select on public.em_puzzles to authenticated;
create policy em_puzzles_mine on public.em_puzzles for select to authenticated using (author = (select auth.uid()));

create table public.em_secret (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  plan     jsonb not null,                -- one entry per round: emojis, answers, category, guessers...
  guesses  jsonb not null default '{}'::jsonb   -- this round's wrong guesses per player
);
alter table public.em_secret enable row level security;
revoke all on public.em_secret from public, anon, authenticated;

insert into public.em_bank (emojis, answers, category, level) values
  ('⚡👓🧙‍♂️🦉🚂🏰', array['harry potter'], 'Movie or book', 1),
  ('🦁👑🌅🐗🐒', array['the lion king','lion king'], 'Movie', 1),
  ('🚢🧊❤️🎻', array['titanic'], 'Movie', 1),
  ('🧊👸☃️🎶', array['frozen'], 'Movie', 1),
  ('🐠🔍🌊', array['finding nemo','nemo'], 'Movie', 1),
  ('🕷️🧑🕸️🏙️', array['spider man','spiderman'], 'Movie', 1),
  ('🦇🃏🌃', array['batman','the dark knight','dark knight'], 'Movie', 2),
  ('🦖🌴🧬🚙', array['jurassic park','jurassic world'], 'Movie', 1),
  ('💍🌋🧙🏔️', array['lord of the rings','the lord of the rings'], 'Movie or book', 2),
  ('🧸🤠🚀', array['toy story'], 'Movie', 1),
  ('🍫🏭🎫', array['charlie and the chocolate factory','willy wonka','willy wonka and the chocolate factory'], 'Movie or book', 2),
  ('🤖🌱🌍🧹', array['wall e','walle'], 'Movie', 2),
  ('🐀👨‍🍳🍲🇫🇷', array['ratatouille'], 'Movie', 2),
  ('🧞🪔🐒🛕', array['aladdin'], 'Movie', 1),
  ('🐉🗡️❄️👑', array['game of thrones'], 'Series', 2),
  ('🦈🏖️🩸🎬', array['jaws'], 'Movie', 2),
  ('🕶️💊🔴🔵', array['the matrix','matrix'], 'Movie', 2),
  ('🛸🚲🌕👦', array['et','e t','the extra terrestrial','et the extra terrestrial'], 'Movie', 3),
  ('🧙‍♀️👠🌈🌪️', array['the wizard of oz','wizard of oz'], 'Movie', 2),
  ('🐼🥋🍜', array['kung fu panda'], 'Movie', 1),
  ('👻🚫🔫', array['ghostbusters'], 'Movie', 2),
  ('🏴‍☠️🦜⚓🧭', array['pirates of the caribbean'], 'Movie', 2),
  ('🦸‍♂️🛡️🇺🇸⭐', array['captain america'], 'Movie', 2),
  ('🐉👦🖤🌅', array['how to train your dragon'], 'Movie', 3),
  ('🧜‍♀️🐚🦀🌊', array['the little mermaid','little mermaid'], 'Movie', 2),
  ('🍥🦊🍜🥷', array['naruto'], 'Anime', 1),
  ('👒🏴‍☠️🍖🌊', array['one piece'], 'Anime', 1),
  ('🌸👹⚔️🎋', array['demon slayer','kimetsu no yaiba'], 'Anime', 2),
  ('🐉🔮🟠💥', array['dragon ball','dragon ball z','dragonball'], 'Anime', 1),
  ('📓💀🍎', array['death note'], 'Anime', 1),
  ('☝️👊🦸‍♂️', array['one punch man','one punch'], 'Anime', 2),
  ('🧱👹⚔️🪽', array['attack on titan','shingeki no kyojin'], 'Anime', 2),
  ('🍄🔧🐢👸', array['super mario','mario'], 'Game', 1),
  ('🧝‍♂️🗡️🔺🐴', array['zelda','the legend of zelda','legend of zelda'], 'Game', 2),
  ('⛏️🟩💣🐷', array['minecraft'], 'Game', 1),
  ('🟡👻🍒', array['pac man','pacman'], 'Game', 2),
  ('⚡🔴⚪🐭', array['pokemon','pikachu'], 'Game or anime', 1),
  ('🪂🔫🏗️🏝️', array['fortnite'], 'Game', 2),
  ('🔴🚀🔪🤫', array['among us'], 'Game', 1),
  ('🐦💥🐷🏗️', array['angry birds'], 'Game', 1),
  ('🏎️🍄🍌🐢', array['mario kart'], 'Game', 2),
  ('🌻🧟🌱🧠', array['plants vs zombies','plants versus zombies'], 'Game', 2),
  ('🚗⚽🚀🥅', array['rocket league'], 'Game', 2),
  ('🍞🧀🍅🔥🇮🇹', array['pizza'], 'Food', 1),
  ('🍣🇯🇵🍚🐟', array['sushi'], 'Food', 1),
  ('🌮🌶️🇲🇽', array['tacos','taco'], 'Food', 1),
  ('🥚🍳🥓☀️', array['breakfast','bacon and eggs'], 'Meal', 1),
  ('🍝🍅🇮🇹', array['spaghetti','pasta'], 'Food', 1),
  ('🧆🥙🌶️🥗', array['falafel'], 'Food', 2),
  ('🍆🍚🍗🍅', array['maqluba','maqlooba','upside down'], 'Food', 3),
  ('🧀🍯🥢🍮', array['knafeh','kunafa','knafa','kanafa','kunafeh'], 'Dessert', 3),
  ('🎂🕯️🎉', array['birthday cake','birthday','happy birthday'], 'Occasion', 1),
  ('☕🍫🥛🔥', array['hot chocolate'], 'Drink', 1),
  ('🍦🥶🍨', array['ice cream'], 'Dessert', 1),
  ('🍿🌽💥', array['popcorn'], 'Snack', 1),
  ('🗼🥐🇫🇷', array['paris','eiffel tower'], 'Place', 1),
  ('🗽🍎🚕', array['new york','new york city','nyc'], 'Place', 1),
  ('🕌✨🕍⛪', array['jerusalem','al quds','alquds'], 'Place', 2),
  ('🐫🔺☀️🇪🇬', array['egypt','the pyramids','pyramids'], 'Place', 1),
  ('🏯🗻🌸🍣', array['japan'], 'Place', 1),
  ('🎡🕰️🇬🇧☂️', array['london'], 'Place', 1),
  ('🛶🏛️🎭🇮🇹', array['venice'], 'Place', 2),
  ('🐨🦘🇦🇺', array['australia'], 'Place', 1),
  ('❄️🐧🧊🌍', array['antarctica'], 'Place', 2),
  ('🏔️🧀🍫⌚🇨🇭', array['switzerland'], 'Place', 2),
  ('🕋🕌🤲', array['mecca','makkah','makka'], 'Place', 2),
  ('🌧️🐱🐶', array['raining cats and dogs','its raining cats and dogs'], 'Saying', 2),
  ('🐦🐦🪨', array['kill two birds with one stone'], 'Saying', 3),
  ('🧊🔨', array['break the ice'], 'Saying', 2),
  ('🍰👌', array['piece of cake','a piece of cake'], 'Saying', 1),
  ('🐘🚪🏠', array['elephant in the room','the elephant in the room'], 'Saying', 2),
  ('💰🌳❌', array['money doesnt grow on trees','money does not grow on trees'], 'Saying', 3),
  ('🦵💥🎭', array['break a leg'], 'Saying', 2),
  ('🐴🛒', array['cart before the horse','putting the cart before the horse','dont put the cart before the horse'], 'Saying', 3),
  ('🔥⛽', array['add fuel to the fire','fuel to the fire'], 'Saying', 3),
  ('🍎📅👨‍⚕️', array['an apple a day','an apple a day keeps the doctor away','apple a day'], 'Saying', 3),
  ('⏰=💰', array['time is money'], 'Saying', 1),
  ('🌙🔵', array['once in a blue moon','blue moon'], 'Saying', 2),
  ('🐑⚫', array['black sheep','the black sheep'], 'Saying', 1),
  ('🦄🌈✨', array['unicorn'], 'Creature', 1),
  ('🐢🐇🏁', array['the tortoise and the hare','tortoise and the hare'], 'Story', 2),
  ('🌌🚀👨‍🚀🌕', array['moon landing','apollo 11','apollo eleven'], 'History', 2),
  ('💌🌹🕯️🍝', array['date night','romantic dinner','candlelit dinner','candlelight dinner'], 'Us', 1),
  ('💻🎧🌍❤️', array['long distance','long distance relationship','ldr'], 'Us', 2),
  ('🚿🎤🎵', array['singing in the shower','shower singing'], 'Everyday', 2),
  ('📱🔋🪫', array['low battery','dead battery'], 'Everyday', 1),
  ('🛌💤🌙', array['good night','goodnight','sleep','bedtime'], 'Everyday', 1),
  ('🍿📺🛋️', array['movie night'], 'Us', 1),
  ('📚👓🤓', array['bookworm','nerd'], 'Everyday', 1),
  ('☔🌞🌈', array['rainbow'], 'Nature', 1),
  ('⚽🏆🌍', array['world cup','fifa world cup'], 'Sport', 1),
  ('🏀⛹️🏆🇺🇸', array['nba','basketball'], 'Sport', 2),
  ('🎸🥁🎤🤘', array['rock band','rock','band'], 'Music', 1),
  ('🚲🏁🇫🇷🟡', array['tour de france'], 'Sport', 3),
  ('📶💻🌐', array['wifi','wi fi','internet'], 'Tech', 1),
  ('🐛👨‍💻🔍', array['debugging','bug','debug'], 'Tech', 2),
  ('☕👨‍💻🌙', array['all nighter','all nighter coding','coding at night','late night coding'], 'Tech', 2),
  ('🐍🔤🖥️', array['python'], 'Tech', 2),
  ('🎓🧢📜', array['graduation'], 'Occasion', 1),
  ('🔥🐦✨♻️', array['phoenix'], 'Creature', 2),
  ('🧛‍♂️🦇🌕🏰', array['dracula','vampire'], 'Creature', 2),
  ('🏠🎈👴🐕', array['up'], 'Movie', 3),
  ('🐱‍👤🥷🌙🏠', array['cat burglar','burglar'], 'Everyday', 2),
  ('💍💐⛪🤵👰', array['wedding','marriage'], 'Occasion', 1),
  ('🎅🎄🎁🦌', array['christmas'], 'Occasion', 1),
  ('🌙🕌⭐🍽️', array['ramadan','iftar'], 'Occasion', 1),
  ('🎆🥂🕛', array['new year','new years eve','happy new year'], 'Occasion', 1);

-- ---------------------------------------------------------------------------
-- Text helpers
-- ---------------------------------------------------------------------------
create or replace function public.em_norm(t text)
returns text language sql immutable set search_path = ''
as $$
  select regexp_replace(regexp_replace(lower(coalesce(t, '')), '^(the|a|an)\s+', ''), '[^[:alnum:]]', '', 'g');
$$;

create or replace function public.em_lev(a text, b text)
returns integer language plpgsql immutable set search_path = ''
as $$
declare
  la int := char_length(a); lb int := char_length(b);
  prev int[]; cur int[]; i int; j int; cost int;
begin
  if la = 0 then return lb; end if;
  if lb = 0 then return la; end if;
  prev := array(select generate_series(0, lb));
  for i in 1 .. la loop
    cur := array[i];
    for j in 1 .. lb loop
      cost := case when substr(a, i, 1) = substr(b, j, 1) then 0 else 1 end;
      cur := cur || least(prev[j + 1] + 1, cur[j] + 1, prev[j] + cost);
    end loop;
    prev := cur;
  end loop;
  return prev[lb + 1];
end;
$$;

-- Does the guess match any accepted answer? A small typo is forgiven on longer answers.
create or replace function public.em_match(p_guess text, p_answers jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare g text := public.em_norm(p_guess); a text; n text; allowed int;
begin
  if g = '' then return false; end if;
  for a in select e.value #>> '{}' from jsonb_array_elements(p_answers) as e loop
    n := public.em_norm(a);
    if g = n then return true; end if;
    allowed := case when char_length(n) <= 4 then 0 when char_length(n) <= 9 then 1 else 2 end;
    if allowed > 0 and public.em_lev(g, n) <= allowed then return true; end if;
  end loop;
  return false;
end;
$$;

create or replace function public.em_words(p_answer text)
returns jsonb language sql immutable set search_path = ''
as $$
  select coalesce(jsonb_agg(char_length(w)), '[]'::jsonb)
    from unnest(regexp_split_to_array(trim(regexp_replace(coalesce(p_answer, ''), '[^[:alnum:] ]', '', 'g')), '\s+')) as w;
$$;

-- "_ _ _ _ _   _ _ _ _ _ _" or, with the first letters given, "H _ _ _ _   P _ _ _ _ _".
create or replace function public.em_pattern(p_answer text, p_reveal boolean)
returns text language plpgsql immutable set search_path = ''
as $$
declare w text; out text := ''; k int;
begin
  for w in select x from unnest(regexp_split_to_array(trim(regexp_replace(coalesce(p_answer, ''), '[^[:alnum:] ]', '', 'g')), '\s+')) as x loop
    if out <> '' then out := out || '   '; end if;
    for k in 1 .. char_length(w) loop
      if k > 1 then out := out || ' '; end if;
      out := out || case when p_reveal and k = 1 then upper(substr(w, 1, 1)) else '_' end;
    end loop;
  end loop;
  return out;
end;
$$;
revoke all on function public.em_norm(text), public.em_lev(text, text), public.em_match(text, jsonb), public.em_words(text), public.em_pattern(text, boolean) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Writing your own puzzles
-- ---------------------------------------------------------------------------
create or replace function public.em_puzzle_add(p_emojis text, p_answer text, p_hint text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); v_room uuid; v_e text := trim(coalesce(p_emojis, '')); v_a text := trim(coalesce(p_answer, '')); v_h text := nullif(trim(coalesce(p_hint, '')), ''); v_id uuid;
begin
  select room_id into v_room from public.room_members where user_id = v_me;
  if v_room is null then raise exception 'no_room' using errcode = 'P0001'; end if;
  if char_length(v_e) < 1 or char_length(v_e) > 40 or v_e !~ '[^\x01-\x7f]' then raise exception 'bad_emojis' using errcode = 'P0001'; end if;
  if char_length(public.em_norm(v_a)) < 2 or char_length(v_a) > 50 then raise exception 'bad_answer' using errcode = 'P0001'; end if;
  if v_h is not null and char_length(v_h) > 60 then raise exception 'bad_hint' using errcode = 'P0001'; end if;
  if (select count(*) from public.em_puzzles where room_id = v_room and author = v_me) >= 30 then raise exception 'too_many' using errcode = 'P0001'; end if;
  if exists (select 1 from public.em_puzzles where room_id = v_room and author = v_me and emojis = v_e and public.em_norm(answer) = public.em_norm(v_a)) then raise exception 'duplicate' using errcode = 'P0001'; end if;
  insert into public.em_puzzles (room_id, author, emojis, answer, hint) values (v_room, v_me, v_e, v_a, v_h) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.em_puzzle_del(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.em_puzzles where id = p_id and author = (select auth.uid());
end;
$$;

-- How many each of you has written (you never see the other person's puzzles, only the count).
create or replace function public.em_own_counts()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid()); v_room uuid;
begin
  select room_id into v_room from public.room_members where user_id = v_me;
  return jsonb_build_object(
    'mine', (select count(*) from public.em_puzzles where room_id = v_room and author = v_me),
    'theirs', (select count(*) from public.em_puzzles where room_id = v_room and author <> v_me));
end;
$$;

-- ---------------------------------------------------------------------------
-- Rounds
-- ---------------------------------------------------------------------------
create or replace function public.em_round(p_plan jsonb, p_i integer, p_a uuid, p_b uuid, p_begins numeric)
returns jsonb language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'i', p_i, 'emojis', x.e ->> 'emojis', 'category', x.e ->> 'category', 'author', x.e -> 'author', 'kind', x.e ->> 'kind',
    'words', public.em_words(x.e -> 'answers' ->> 0), 'begins', p_begins, 'limit', 45, 'guessers', x.e -> 'guessers',
    'players', jsonb_build_object(
      p_a::text, jsonb_build_object('st', case when x.e -> 'guessers' ? (p_a::text) then 'guess' else 'watch' end, 'tries', 0, 'hints', 0, 'pts', 0),
      p_b::text, jsonb_build_object('st', case when x.e -> 'guessers' ? (p_b::text) then 'guess' else 'watch' end, 'tries', 0, 'hints', 0, 'pts', 0)))
  from (select p_plan -> p_i as e) x;
$$;

create or replace function public.em_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'em' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'em');
end;
$$;

-- Build the whole game: who guesses what, in which order.
create or replace function public.em_setup(p_match uuid, p_mode text, p_source text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches; v_own_a jsonb := '[]'::jsonb; v_own_b jsonb := '[]'::jsonb; v_built jsonb := '[]'::jsonb; v_all jsonb := '[]'::jsonb;
  v_cap int; v_need int; v_na int; v_nb int; i int; v_item jsonb; v_out jsonb := '[]'::jsonb; v_bi int := 0; v_first boolean := random() < 0.5; v_g jsonb; v_s jsonb;
begin
  if p_mode not in ('race', 'turns') or p_source not in ('built', 'own', 'mix') then raise exception 'bad_mode' using errcode = 'P0001'; end if;
  select * into m from public.game_matches where id = p_match;

  if p_source in ('own', 'mix') then
    v_cap := case when p_source = 'own' then 5 else 3 end;
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'own', 'pid', t.id, 'emojis', t.emojis, 'answers', jsonb_build_array(t.answer), 'category', 'Written for you', 'author', to_jsonb(t.author::text), 'hint', t.hint)), '[]'::jsonb)
      into v_own_a from (select * from public.em_puzzles where room_id = m.room_id and author = m.player_a order by (last_used is not null), last_used, random() limit v_cap) t;
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'own', 'pid', t.id, 'emojis', t.emojis, 'answers', jsonb_build_array(t.answer), 'category', 'Written for you', 'author', to_jsonb(t.author::text), 'hint', t.hint)), '[]'::jsonb)
      into v_own_b from (select * from public.em_puzzles where room_id = m.room_id and author = m.player_b order by (last_used is not null), last_used, random() limit v_cap) t;
    v_na := jsonb_array_length(v_own_a); v_nb := jsonb_array_length(v_own_b);
    if p_source = 'own' and (v_na < 3 or v_nb < 3) then raise exception 'need_puzzles' using errcode = 'P0001'; end if;
    update public.em_puzzles set last_used = now() where id in (select (e ->> 'pid')::uuid from jsonb_array_elements(v_own_a || v_own_b) as e);
  end if;
  v_na := jsonb_array_length(v_own_a); v_nb := jsonb_array_length(v_own_b);

  if p_source in ('built', 'mix') then
    v_need := 10 - (v_na + v_nb);
    -- forget what you have seen once most of the bank has been played
    if (select count(*) from public.em_seen where room_id = m.room_id) > (select count(*) from public.em_bank) - 14 then
      delete from public.em_seen where room_id = m.room_id;
    end if;
    select coalesce(jsonb_agg(jsonb_build_object('kind', 'built', 'bid', q.id, 'emojis', q.emojis, 'answers', to_jsonb(q.answers), 'category', q.category, 'level', q.level) order by q.level, q.r), '[]'::jsonb)
      into v_built
      from (select b.*, random() as r from public.em_bank b left join public.em_seen s on s.room_id = m.room_id and s.bank_id = b.id
             order by (s.bank_id is not null), random() limit v_need) q;
    insert into public.em_seen (room_id, bank_id) select m.room_id, (e ->> 'bid')::int from jsonb_array_elements(v_built) as e on conflict do nothing;
  end if;

  if p_source = 'own' then
    for i in 0 .. greatest(v_na, v_nb) - 1 loop
      if i < v_na then v_all := v_all || jsonb_build_array(v_own_a -> i); end if;
      if i < v_nb then v_all := v_all || jsonb_build_array(v_own_b -> i); end if;
    end loop;
  else
    v_all := v_built;
    if p_source = 'mix' then
      for v_item in select e from jsonb_array_elements(v_own_a || v_own_b) as e order by random() loop
        v_all := jsonb_insert(v_all, array[floor(random() * (jsonb_array_length(v_all) + 1))::int::text], v_item);
      end loop;
    end if;
  end if;

  -- who guesses each round
  for i in 0 .. jsonb_array_length(v_all) - 1 loop
    v_item := v_all -> i;
    if v_item ->> 'kind' = 'own' then
      v_g := jsonb_build_array(case when (v_item ->> 'author')::uuid = m.player_a then m.player_b::text else m.player_a::text end);
    elsif p_mode = 'race' then
      v_g := jsonb_build_array(m.player_a::text, m.player_b::text);
    else
      v_g := jsonb_build_array(case when (v_bi % 2 = 0) = v_first then m.player_a::text else m.player_b::text end);
      v_bi := v_bi + 1;
    end if;
    v_out := v_out || jsonb_build_array(v_item || jsonb_build_object('guessers', v_g));
  end loop;

  v_s := jsonb_build_object('phase', 'play', 'mode', p_mode, 'source', p_source, 'n', jsonb_array_length(v_out),
    'score', jsonb_build_object(m.player_a::text, 0, m.player_b::text, 0),
    'cur', public.em_round(v_out, 0, m.player_a, m.player_b, extract(epoch from now()) + 6),
    'last', null, 'hist', '[]'::jsonb);
  insert into public.em_secret (match_id, plan, guesses) values (p_match, v_out, '{}'::jsonb)
    on conflict (match_id) do update set plan = excluded.plan, guesses = '{}'::jsonb;
  perform public.gm_set(p_match, v_s);
end;
$$;

create or replace function public.em_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state) values (p_room, 'em', p_a, p_b, p_a, '{}'::jsonb) returning id into v_id;
  perform public.em_setup(v_id, 'race', 'built');
  return v_id;
end;
$$;

-- Time is up: everybody still guessing fails.
create or replace function public.em_expire(s jsonb)
returns jsonb language plpgsql volatile set search_path = ''
as $$
declare cur jsonb := s -> 'cur'; k text;
begin
  if extract(epoch from now()) <= (cur ->> 'begins')::numeric + (cur ->> 'limit')::numeric then return s; end if;
  for k in select e.key from jsonb_each(cur -> 'players') as e loop
    if cur -> 'players' -> k ->> 'st' = 'guess' then cur := jsonb_set(cur, array['players', k, 'st'], '"failed"'); end if;
  end loop;
  return jsonb_set(s, '{cur}', cur);
end;
$$;

-- Save the round; if nobody is still guessing, score it and open the next one (or finish).
create or replace function public.em_settle(p_match uuid, p_state jsonb, p_guesses jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches; s jsonb := p_state; cur jsonb := p_state -> 'cur'; v_plan jsonb; v_i int; v_e jsonb; v_pa int; v_pb int; v_item jsonb; v_winner uuid;
begin
  select * into m from public.game_matches where id = p_match;
  if exists (select 1 from jsonb_each(cur -> 'players') as p where p.value ->> 'st' = 'guess') then
    update public.em_secret set guesses = p_guesses where match_id = p_match;
    perform public.gm_set(p_match, s);
    return;
  end if;
  select plan into v_plan from public.em_secret where match_id = p_match;
  v_i := (cur ->> 'i')::int;
  v_e := v_plan -> v_i;
  v_pa := (cur -> 'players' -> m.player_a::text ->> 'pts')::int;
  v_pb := (cur -> 'players' -> m.player_b::text ->> 'pts')::int;
  s := jsonb_set(s, array['score', m.player_a::text], to_jsonb((s -> 'score' ->> m.player_a::text)::int + v_pa));
  s := jsonb_set(s, array['score', m.player_b::text], to_jsonb((s -> 'score' ->> m.player_b::text)::int + v_pb));
  v_item := jsonb_build_object('emojis', v_e ->> 'emojis', 'answer', v_e -> 'answers' ->> 0, 'author', v_e -> 'author', 'kind', v_e ->> 'kind',
    'pts', jsonb_build_object(m.player_a::text, v_pa, m.player_b::text, v_pb),
    'got', jsonb_build_object(m.player_a::text, cur -> 'players' -> m.player_a::text ->> 'st' = 'solved', m.player_b::text, cur -> 'players' -> m.player_b::text ->> 'st' = 'solved'));
  s := jsonb_set(s, '{hist}', (s -> 'hist') || jsonb_build_array(v_item));
  s := jsonb_set(s, '{last}', v_item);
  if v_i + 1 >= jsonb_array_length(v_plan) then
    s := jsonb_set(s, '{phase}', '"done"');
    v_pa := (s -> 'score' ->> m.player_a::text)::int; v_pb := (s -> 'score' ->> m.player_b::text)::int;
    v_winner := case when v_pa > v_pb then m.player_a when v_pb > v_pa then m.player_b else null end;
    perform public.game_finish(p_match, v_winner, s);
    return;
  end if;
  s := jsonb_set(s, '{cur}', public.em_round(v_plan, v_i + 1, m.player_a, m.player_b, extract(epoch from now()) + 6));
  update public.em_secret set guesses = '{}'::jsonb where match_id = p_match;
  perform public.gm_set(p_match, s);
end;
$$;

-- ---------------------------------------------------------------------------
-- Playing
-- ---------------------------------------------------------------------------
create or replace function public.em_guess(p_match uuid, p_text text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.em_open(p_match); v_me uuid := (select auth.uid());
  s jsonb; cur jsonb; v_st jsonb; v_e jsonb; v_g jsonb; v_now numeric := extract(epoch from now()); v_remain numeric; v_pts int; v_first boolean; v_tries int; v_txt text := left(trim(coalesce(p_text, '')), 60);
begin
  s := public.em_expire(m.state);
  cur := s -> 'cur';
  v_st := cur -> 'players' -> v_me::text;
  if v_st is null then raise exception 'not_in_game' using errcode = 'P0001'; end if;
  select guesses into v_g from public.em_secret where match_id = p_match for update;
  if v_st ->> 'st' <> 'guess' then
    perform public.em_settle(p_match, s, v_g);   -- the clock may just have run out
    return;
  end if;
  if v_now < (cur ->> 'begins')::numeric then raise exception 'not_started' using errcode = 'P0001'; end if;
  if v_txt = '' then raise exception 'empty_guess' using errcode = 'P0001'; end if;
  select plan -> (cur ->> 'i')::int into v_e from public.em_secret where match_id = p_match;
  v_tries := (v_st ->> 'tries')::int;

  if public.em_match(v_txt, v_e -> 'answers') then
    v_remain := greatest(0, (cur ->> 'limit')::numeric - (v_now - (cur ->> 'begins')::numeric));
    v_first := s ->> 'mode' = 'race' and v_e ->> 'kind' = 'built'
      and not exists (select 1 from jsonb_each(cur -> 'players') as p where p.value ->> 'st' = 'solved');
    v_pts := greatest(10, 60 + floor(40 * v_remain / (cur ->> 'limit')::numeric)::int - 10 * (v_st ->> 'hints')::int - 5 * v_tries + case when v_first then 10 else 0 end);
    cur := jsonb_set(cur, array['players', v_me::text], jsonb_build_object('st', 'solved', 'tries', v_tries, 'hints', (v_st ->> 'hints')::int, 'pts', v_pts));
  else
    v_g := jsonb_set(v_g, array[v_me::text], coalesce(v_g -> v_me::text, '[]'::jsonb) || to_jsonb(v_txt), true);
    v_tries := v_tries + 1;
    cur := jsonb_set(cur, array['players', v_me::text], jsonb_build_object('st', case when v_tries >= 3 then 'failed' else 'guess' end, 'tries', v_tries, 'hints', (v_st ->> 'hints')::int, 'pts', 0));
  end if;
  s := jsonb_set(s, '{cur}', cur);
  perform public.em_settle(p_match, s, v_g);
end;
$$;

create or replace function public.em_hint(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.em_open(p_match); v_me uuid := (select auth.uid());
  s jsonb := m.state; cur jsonb := m.state -> 'cur'; v_st jsonb := m.state -> 'cur' -> 'players' -> (v_me::text);
begin
  if v_st is null or v_st ->> 'st' <> 'guess' then raise exception 'not_guessing' using errcode = 'P0001'; end if;
  if extract(epoch from now()) < (cur ->> 'begins')::numeric then raise exception 'not_started' using errcode = 'P0001'; end if;
  if (v_st ->> 'hints')::int >= 2 then raise exception 'no_more_hints' using errcode = 'P0001'; end if;
  cur := jsonb_set(cur, array['players', v_me::text, 'hints'], to_jsonb((v_st ->> 'hints')::int + 1));
  perform public.gm_set(p_match, jsonb_set(s, '{cur}', cur));
end;
$$;

-- Either of you may call this now and then: it applies the clock and opens the next round.
create or replace function public.em_check(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare m public.game_matches := public.em_open(p_match); s jsonb; v_g jsonb;
begin
  s := public.em_expire(m.state);
  if s = m.state then return; end if;
  select guesses into v_g from public.em_secret where match_id = p_match for update;
  perform public.em_settle(p_match, s, v_g);
end;
$$;

-- What only you may see: your hints, your wrong guesses, and (if you wrote the puzzle) the answer and their guesses.
create or replace function public.em_view(p_match uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid()); m public.game_matches; cur jsonb; v_e jsonb; v_g jsonb; v_st jsonb; v_lv int; v_hints jsonb := '[]'::jsonb; v_ans text; v_cat text; v_other text; v_author boolean;
begin
  select * into m from public.game_matches where id = p_match and game = 'em';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then return null; end if;
  cur := m.state -> 'cur';
  select plan -> (cur ->> 'i')::int, guesses into v_e, v_g from public.em_secret where match_id = p_match;
  v_st := cur -> 'players' -> v_me::text;
  v_lv := coalesce((v_st ->> 'hints')::int, 0);
  v_ans := v_e -> 'answers' ->> 0;
  v_author := (v_e ->> 'author') is not null and (v_e ->> 'author')::uuid = v_me;
  v_other := case when v_me = m.player_a then m.player_b::text else m.player_a::text end;
  if v_lv >= 1 then
    v_hints := v_hints || to_jsonb(coalesce(case when v_e ->> 'kind' = 'own' then v_e ->> 'hint' end, v_e ->> 'category') || '   ' || public.em_pattern(v_ans, false));
  end if;
  if v_lv >= 2 then v_hints := v_hints || to_jsonb(public.em_pattern(v_ans, true)); end if;
  return jsonb_build_object(
    'hints', v_hints,
    'mine', coalesce(v_g -> v_me::text, '[]'::jsonb),
    'theirs', case when v_author or (m.state ->> 'mode' = 'turns') then coalesce(v_g -> v_other, '[]'::jsonb) else '[]'::jsonb end,
    'answer', case when v_author then to_jsonb(v_ans) else null end);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
  v_w text;
begin
  v_def := replace(v_def, 'if v_game = ''mm'' then return public.mm_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''mm'' then return public.mm_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''em'' then return public.em_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''mm'', ''cb'', ''bw'', ''st'', ''kp''', 'not in (''em'', ''mm'', ''cb'', ''bw'', ''st'', ''kp''');
  if position('em_create' in v_def) = 0 or position('''em'', ''mm''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;

  v_w := pg_get_functiondef('public.game_accept_invite(uuid)'::regprocedure);
  v_w := replace(v_w, 'elsif v_game = ''od'' and v_mode is not null then perform public.od_set_mode(v_id, v_mode);',
    'elsif v_game = ''od'' and v_mode is not null then perform public.od_set_mode(v_id, v_mode);' || chr(10) ||
    '  elsif v_game = ''em'' then perform public.em_setup(v_id, coalesce(v_mode, ''race''), coalesce(v_diff, ''built''));');
  if position('em_setup' in v_w) = 0 then raise exception 'game_accept_invite patch did not apply'; end if;
  execute v_w;
end
$do$;

revoke all on function public.em_puzzle_add(text, text, text), public.em_puzzle_del(uuid), public.em_own_counts(), public.em_round(jsonb, integer, uuid, uuid, numeric),
  public.em_open(uuid), public.em_setup(uuid, text, text), public.em_create(uuid, uuid, uuid), public.em_expire(jsonb), public.em_settle(uuid, jsonb, jsonb),
  public.em_guess(uuid, text), public.em_hint(uuid), public.em_check(uuid), public.em_view(uuid) from public, anon, authenticated;
grant execute on function public.em_puzzle_add(text, text, text), public.em_puzzle_del(uuid), public.em_own_counts(),
  public.em_guess(uuid, text), public.em_hint(uuid), public.em_check(uuid), public.em_view(uuid) to authenticated;
