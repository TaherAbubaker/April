-- April 0010 — the Arcade: matches, secret hands, and UNO played by Plato's rules.
--
-- Everything that matters is decided here, in the database, so neither of you can see the other's
-- cards or play out of turn, and a result is only ever recorded once:
--   * game_matches  — what both of you may see: whose turn, the top card, how many cards each has.
--   * game_hands    — your own cards. Row-level security shows each person only their own row.
--   * game_secrets  — the draw pile. Nobody can read it.
-- Cards are two letters: colour (r y g b) + value (0-9, s skip, v reverse, d draw two), or w (wild) /
-- f (wild draw four). Rules: stack any draw card on any draw card; wild draw four is simply played and
-- you choose the colour; with two players Reverse works like Skip; draw one card, and if it can be
-- played you may play it, otherwise your turn ends. Say UNO when you're down to one card, or the other
-- player can catch you and you draw two.

create table public.game_matches (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  game        text not null check (game in ('uno')),
  player_a    uuid not null references public.profiles (id) on delete cascade,
  player_b    uuid not null references public.profiles (id) on delete cascade,
  status      text not null default 'active' check (status in ('active', 'finished', 'abandoned')),
  turn        uuid references public.profiles (id) on delete set null,
  winner      uuid references public.profiles (id) on delete set null,
  seq         integer not null default 0,
  state       jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  finished_at timestamptz,
  check (player_a <> player_b)
);
create index game_matches_room_idx on public.game_matches (room_id, created_at desc);

create table public.game_hands (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  cards    text[] not null default '{}',
  primary key (match_id, user_id)
);

create table public.game_secrets (
  match_id  uuid primary key references public.game_matches (id) on delete cascade,
  deck      text[] not null default '{}',
  discard   text[] not null default '{}',
  drew_card text
);

alter table public.game_matches enable row level security;
alter table public.game_hands   enable row level security;
alter table public.game_secrets enable row level security;
create policy game_matches_select on public.game_matches for select to authenticated using (public.is_room_member(room_id));
create policy game_hands_select_own on public.game_hands for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.game_matches, public.game_hands, public.game_secrets from public, anon, authenticated;
grant select on public.game_matches, public.game_hands to authenticated;

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.game_matches;
    alter publication supabase_realtime add table public.game_hands;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Card helpers
-- ---------------------------------------------------------------------------
create or replace function public.uno_new_deck()
returns text[]
language sql
set search_path = ''
as $$
  select array_agg(c order by random()) from (
    select col || val as c
      from unnest(array['r', 'y', 'g', 'b']) as cols(col)
     cross join unnest(array['0','1','1','2','2','3','3','4','4','5','5','6','6','7','7','8','8','9','9','s','s','v','v','d','d']) as vals(val)
    union all select 'w' from generate_series(1, 4)
    union all select 'f' from generate_series(1, 4)
  ) cards;
$$;

