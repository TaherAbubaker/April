-- April 0014 — Meet in the Middle and Real or Rumor.
--
-- Meet in the Middle: each round you both secretly type a word. If they match you're done; if not,
-- both words are shown and the next round you both type a word that sits between them.
-- Real or Rumor: take turns telling a short story, true or made up. The other guesses which.
--
-- Both are cooperative-ish and quiet: no leaderboard entry, a finished game is worth +12 XP each
-- (inside your nightly allowance). Tables have no client grants; everything goes through RPCs, and
-- the secret half of a round (the other person's word, whether a story is true) is only returned once
-- it has been revealed.

-- ---------------------------------------------------------------------------
-- Meet in the Middle
-- ---------------------------------------------------------------------------
create table public.mim_games (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  started_by  uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'active' check (status in ('active', 'matched', 'ended')),
  round       integer not null default 1,
  word        text,
  xp          jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create unique index mim_one_active on public.mim_games (room_id) where status = 'active';

create table public.mim_words (
  game_id uuid not null references public.mim_games (id) on delete cascade,
  round   integer not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  word    text not null check (char_length(word) between 1 and 24),
  primary key (game_id, round, user_id)
);

-- ---------------------------------------------------------------------------
-- Real or Rumor
-- ---------------------------------------------------------------------------
create table public.ror_games (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  started_by  uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'active' check (status in ('active', 'ended')),
  xp          jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create unique index ror_one_active on public.ror_games (room_id) where status = 'active';

create table public.ror_rounds (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.ror_games (id) on delete cascade,
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  n          integer not null,
  teller     uuid not null references public.profiles (id) on delete cascade,
  story      text not null check (char_length(story) between 1 and 600),
  is_true    boolean not null,
  guess      text check (guess in ('real', 'rumor')),
  kept       boolean not null default false,
  created_at timestamptz not null default now(),
  unique (game_id, n)
);

alter table public.mim_games  enable row level security;
alter table public.mim_words  enable row level security;
alter table public.ror_games  enable row level security;
alter table public.ror_rounds enable row level security;
revoke all on public.mim_games, public.mim_words, public.ror_games, public.ror_rounds from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Meet in the Middle: functions
-- ---------------------------------------------------------------------------
create or replace function public.mim_start()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.lamp_room();
  v_id   uuid;
begin
  select id into v_id from public.mim_games where room_id = v_room and status = 'active';
  if v_id is not null then return v_id; end if;
  insert into public.mim_games (room_id, started_by) values (v_room, (select auth.uid())) returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.mim_submit(p_game uuid, p_word text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g      public.mim_games;
  v_me   uuid := (select auth.uid());
  v_word text := btrim(regexp_replace(coalesce(p_word, ''), '\s+', ' ', 'g'));
  v_a    text;
  v_b    text;
  u      uuid;
  v_x    jsonb := '{}'::jsonb;
begin
  select * into g from public.mim_games where id = p_game and room_id = public.lamp_room() for update;
  if g.id is null then raise exception 'no_such_game' using errcode = 'P0001'; end if;
  if g.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  if char_length(v_word) < 1 then raise exception 'write_something' using errcode = 'P0001'; end if;
  if char_length(v_word) > 24 then raise exception 'too_long' using errcode = 'P0001'; end if;
  if exists (select 1 from public.mim_words where game_id = p_game and round = g.round and user_id = v_me) then
    raise exception 'already_sealed' using errcode = 'P0001';
  end if;
  insert into public.mim_words (game_id, round, user_id, word) values (p_game, g.round, v_me, v_word);
  if (select count(*) from public.mim_words where game_id = p_game and round = g.round) < 2 then return; end if;

  select lower(btrim(regexp_replace(word, '[^[:alnum:] ]', '', 'g'))) into v_a from public.mim_words where game_id = p_game and round = g.round order by user_id limit 1;
  select lower(btrim(regexp_replace(word, '[^[:alnum:] ]', '', 'g'))) into v_b from public.mim_words where game_id = p_game and round = g.round order by user_id desc limit 1;
  if v_a = v_b and v_a <> '' then
    for u in select user_id from public.room_members where room_id = g.room_id loop
      v_x := v_x || jsonb_build_object(u::text, public.grant_game_xp(g.room_id, u, 12));
    end loop;
    update public.mim_games set status = 'matched', word = v_word, xp = v_x, finished_at = now() where id = p_game;
  elsif g.round >= 8 then
    update public.mim_games set status = 'ended', finished_at = now() where id = p_game;
  else
    update public.mim_games set round = round + 1 where id = p_game;
  end if;
end;
$$;

-- Giving up ends the game with no result.
create or replace function public.mim_end(p_game uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.mim_games set status = 'ended', finished_at = now()
   where id = p_game and room_id = public.lamp_room() and status = 'active';
end;
$$;

create or replace function public.mim_state(p_game uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g     public.mim_games;
  v_me  uuid := (select auth.uid());
  v_cur jsonb;
begin
  select * into g from public.mim_games where id = p_game and room_id = public.lamp_room();
  if g.id is null then raise exception 'no_such_game' using errcode = 'P0001'; end if;
  v_cur := jsonb_build_object(
    'round', g.round,
    'mine', (select word from public.mim_words where game_id = p_game and round = g.round and user_id = v_me),
    'theirsSealed', exists (select 1 from public.mim_words where game_id = p_game and round = g.round and user_id <> v_me));
  return jsonb_build_object(
    'game', jsonb_build_object('id', g.id, 'status', g.status, 'round', g.round, 'word', g.word, 'xp', g.xp, 'startedBy', g.started_by),
    'current', case when g.status = 'active' then v_cur else null end,
    'history', coalesce((
      select jsonb_agg(h.r order by h.n)
        from (select w.round as n, jsonb_build_object('round', w.round, 'words', jsonb_object_agg(w.user_id::text, w.word)) as r
                from public.mim_words w
               where w.game_id = p_game
                 and (w.round < g.round or g.status <> 'active')
               group by w.round) h), '[]'::jsonb));
end;
$$;

-- ---------------------------------------------------------------------------
-- Real or Rumor: functions
-- ---------------------------------------------------------------------------
create or replace function public.ror_start()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.lamp_room();
  v_id   uuid;
begin
  select id into v_id from public.ror_games where room_id = v_room and status = 'active';
  if v_id is not null then return v_id; end if;
  insert into public.ror_games (room_id, started_by) values (v_room, (select auth.uid())) returning id into v_id;
  return v_id;
end;
$$;

-- Tell a story (true or made up). You tell first if you started the game, then you take turns.
create or replace function public.ror_tell(p_game uuid, p_story text, p_true boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  g       public.ror_games;
  v_me    uuid := (select auth.uid());
  v_story text := btrim(coalesce(p_story, ''));
  v_last  public.ror_rounds;
  v_next  uuid;
begin
  select * into g from public.ror_games where id = p_game and room_id = public.lamp_room() for update;
  if g.id is null then raise exception 'no_such_game' using errcode = 'P0001'; end if;
  if g.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  if p_true is null then raise exception 'pick_one' using errcode = 'P0001'; end if;
  if char_length(v_story) < 1 then raise exception 'write_something' using errcode = 'P0001'; end if;
  if char_length(v_story) > 600 then raise exception 'too_long' using errcode = 'P0001'; end if;
  select * into v_last from public.ror_rounds where game_id = p_game order by n desc limit 1;
  if v_last.id is not null and v_last.guess is null then raise exception 'round_open' using errcode = 'P0001'; end if;
  v_next := case when v_last.id is null then g.started_by
                 else (select user_id from public.room_members where room_id = g.room_id and user_id <> v_last.teller limit 1) end;
  if v_me <> v_next then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  insert into public.ror_rounds (game_id, room_id, n, teller, story, is_true)
  values (p_game, g.room_id, coalesce(v_last.n, 0) + 1, v_me, v_story, p_true);
end;
$$;

create or replace function public.ror_guess(p_round uuid, p_guess text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare r public.ror_rounds;
begin
  select * into r from public.ror_rounds where id = p_round and room_id = public.lamp_room() for update;
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.teller = (select auth.uid()) then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if r.guess is not null then raise exception 'round_closed' using errcode = 'P0001'; end if;
  if p_guess not in ('real', 'rumor') then raise exception 'pick_one' using errcode = 'P0001'; end if;
  update public.ror_rounds set guess = p_guess where id = p_round;
end;
$$;

create or replace function public.ror_keep(p_round uuid, p_keep boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ror_rounds set kept = p_keep
   where id = p_round and room_id = public.lamp_room() and guess is not null and is_true;
end;
$$;

-- Ending the game: at least four stories told gives each of you +12 XP, once.
create or replace function public.ror_end(p_game uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  g   public.ror_games;
  v_n integer;
  v_x jsonb := '{}'::jsonb;
  u   uuid;
begin
  select * into g from public.ror_games where id = p_game and room_id = public.lamp_room() for update;
  if g.id is null then raise exception 'no_such_game' using errcode = 'P0001'; end if;
  if g.status = 'ended' then return g.xp; end if;
  select count(*) into v_n from public.ror_rounds where game_id = p_game and guess is not null;
  if v_n >= 4 then
    for u in select user_id from public.room_members where room_id = g.room_id loop
      v_x := v_x || jsonb_build_object(u::text, public.grant_game_xp(g.room_id, u, 12));
    end loop;
  end if;
  update public.ror_games set status = 'ended', finished_at = now(), xp = v_x where id = p_game;
  return v_x;
end;
$$;

-- What the screen shows. Whether the open story is true is only included for the teller.
create or replace function public.ror_state(p_game uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  g    public.ror_games;
  v_me uuid := (select auth.uid());
begin
  select * into g from public.ror_games where id = p_game and room_id = public.lamp_room();
  if g.id is null then raise exception 'no_such_game' using errcode = 'P0001'; end if;
  return jsonb_build_object(
    'game', jsonb_build_object('id', g.id, 'status', g.status, 'xp', g.xp, 'startedBy', g.started_by),
    'rounds', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'n', r.n, 'teller', r.teller, 'story', r.story, 'guess', r.guess, 'kept', r.kept,
               'isTrue', case when r.guess is not null or r.teller = v_me then r.is_true else null end)
             order by r.n)
        from public.ror_rounds r where r.game_id = p_game), '[]'::jsonb));
end;
$$;

-- For the Arcade and Home.
create or replace function public.mini_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.lamp_room();
  ma public.mim_games; ml public.mim_games;
  ra public.ror_games; rl public.ror_games;
begin
  select * into ma from public.mim_games where room_id = v_room and status = 'active';
  select * into ml from public.mim_games where room_id = v_room and status <> 'active' order by finished_at desc limit 1;
  select * into ra from public.ror_games where room_id = v_room and status = 'active';
  select * into rl from public.ror_games where room_id = v_room and status = 'ended' order by finished_at desc limit 1;
  return jsonb_build_object(
    'mim', jsonb_build_object(
      'active', case when ma.id is null then null else jsonb_build_object('id', ma.id, 'startedBy', ma.started_by, 'round', ma.round) end,
      'last', case when ml.id is null then null else jsonb_build_object('at', ml.finished_at, 'status', ml.status, 'word', ml.word, 'rounds', ml.round, 'xp', ml.xp) end),
    'ror', jsonb_build_object(
      'active', case when ra.id is null then null else jsonb_build_object('id', ra.id, 'startedBy', ra.started_by) end,
      'last', case when rl.id is null then null else jsonb_build_object('at', rl.finished_at, 'rounds', (select count(*) from public.ror_rounds where game_id = rl.id and guess is not null), 'xp', rl.xp) end));
end;
$$;

revoke all on function public.mim_start(), public.mim_submit(uuid, text), public.mim_end(uuid), public.mim_state(uuid),
  public.ror_start(), public.ror_tell(uuid, text, boolean), public.ror_guess(uuid, text), public.ror_keep(uuid, boolean),
  public.ror_end(uuid), public.ror_state(uuid), public.mini_overview() from public, anon, authenticated;
grant execute on function public.mim_start(), public.mim_submit(uuid, text), public.mim_end(uuid), public.mim_state(uuid),
  public.ror_start(), public.ror_tell(uuid, text, boolean), public.ror_guess(uuid, text), public.ror_keep(uuid, boolean),
  public.ror_end(uuid), public.ror_state(uuid), public.mini_overview() to authenticated;
