-- April 0013 — Lamplight: a quiet night of questions on the sofa.
--
-- A "night" is a run of cards. For each card you both answer in secret (a sealed round); nothing is
-- shown until both of you have sealed, then it flips over for both. No points, no winner, no timer.
-- The wording of the cards lives in the app (src/features/lamplight/cards.ts); the database only knows
-- a deck's size, deals each card at most once per couple until a deck runs out, and guards the secrets.
-- All access is through the lamp_* functions. The tables have no client grants.

create table public.lamp_decks (
  deck text primary key,
  size integer not null check (size > 0)
);
insert into public.lamp_decks (deck, size) values ('small', 30), ('midnight', 30), ('either', 30);
alter table public.lamp_decks enable row level security;
revoke all on public.lamp_decks from public, anon, authenticated;

create table public.lamp_nights (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  started_by  uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'active' check (status in ('active', 'closed')),
  rounds_done integer not null default 0,
  xp          jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  closed_at   timestamptz
);
create unique index lamp_one_active_night on public.lamp_nights (room_id) where status = 'active';

create table public.lamp_rounds (
  id         uuid primary key default gen_random_uuid(),
  night_id   uuid not null references public.lamp_nights (id) on delete cascade,
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  n          integer not null,
  deck       text not null references public.lamp_decks (deck),
  idx        integer not null check (idx >= 0),
  status     text not null default 'open' check (status in ('open', 'revealed', 'skipped')),
  kept       boolean not null default false,
  created_at timestamptz not null default now(),
  unique (night_id, n)
);