-- Can this card be played on the current top card and colour? While a draw penalty is pending, only a
-- draw card (of any colour) can be added to it.
create or replace function public.uno_playable(p_card text, p_top text, p_color text, p_pending integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_pending > 0 then p_card = 'f' or (length(p_card) = 2 and right(p_card, 1) = 'd')
    else p_card in ('w', 'f')
      or left(p_card, 1) = p_color
      or (length(p_card) = 2 and length(p_top) = 2 and right(p_card, 1) = right(p_top, 1))
  end;
$$;

-- Take cards from the draw pile, reshuffling the discard pile (keeping the top card) when it runs low.
create or replace function public.uno_take(p_match uuid, p_n integer)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.game_secrets;
  got text[] := '{}';
  keep text;
  rest text[];
begin
  select * into s from public.game_secrets where match_id = p_match for update;
  if coalesce(array_length(s.deck, 1), 0) < p_n and coalesce(array_length(s.discard, 1), 0) > 1 then
    keep := s.discard[array_length(s.discard, 1)];
    rest := s.discard[1:array_length(s.discard, 1) - 1];
    s.deck := coalesce(s.deck, '{}') || (select array_agg(c order by random()) from unnest(rest) c);
    s.discard := array[keep];
  end if;
  for i in 1 .. p_n loop
    exit when coalesce(array_length(s.deck, 1), 0) = 0;
    got := got || s.deck[array_length(s.deck, 1)];
    s.deck := s.deck[1:array_length(s.deck, 1) - 1];
  end loop;
  update public.game_secrets set deck = s.deck, discard = s.discard where match_id = p_match;
  return got;
end;
$$;
revoke all on function public.uno_take(uuid, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Starting a match
-- ---------------------------------------------------------------------------
create or replace function public.uno_create_match(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_deck  text[] := public.uno_new_deck();
  v_hand_a text[];
  v_hand_b text[];
  v_top   text;
  v_color text;
  v_bottom text[] := '{}';
  v_first uuid;
begin
  -- a new game replaces any game still open in this room
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';

  v_hand_a := v_deck[1:7];
  v_hand_b := v_deck[8:14];
  v_deck := v_deck[15:array_length(v_deck, 1)];
  -- the first card is always a plain number card
  loop
    v_top := v_deck[array_length(v_deck, 1)];
    v_deck := v_deck[1:array_length(v_deck, 1) - 1];
    exit when length(v_top) = 2 and right(v_top, 1) ~ '[0-9]';
    v_bottom := v_bottom || v_top;
  end loop;
  v_deck := v_bottom || v_deck;
  v_color := left(v_top, 1);
  v_first := case when random() < 0.5 then p_a else p_b end;

  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'uno', p_a, p_b, v_first, jsonb_build_object(
    'top', v_top, 'color', v_color, 'pending', 0, 'drew', false, 'catchable', null,
    'counts', jsonb_build_object(p_a::text, 7, p_b::text, 7), 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.game_hands values (v_id, p_a, v_hand_a), (v_id, p_b, v_hand_b);
  insert into public.game_secrets (match_id, deck, discard) values (v_id, v_deck, array[v_top]);
  return v_id;
end;
$$;
revoke all on function public.uno_create_match(uuid, uuid, uuid) from public, anon, authenticated;

-- Accepting a game invite starts the match. Both of you are taken to the game by the app.
create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  r     public.requests;
begin
  select * into r from public.requests where id = p_request for update;
  if not found or r.kind <> 'game_invite' or r.status <> 'pending' or r.expires_at <= now()
     or r.from_user = v_uid or not public.is_room_member(r.room_id) then
    raise exception 'request_closed' using errcode = 'P0001';
  end if;
  if coalesce(r.payload ->> 'game', '') <> 'uno' then raise exception 'unknown_game' using errcode = '22023'; end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  return public.uno_create_match(r.room_id, r.from_user, v_uid);
end;
$$;

-- ---------------------------------------------------------------------------
-- Playing
-- ---------------------------------------------------------------------------
create or replace function public.uno_load(p_match uuid)
returns public.game_matches
language plpgsql
security definer
set search_path = ''
as $$
declare
  m  public.game_matches;
  me uuid := (select auth.uid());
begin
  select * into m from public.game_matches where id = p_match for update;
  if not found or me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  if m.status <> 'active' then raise exception 'game_over' using errcode = 'P0001'; end if;
  return m;
end;
$$;
revoke all on function public.uno_load(uuid) from public, anon, authenticated;

create or replace function public.uno_finish(p_match uuid, p_winner uuid, p_state jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
begin
  update public.game_matches
     set status = 'finished', winner = p_winner, turn = null, state = p_state, seq = seq + 1,
         updated_at = now(), finished_at = now()
   where id = p_match returning * into m;
  perform public.grant_home_xp(m.room_id, 'uno_win', 30, 90);
  perform public.grant_home_xp(m.room_id, 'uno_played', 10, 40);
end;
$$;
revoke all on function public.uno_finish(uuid, uuid, jsonb) from public, anon, authenticated;

create or replace function public.uno_play(p_match uuid, p_card text, p_color text default null, p_uno boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_opp   uuid;
  v_state jsonb;
  v_hand  text[];
  v_idx   integer;
  v_drew  text;
  v_color text;
  v_pend  integer;
  v_next  uuid;
  v_n     integer;
  v_val   text := right(p_card, 1);
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  v_state := m.state;

  select cards into v_hand from public.game_hands where match_id = p_match and user_id = v_me for update;
  v_idx := array_position(v_hand, p_card);
  if v_idx is null then raise exception 'not_in_hand' using errcode = 'P0001'; end if;

  -- after drawing, only the card you drew can be played
  if (v_state ->> 'drew')::boolean then
    select drew_card into v_drew from public.game_secrets where match_id = p_match;
    if p_card is distinct from v_drew then raise exception 'only_drawn_card' using errcode = 'P0001'; end if;
  end if;

  v_pend := (v_state ->> 'pending')::integer;
  if not public.uno_playable(p_card, v_state ->> 'top', v_state ->> 'color', v_pend) then
    raise exception 'cannot_play' using errcode = 'P0001';
  end if;

  if p_card in ('w', 'f') then
    if p_color is null or p_color not in ('r', 'y', 'g', 'b') then raise exception 'pick_a_colour' using errcode = '22023'; end if;
    v_color := p_color;
  else
    v_color := left(p_card, 1);
  end if;

  v_hand := v_hand[1:v_idx - 1] || v_hand[v_idx + 1:coalesce(array_length(v_hand, 1), 0)];
  update public.game_hands set cards = v_hand where match_id = p_match and user_id = v_me;
  update public.game_secrets set discard = discard || p_card, drew_card = null where match_id = p_match;
  v_n := coalesce(array_length(v_hand, 1), 0);

  -- who goes next, and what the card does
  v_next := v_opp;
  if p_card = 'f' then v_pend := v_pend + 4;
  elsif length(p_card) = 2 and v_val = 'd' then v_pend := v_pend + 2;
  elsif length(p_card) = 2 and v_val in ('s', 'v') then v_next := v_me; -- skip / reverse: with two players you go again
  end if;

  v_state := v_state || jsonb_build_object(
    'top', p_card, 'color', v_color, 'pending', v_pend, 'drew', false,
    'counts', (v_state -> 'counts') || jsonb_build_object(v_me::text, v_n),
    'catchable', case when v_n = 1 and not coalesce(p_uno, false) then to_jsonb(v_me::text) else null end,
    'last', jsonb_build_object('by', v_me, 'kind', 'play', 'card', p_card, 'color', v_color, 'uno', v_n = 1 and coalesce(p_uno, false)));

  if v_n = 0 then
    perform public.uno_finish(p_match, v_me, v_state);
    return;
  end if;
  update public.game_matches set turn = v_next, state = v_state, seq = seq + 1, updated_at = now() where id = p_match;
end;
$$;

-- Draw. With a draw penalty waiting, you take all of it and your turn ends. Otherwise you take one card;
-- if you can play it the turn stays with you (play it, or pass), and if you can't it moves on.
create or replace function public.uno_draw(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_opp   uuid;
  v_state jsonb;
  v_pend  integer;
  v_got   text[];
  v_hand  text[];
  v_n     integer;
  v_keep  boolean := false;
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  v_state := m.state;
  v_pend := (v_state ->> 'pending')::integer;
  if v_pend = 0 and (v_state ->> 'drew')::boolean then raise exception 'already_drew' using errcode = 'P0001'; end if;

  v_got := public.uno_take(p_match, case when v_pend > 0 then v_pend else 1 end);
  update public.game_hands set cards = cards || v_got where match_id = p_match and user_id = v_me returning cards into v_hand;
  v_n := coalesce(array_length(v_hand, 1), 0);

  if v_pend = 0 and array_length(v_got, 1) = 1 and public.uno_playable(v_got[1], v_state ->> 'top', v_state ->> 'color', 0) then
    v_keep := true;
    update public.game_secrets set drew_card = v_got[1] where match_id = p_match;
  end if;

  v_state := v_state || jsonb_build_object(
    'pending', 0, 'drew', v_keep, 'catchable', null,
    'counts', (v_state -> 'counts') || jsonb_build_object(v_me::text, v_n),
    'last', jsonb_build_object('by', v_me, 'kind', 'draw', 'n', coalesce(array_length(v_got, 1), 0), 'kept', v_keep));
  update public.game_matches
     set turn = case when v_keep then v_me else v_opp end, state = v_state, seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

create or replace function public.uno_pass(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_opp   uuid;
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if not (m.state ->> 'drew')::boolean then raise exception 'draw_first' using errcode = 'P0001'; end if;
  update public.game_secrets set drew_card = null where match_id = p_match;
  update public.game_matches
     set turn = v_opp, seq = seq + 1, updated_at = now(),
         state = m.state || jsonb_build_object('drew', false, 'catchable', null, 'last', jsonb_build_object('by', v_me, 'kind', 'pass'))
   where id = p_match;
end;
$$;

-- Caught: the other player went down to one card without saying UNO.
create or replace function public.uno_catch(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_opp   uuid;
  v_state jsonb;
  v_got   text[];
  v_hand  text[];
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_state := m.state;
  if (v_state ->> 'catchable') is distinct from v_opp::text then raise exception 'nothing_to_catch' using errcode = 'P0001'; end if;
  v_got := public.uno_take(p_match, 2);
  update public.game_hands set cards = cards || v_got where match_id = p_match and user_id = v_opp returning cards into v_hand;
  update public.game_matches
     set seq = seq + 1, updated_at = now(),
         state = v_state || jsonb_build_object(
           'catchable', null,
           'counts', (v_state -> 'counts') || jsonb_build_object(v_opp::text, coalesce(array_length(v_hand, 1), 0)),
           'last', jsonb_build_object('by', v_me, 'kind', 'catch', 'victim', v_opp, 'n', coalesce(array_length(v_got, 1), 0)))
   where id = p_match;
end;
$$;

-- Saying UNO late: you're down to one card, and it's still not too late if the other player hasn't caught you.
create or replace function public.uno_call(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m     public.game_matches;
  v_me  uuid := (select auth.uid());
  v_opp uuid;
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  if (m.state ->> 'catchable') is distinct from v_me::text then return; end if; -- already safe, or too late: nothing to do
  update public.game_matches
     set seq = seq + 1, updated_at = now(),
         state = m.state || jsonb_build_object('catchable', null, 'last', jsonb_build_object('by', v_me, 'kind', 'uno'))
   where id = p_match;
end;
$$;

-- Giving up hands the point to the other player.
create or replace function public.uno_resign(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches;
  v_me    uuid := (select auth.uid());
  v_opp   uuid;
begin
  m := public.uno_load(p_match);
  v_opp := case when v_me = m.player_a then m.player_b else m.player_a end;
  perform public.uno_finish(p_match, v_opp, m.state || jsonb_build_object('last', jsonb_build_object('by', v_me, 'kind', 'resign')));
end;
$$;

-- ---------------------------------------------------------------------------
-- The scoreboard: one point for every finished game
-- ---------------------------------------------------------------------------
create or replace function public.game_scoreboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_room   uuid;
  v_wins   jsonb;
  v_recent jsonb;
  v_active uuid;
  v_streak jsonb;
begin
  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;

  select coalesce(jsonb_object_agg(winner::text, n), '{}'::jsonb) into v_wins
    from (select winner, count(*) n from public.game_matches
           where room_id = v_room and status = 'finished' and winner is not null group by winner) w;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'game', game, 'winner', winner, 'finishedAt', finished_at) order by finished_at desc), '[]'::jsonb)
    into v_recent
    from (select * from public.game_matches where room_id = v_room and status = 'finished' order by finished_at desc limit 8) r;

  select id into v_active from public.game_matches where room_id = v_room and status = 'active' order by created_at desc limit 1;

  -- the current winning streak: how many of the latest finished games the same person won
  with ordered as (
    select winner, row_number() over (order by finished_at desc) rn
      from public.game_matches where room_id = v_room and status = 'finished' and winner is not null),
  first_row as (select winner from ordered where rn = 1),
  breaker as (select min(rn) rn from ordered where winner is distinct from (select winner from first_row))
  select case when exists (select 1 from first_row)
              then jsonb_build_object('who', (select winner from first_row),
                                      'n', coalesce((select rn from breaker) - 1, (select count(*) from ordered)))
              else null end
    into v_streak;

  return jsonb_build_object('wins', v_wins, 'recent', v_recent, 'active', v_active, 'streak', v_streak);
end;
$$;

revoke all on function public.game_accept_invite(uuid), public.uno_play(uuid, text, text, boolean), public.uno_draw(uuid),
  public.uno_pass(uuid), public.uno_catch(uuid), public.uno_call(uuid), public.uno_resign(uuid), public.game_scoreboard() from public, anon, authenticated;
grant execute on function public.game_accept_invite(uuid), public.uno_play(uuid, text, text, boolean), public.uno_draw(uuid),
  public.uno_pass(uuid), public.uno_catch(uuid), public.uno_call(uuid), public.uno_resign(uuid), public.game_scoreboard() to authenticated;
