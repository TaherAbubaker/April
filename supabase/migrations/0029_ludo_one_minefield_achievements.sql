-- April 0029
--   1. Ludo: a one, like a six, brings a token out.
--   2. Minefield (ms): minesweeper on one shared board. Duel: take turns, one click each; hit a mine and you lose, clear the
--      last safe square and you win. Co-op: both click any time, three shared lives, clear the board together.
--   3. Achievements post to the chat, Steam style. The server decides when one is earned (after every finished game and
--      Lamplight card) and posts it once, ever.

-- ---------------------------------------------------------------------------
-- 1. Ludo
-- ---------------------------------------------------------------------------
create or replace function public.ld_legal(p_tokens jsonb, p_roll integer)
returns integer[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  i integer;
  p integer;
  out integer[] := '{}';
begin
  for i in 0..3 loop
    p := (p_tokens ->> i)::integer;
    if (p = -1 and p_roll in (1, 6)) or (p >= 0 and p < 57 and p + p_roll <= 57) then out := out || i; end if;
  end loop;
  return out;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3a. Chat can carry achievement cards
-- ---------------------------------------------------------------------------
alter table public.messages
  add column kind text not null default 'text' check (kind in ('text', 'achievement')),
  add column meta jsonb;

create table public.room_achievements (
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  key         text not null,
  unlocked_at timestamptz not null default now(),
  primary key (room_id, key)
);
alter table public.room_achievements enable row level security;
create policy room_achievements_select on public.room_achievements for select to authenticated using (public.is_room_member(room_id));
revoke all on public.room_achievements from public, anon, authenticated;
grant select on public.room_achievements to authenticated;

-- Achievement cards are not chatting: they must not pay out chat XP.
create or replace function public.trg_xp_chat()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.kind = 'text' then perform public.grant_home_xp(new.room_id, 'chat', 2, 30); end if;
  return new;
end; $$;

create or replace function public.ach_best_streak(p_room uuid, p_user uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(max(len), 0)::integer from (
    select count(*) len from (
      select row_number() over (order by finished_at) - row_number() over (partition by (winner = p_user) order by finished_at) grp, (winner = p_user) is_win
        from public.game_matches
       where room_id = p_room and status = 'finished' and p_user in (player_a, player_b)) s
     where is_win group by grp) g
$$;

-- Same rules as the Progress page (src/features/progression/overview.ts). 23 = the number of games in the arcade.
create or replace function public.ach_check(p_room uuid, p_sender uuid, p_silent boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total  integer;
  v_draws  integer;
  v_most   integer := 0;
  v_least  integer := 0;
  v_streak integer := 0;
  v_kinds  integer;
  v_nights integer;
  v_xp     bigint := 0;
  v_ppl    integer;
  r        record;
  v_rows   integer;
begin
  select count(*), count(*) filter (where winner is null), count(distinct game)
    into v_total, v_draws, v_kinds
    from public.game_matches where room_id = p_room and status = 'finished';
  select count(*), coalesce(max(w), 0), coalesce(min(w), 0), coalesce(max(s), 0) into v_ppl, v_most, v_least, v_streak from (
    select rm.user_id,
           (select count(*) from public.game_matches m where m.room_id = p_room and m.status = 'finished' and m.winner = rm.user_id) w,
           public.ach_best_streak(p_room, rm.user_id) s
      from public.room_members rm where rm.room_id = p_room) t;
  select count(*) into v_nights from public.lamp_nights where room_id = p_room and rounds_done >= 3;
  select coalesce(max(t), 0) into v_xp from (select sum(amount) t from public.game_night_xp where room_id = p_room group by user_id) x;

  for r in
    select * from (values
      ('first-game', 'First game', 'Finish a game together.', v_total >= 1),
      ('ten-games', 'Regulars', 'Finish 10 games together.', v_total >= 10),
      ('fifty-games', 'Arcade rats', 'Finish 50 games together.', v_total >= 50),
      ('first-win', 'First blood', 'Win a game.', v_most >= 1),
      ('both-win', 'Fair is fair', 'Both of you win at least 3 games.', v_ppl = 2 and v_least >= 3),
      ('streak-3', 'On a roll', 'Win 3 games in a row.', v_streak >= 3),
      ('streak-5', 'Untouchable', 'Win 5 games in a row.', v_streak >= 5),
      ('variety-4', 'A little of everything', 'Play 4 different games.', v_kinds >= 4),
      ('variety-all', 'The full arcade', 'Play every game at least once.', v_kinds >= 23),
      ('draw', 'Great minds', 'Finish a game in a draw.', v_draws >= 1),
      ('lamp-1', 'Lamplight', 'Finish a Lamplight night (3 cards or more).', v_nights >= 1),
      ('lamp-5', 'Night owls', 'Finish 5 Lamplight nights.', v_nights >= 5),
      ('level-5', 'Getting good', 'Reach player level 5.', v_xp >= 1000),
      ('level-10', 'Veterans', 'Reach player level 10.', v_xp >= 4500)
    ) d (key, title, hint, ok) where ok
  loop
    insert into public.room_achievements (room_id, key) values (p_room, r.key) on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 1 and not p_silent then
      insert into public.messages (room_id, sender_id, body, client_id, kind, meta)
      values (p_room, p_sender, 'Achievement unlocked: ' || r.title, gen_random_uuid(), 'achievement',
              jsonb_build_object('key', r.key, 'title', r.title, 'hint', r.hint));
    end if;
  end loop;
end;
$$;

create or replace function public.ach_after_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'finished' and old.status is distinct from 'finished' then
    perform public.ach_check(new.room_id, coalesce(new.winner, new.player_a));
  end if;
  return new;
end;
$$;
create trigger ach_match_done after update of status on public.game_matches for each row execute function public.ach_after_match();

create or replace function public.ach_after_lamp()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rounds_done >= 3 and (old.rounds_done is distinct from new.rounds_done or old.status is distinct from new.status) then
    perform public.ach_check(new.room_id, new.started_by);
  end if;
  return new;
end;
$$;
create trigger ach_lamp_done after update on public.lamp_nights for each row execute function public.ach_after_lamp();

revoke all on function public.ach_best_streak(uuid, uuid), public.ach_check(uuid, uuid, boolean), public.ach_after_match(), public.ach_after_lamp() from public, anon, authenticated;

-- what is already earned stays quiet: no flood of old messages
do $$
declare r record;
begin
  for r in select sr.id, (select user_id from public.room_members where room_id = sr.id limit 1) uid from public.shared_rooms sr loop
    if r.uid is not null then perform public.ach_check(r.id, r.uid, true); end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Minefield
-- ---------------------------------------------------------------------------
alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms'));

create table public.ms_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  mines    integer[] not null
);
alter table public.ms_secrets enable row level security;
revoke all on public.ms_secrets from public, anon, authenticated;

create or replace function public.ms_create(p_room uuid, p_a uuid, p_b uuid, p_mode text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_first uuid := case when random() < 0.5 then p_a else p_b end;
  v_coop  boolean := p_mode = 'coop';
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'ms', p_a, p_b, case when v_coop then null else v_first end,
          jsonb_build_object('mode', case when v_coop then 'coop' else 'duel' end, 'w', 9, 'h', 9, 'mines', case when v_coop then 12 else 10 end,
                             'cells', repeat('.', 81), 'flags', repeat('.', 81), 'lives', case when v_coop then 3 else null end,
                             'first', v_first, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  return v_id;
end;
$$;

-- the hidden mines around a square, counted
create or replace function public.ms_around(p_mines integer[], p_cell integer, p_w integer, p_h integer)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  dx integer; dy integer; x integer; y integer; n integer := 0;
begin
  for dy in -1..1 loop
    for dx in -1..1 loop
      if dx = 0 and dy = 0 then continue; end if;
      x := p_cell % p_w + dx; y := p_cell / p_w + dy;
      if x between 0 and p_w - 1 and y between 0 and p_h - 1 and (y * p_w + x) = any (p_mines) then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end;
$$;

create or replace function public.ms_reveal(p_match uuid, p_cell integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'ms');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_st    jsonb := m.state;
  v_w     integer := (v_st ->> 'w')::integer;
  v_h     integer := (v_st ->> 'h')::integer;
  v_n     integer := (v_st ->> 'mines')::integer;
  v_cells text := v_st ->> 'cells';
  v_flags text := v_st ->> 'flags';
  v_coop  boolean := v_st ->> 'mode' = 'coop';
  v_mines integer[];
  v_queue integer[];
  v_c     integer;
  v_k     integer;
  v_dx    integer; v_dy integer; v_x integer; v_y integer; v_i integer;
  v_lives integer;
  v_open  integer;
  v_hit   boolean := false;
begin
  if not v_coop and m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_cell is null or p_cell not between 0 and v_w * v_h - 1 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if substr(v_cells, p_cell + 1, 1) <> '.' or substr(v_flags, p_cell + 1, 1) = 'F' then raise exception 'bad_cell' using errcode = 'P0001'; end if;

  select s.mines into v_mines from public.ms_secrets s where s.match_id = p_match;
  if v_mines is null then
    -- the first click is always safe, and so are its neighbours
    select array_agg(c) into v_mines from (
      select c from generate_series(0, v_w * v_h - 1) c
       where abs(c % v_w - p_cell % v_w) > 1 or abs(c / v_w - p_cell / v_w) > 1
       order by random() limit v_n) s;
    insert into public.ms_secrets (match_id, mines) values (p_match, v_mines);
  end if;

  if p_cell = any (v_mines) then
    v_hit := true;
    v_cells := overlay(v_cells placing '*' from p_cell + 1 for 1);
    v_flags := overlay(v_flags placing '.' from p_cell + 1 for 1);
    v_lives := case when v_coop then (v_st ->> 'lives')::integer - 1 else null end;
    if not v_coop or v_lives = 0 then
      foreach v_k in array v_mines loop
        if v_k <> p_cell then v_cells := overlay(v_cells placing 'x' from v_k + 1 for 1); end if;
      end loop;
      v_st := v_st || jsonb_build_object('cells', v_cells, 'flags', v_flags, 'lives', v_lives, 'last', jsonb_build_object('kind', 'boom', 'by', v_me, 'cell', p_cell));
      if v_coop then perform public.coop_finish(p_match, v_st, false); else perform public.game_finish(p_match, v_opp, v_st); end if;
      return;
    end if;
    perform public.gm_set(p_match, v_st || jsonb_build_object('cells', v_cells, 'flags', v_flags, 'lives', v_lives, 'last', jsonb_build_object('kind', 'boom', 'by', v_me, 'cell', p_cell)));
    return;
  end if;

  -- a safe square: show its number, and open the whole empty area around a zero
  v_queue := array[p_cell];
  while cardinality(v_queue) > 0 loop
    v_c := v_queue[1];
    v_queue := v_queue[2:];
    if substr(v_cells, v_c + 1, 1) <> '.' or (substr(v_flags, v_c + 1, 1) = 'F' and v_c <> p_cell) then continue; end if;
    v_i := public.ms_around(v_mines, v_c, v_w, v_h);
    v_cells := overlay(v_cells placing v_i::text from v_c + 1 for 1);
    if v_i = 0 then
      for v_dy in -1..1 loop
        for v_dx in -1..1 loop
          v_x := v_c % v_w + v_dx; v_y := v_c / v_w + v_dy;
          if (v_dx <> 0 or v_dy <> 0) and v_x between 0 and v_w - 1 and v_y between 0 and v_h - 1 and substr(v_cells, v_y * v_w + v_x + 1, 1) = '.' then
            v_queue := v_queue || (v_y * v_w + v_x);
          end if;
        end loop;
      end loop;
    end if;
  end loop;
  v_open := length(regexp_replace(v_cells, '[^0-8]', '', 'g'));
  v_st := v_st || jsonb_build_object('cells', v_cells, 'last', jsonb_build_object('kind', 'open', 'by', v_me, 'cell', p_cell, 'opened', v_open - length(regexp_replace(m.state ->> 'cells', '[^0-8]', '', 'g'))));
  if v_open = v_w * v_h - v_n then
    foreach v_k in array v_mines loop
      if substr(v_cells, v_k + 1, 1) = '.' then v_cells := overlay(v_cells placing 'x' from v_k + 1 for 1); end if;
    end loop;
    v_st := v_st || jsonb_build_object('cells', v_cells);
    if v_coop then perform public.coop_finish(p_match, v_st, true); else perform public.game_finish(p_match, v_me, v_st); end if;
    return;
  end if;
  if v_coop then perform public.gm_set(p_match, v_st); else perform public.gm_set_turn(p_match, v_st, v_opp); end if;
end;
$$;

create or replace function public.ms_flag(p_match uuid, p_cell integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'ms');
  v_cells text := m.state ->> 'cells';
  v_flags text := m.state ->> 'flags';
begin
  if p_cell is null or p_cell not between 0 and 80 or substr(v_cells, p_cell + 1, 1) <> '.' then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  v_flags := overlay(v_flags placing case when substr(v_flags, p_cell + 1, 1) = 'F' then '.' else 'F' end from p_cell + 1 for 1);
  perform public.gm_set(p_match, m.state || jsonb_build_object('flags', v_flags));
end;
$$;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  r      public.requests;
  v_game text;
begin
  select * into r from public.requests where id = p_request for update;
  if not found or r.kind <> 'game_invite' or r.status <> 'pending' or r.expires_at <= now()
     or r.from_user = v_uid or not public.is_room_member(r.room_id) then
    raise exception 'request_closed' using errcode = 'P0001';
  end if;
  v_game := coalesce(r.payload ->> 'game', '');
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms') then
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game in ('rn', 'du', 'pl') then return public.rt_create_match(v_game, r.room_id, r.from_user, v_uid); end if;
  if v_game = 'ms' then return public.ms_create(r.room_id, r.from_user, v_uid, coalesce(r.payload ->> 'mode', 'duel')); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.ms_create(uuid, uuid, uuid, text), public.ms_around(integer[], integer, integer, integer), public.ms_reveal(uuid, integer), public.ms_flag(uuid, integer), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.ms_reveal(uuid, integer), public.ms_flag(uuid, integer), public.game_accept_invite(uuid) to authenticated;