create table public.lamp_answers (
  round_id  uuid not null references public.lamp_rounds (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  body      text not null default '' check (char_length(body) <= 400),
  choice    smallint check (choice in (0, 1)),
  sealed_at timestamptz not null default now(),
  primary key (round_id, user_id)
);

create table public.lamp_stamps (
  round_id uuid not null references public.lamp_rounds (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  stamp    text not null check (stamp in ('same', 'more', 'laugh', 'heart')),
  primary key (round_id, user_id)
);

create table public.lamp_seen (
  room_id uuid not null references public.shared_rooms (id) on delete cascade,
  deck    text not null references public.lamp_decks (deck),
  idx     integer not null,
  primary key (room_id, deck, idx)
);

alter table public.lamp_nights  enable row level security;
alter table public.lamp_rounds  enable row level security;
alter table public.lamp_answers enable row level security;
alter table public.lamp_stamps  enable row level security;
alter table public.lamp_seen    enable row level security;
revoke all on public.lamp_nights, public.lamp_rounds, public.lamp_answers, public.lamp_stamps, public.lamp_seen from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- The caller's room, or an error.
create or replace function public.lamp_room()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid()) limit 1;
  if v_room is null then raise exception 'not_a_member' using errcode = 'P0001'; end if;
  return v_room;
end;
$$;

-- An active night in the caller's room.
create or replace function public.lamp_night_of(p_night uuid)
returns public.lamp_nights
language plpgsql
stable
security definer
set search_path = ''
as $$
declare n public.lamp_nights;
begin
  select * into n from public.lamp_nights where id = p_night and room_id = public.lamp_room();
  if n.id is null then raise exception 'no_such_night' using errcode = 'P0001'; end if;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lighting the lamp: starts a night, or joins the one already going.
-- ---------------------------------------------------------------------------
create or replace function public.lamp_start()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.lamp_room();
  v_id   uuid;
begin
  select id into v_id from public.lamp_nights where room_id = v_room and status = 'active';
  if v_id is not null then return v_id; end if;
  insert into public.lamp_nights (room_id, started_by) values (v_room, (select auth.uid())) returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- A new card from a deck. Never a card you have already had, until the deck runs out.
-- ---------------------------------------------------------------------------
create or replace function public.lamp_deal(p_night uuid, p_deck text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  n      public.lamp_nights := public.lamp_night_of(p_night);
  v_size integer;
  v_idx  integer;
  v_id   uuid;
begin
  if n.status <> 'active' then raise exception 'night_over' using errcode = 'P0001'; end if;
  select size into v_size from public.lamp_decks where deck = p_deck;
  if v_size is null then raise exception 'no_such_deck' using errcode = 'P0001'; end if;
  if exists (select 1 from public.lamp_rounds where night_id = p_night and status = 'open') then
    raise exception 'round_open' using errcode = 'P0001';
  end if;
  select i into v_idx from generate_series(0, v_size - 1) i
   where not exists (select 1 from public.lamp_seen s where s.room_id = n.room_id and s.deck = p_deck and s.idx = i)
   order by random() limit 1;
  if v_idx is null then
    delete from public.lamp_seen where room_id = n.room_id and deck = p_deck;   -- you have had every card: shuffle them back in
    v_idx := floor(random() * v_size)::integer;
  end if;
  insert into public.lamp_seen (room_id, deck, idx) values (n.room_id, p_deck, v_idx) on conflict do nothing;
  insert into public.lamp_rounds (night_id, room_id, n, deck, idx)
  values (p_night, n.room_id, coalesce((select max(r.n) from public.lamp_rounds r where r.night_id = p_night), 0) + 1, p_deck, v_idx)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Sealing your answer. It cannot be changed afterwards. When both are in, the card flips.
-- ---------------------------------------------------------------------------
create or replace function public.lamp_seal(p_round uuid, p_body text, p_choice smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      public.lamp_rounds;
  v_me   uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
begin
  select * into r from public.lamp_rounds where id = p_round and room_id = public.lamp_room() for update;
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.status <> 'open' then raise exception 'round_closed' using errcode = 'P0001'; end if;
  if char_length(v_body) > 400 then raise exception 'too_long' using errcode = 'P0001'; end if;
  if r.deck = 'either' then
    if p_choice is null or p_choice not in (0, 1) then raise exception 'pick_one' using errcode = 'P0001'; end if;
  else
    if v_body = '' then raise exception 'write_something' using errcode = 'P0001'; end if;
    p_choice := null;
  end if;
  if exists (select 1 from public.lamp_answers where round_id = p_round and user_id = v_me) then
    raise exception 'already_sealed' using errcode = 'P0001';
  end if;
  insert into public.lamp_answers (round_id, user_id, body, choice) values (p_round, v_me, v_body, p_choice);
  if (select count(*) from public.lamp_answers where round_id = p_round) >= 2 then
    update public.lamp_rounds set status = 'revealed' where id = p_round;
    update public.lamp_nights set rounds_done = rounds_done + 1 where id = r.night_id;
  end if;
end;
$$;

-- Skipping a card throws away whatever was sealed.
create or replace function public.lamp_skip(p_round uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare r public.lamp_rounds;
begin
  select * into r from public.lamp_rounds where id = p_round and room_id = public.lamp_room() for update;
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.status <> 'open' then return; end if;
  delete from public.lamp_answers where round_id = p_round;
  update public.lamp_rounds set status = 'skipped' where id = p_round;
end;
$$;

create or replace function public.lamp_stamp(p_round uuid, p_stamp text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare r public.lamp_rounds;
begin
  select * into r from public.lamp_rounds where id = p_round and room_id = public.lamp_room();
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.status <> 'revealed' then raise exception 'not_revealed' using errcode = 'P0001'; end if;
  insert into public.lamp_stamps (round_id, user_id, stamp) values (p_round, (select auth.uid()), p_stamp)
  on conflict (round_id, user_id) do update set stamp = excluded.stamp;
end;
$$;

-- Keeping a card puts it in the shared jar (either of you can put it in or take it out).
create or replace function public.lamp_keep(p_round uuid, p_keep boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare r public.lamp_rounds;
begin
  select * into r from public.lamp_rounds where id = p_round and room_id = public.lamp_room();
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.status <> 'revealed' then raise exception 'not_revealed' using errcode = 'P0001'; end if;
  update public.lamp_rounds set kept = p_keep where id = p_round;
end;
$$;

-- Saying goodnight closes the night. A night with at least three cards read together gives each of
-- you +30 XP, once (within your own allowance for the evening). It never depends on how it went.
create or replace function public.lamp_end(p_night uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  n   public.lamp_nights := public.lamp_night_of(p_night);
  v_x jsonb := '{}'::jsonb;
  u   uuid;
begin
  if n.status = 'closed' then return n.xp; end if;
  update public.lamp_nights set status = 'closed', closed_at = now() where id = p_night;
  if n.rounds_done >= 3 then
    for u in select user_id from public.room_members where room_id = n.room_id loop
      v_x := v_x || jsonb_build_object(u::text, public.grant_game_xp(n.room_id, u, 30));
    end loop;
    update public.lamp_nights set xp = v_x where id = p_night;
  end if;
  return v_x;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the screen shows. The partner's answer is only included once the card has flipped.
-- ---------------------------------------------------------------------------
create or replace function public.lamp_state(p_night uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  n      public.lamp_nights := public.lamp_night_of(p_night);
  v_me   uuid := (select auth.uid());
  v_opp  uuid;
  r      public.lamp_rounds;
  v_mine public.lamp_answers;
  v_thr  public.lamp_answers;
  v_rev  boolean;
  v_round jsonb := null;
begin
  select user_id into v_opp from public.room_members where room_id = n.room_id and user_id <> v_me limit 1;
  select * into r from public.lamp_rounds where night_id = p_night order by n desc limit 1;
  if r.id is not null then
    v_rev := r.status = 'revealed';
    select * into v_mine from public.lamp_answers where round_id = r.id and user_id = v_me;
    select * into v_thr  from public.lamp_answers where round_id = r.id and user_id = v_opp;
    v_round := jsonb_build_object(
      'id', r.id, 'n', r.n, 'deck', r.deck, 'idx', r.idx, 'status', r.status, 'kept', r.kept,
      'mine', jsonb_build_object('sealed', v_mine.round_id is not null, 'body', v_mine.body, 'choice', v_mine.choice),
      'theirs', case when v_rev
                  then jsonb_build_object('sealed', true, 'body', v_thr.body, 'choice', v_thr.choice)
                  else jsonb_build_object('sealed', v_thr.round_id is not null) end,
      'stamps', coalesce((select jsonb_object_agg(s.user_id::text, s.stamp) from public.lamp_stamps s where s.round_id = r.id), '{}'::jsonb));
  end if;
  return jsonb_build_object('night', jsonb_build_object('id', n.id, 'status', n.status, 'cards', n.rounds_done, 'xp', n.xp, 'startedBy', n.started_by), 'round', v_round);
end;
$$;

-- For the Arcade and Home: is a night going, how did the last one go, how many cards are in the jar.
create or replace function public.lamp_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_room uuid := public.lamp_room();
  a      public.lamp_nights;
  l      public.lamp_nights;
begin
  select * into a from public.lamp_nights where room_id = v_room and status = 'active';
  select * into l from public.lamp_nights where room_id = v_room and status = 'closed' order by closed_at desc limit 1;
  return jsonb_build_object(
    'active', case when a.id is null then null else jsonb_build_object('id', a.id, 'startedBy', a.started_by, 'cards', a.rounds_done) end,
    'last',   case when l.id is null then null else jsonb_build_object('closedAt', l.closed_at, 'cards', l.rounds_done, 'xp', l.xp) end,
    'kept',   (select count(*) from public.lamp_rounds where room_id = v_room and kept));
end;
$$;

-- The jar: every card you kept, with both answers.
create or replace function public.lamp_jar()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_room uuid := public.lamp_room();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'deck', r.deck, 'idx', r.idx, 'at', r.created_at,
             'answers', (select jsonb_object_agg(a.user_id::text, jsonb_build_object('body', a.body, 'choice', a.choice)) from public.lamp_answers a where a.round_id = r.id),
             'stamps', coalesce((select jsonb_object_agg(s.user_id::text, s.stamp) from public.lamp_stamps s where s.round_id = r.id), '{}'::jsonb))
           order by r.created_at desc)
      from public.lamp_rounds r where r.room_id = v_room and r.kept and r.status = 'revealed'), '[]'::jsonb);
end;
$$;

revoke all on function public.lamp_room(), public.lamp_night_of(uuid) from public, anon, authenticated;
revoke all on function public.lamp_start(), public.lamp_deal(uuid, text), public.lamp_seal(uuid, text, smallint), public.lamp_skip(uuid),
  public.lamp_stamp(uuid, text), public.lamp_keep(uuid, boolean), public.lamp_end(uuid), public.lamp_state(uuid),
  public.lamp_overview(), public.lamp_jar() from public, anon, authenticated;
grant execute on function public.lamp_start(), public.lamp_deal(uuid, text), public.lamp_seal(uuid, text, smallint), public.lamp_skip(uuid),
  public.lamp_stamp(uuid, text), public.lamp_keep(uuid, boolean), public.lamp_end(uuid), public.lamp_state(uuid),
  public.lamp_overview(), public.lamp_jar() to authenticated;
