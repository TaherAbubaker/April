-- April 0036 — Memories, phase D: trophies with their stories.
--
-- Achievements and trophies are the SAME thing. This gives each a catalog entry (name, hint, category, rarity,
-- whether it stays a mystery until earned) and remembers HOW it was earned: who (for personal ones), which
-- game, and which match. The Progress page, the Trophies tab and (next phase) the Museum cabinet all read the
-- same rows, so nothing is ever earned twice.
--
-- Also fixes "The full arcade": the check counted 23 games but the arcade has 25 (Harbor Lights and The Other
-- Side of the Story were added later). `arcade_game_count()` is now the one number to bump when a game is added;
-- a test fails if it falls behind the list of games the database accepts.

create table public.trophy_catalog (
  key      text primary key,
  name     text not null,
  hint     text not null,
  category text not null check (category in ('Playing', 'Winning', 'Together', 'Exploring')),
  rarity   text not null check (rarity in ('common', 'uncommon', 'rare', 'legendary')),
  scope    text not null default 'together' check (scope in ('together', 'person')),
  hidden   boolean not null default false,
  sort     integer not null default 0
);
alter table public.trophy_catalog enable row level security;
revoke all on public.trophy_catalog from public, anon, authenticated;
grant select on public.trophy_catalog to authenticated;
create policy trophy_catalog_read on public.trophy_catalog for select to authenticated using (true);

insert into public.trophy_catalog (key, name, hint, category, rarity, scope, hidden, sort) values
  ('first-game',   'First game',             'Finish a game together.',                        'Playing',   'common',    'together', false, 10),
  ('ten-games',    'Regulars',               'Finish 10 games together.',                      'Playing',   'common',    'together', false, 20),
  ('fifty-games',  'Arcade rats',            'Finish 50 games together.',                      'Playing',   'rare',      'together', false, 30),
  ('first-win',    'First blood',            'Win a game.',                                    'Winning',   'common',    'person',   false, 40),
  ('both-win',     'Fair is fair',           'Both of you win at least 3 games.',              'Together',  'uncommon',  'together', false, 50),
  ('streak-3',     'On a roll',              'Win 3 games in a row.',                          'Winning',   'uncommon',  'person',   false, 60),
  ('streak-5',     'Untouchable',            'Win 5 games in a row.',                          'Winning',   'rare',      'person',   false, 70),
  ('variety-4',    'A little of everything', 'Play 4 different games.',                        'Exploring', 'common',    'together', false, 80),
  ('variety-all',  'The full arcade',        'Play every game at least once.',                 'Exploring', 'legendary', 'together', false, 90),
  ('draw',         'Great minds',            'Finish a game in a draw.',                       'Together',  'uncommon',  'together', true,  100),
  ('lamp-1',       'Lamplight',              'Finish a Lamplight night (3 cards or more).',    'Together',  'common',    'together', false, 110),
  ('lamp-5',       'Night owls',             'Finish 5 Lamplight nights.',                     'Together',  'uncommon',  'together', false, 120),
  ('level-5',      'Getting good',           'Reach player level 5.',                          'Playing',   'uncommon',  'person',   false, 130),
  ('level-10',     'Veterans',               'Reach player level 10.',                         'Playing',   'rare',      'person',   false, 140);

alter table public.room_achievements
  add column context   jsonb not null default '{}'::jsonb,
  add column earned_by uuid references public.profiles (id) on delete set null,
  add column match_id  uuid references public.game_matches (id) on delete set null;

-- The number of games in the arcade. Bump it whenever a game is added (a test keeps it honest).
create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 25 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

drop function public.ach_check(uuid, uuid, boolean);
create or replace function public.ach_check(p_room uuid, p_sender uuid, p_silent boolean default false, p_match uuid default null)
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
  v_top    uuid;
  v_ppl    integer;
  v_game   text;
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
  select t, uid into v_xp, v_top from (
    select sum(amount) t, user_id uid from public.game_night_xp where room_id = p_room group by user_id order by 1 desc limit 1) x;
  v_xp := coalesce(v_xp, 0);
  if p_match is not null then select game into v_game from public.game_matches where id = p_match; end if;

  for r in
    select c.key, c.name, c.hint, c.scope from public.trophy_catalog c
     where case c.key
       when 'first-game'  then v_total >= 1
       when 'ten-games'   then v_total >= 10
       when 'fifty-games' then v_total >= 50
       when 'first-win'   then v_most >= 1
       when 'both-win'    then v_ppl = 2 and v_least >= 3
       when 'streak-3'    then v_streak >= 3
       when 'streak-5'    then v_streak >= 5
       when 'variety-4'   then v_kinds >= 4
       when 'variety-all' then v_kinds >= public.arcade_game_count()
       when 'draw'        then v_draws >= 1
       when 'lamp-1'      then v_nights >= 1
       when 'lamp-5'      then v_nights >= 5
       when 'level-5'     then v_xp >= 1000
       when 'level-10'    then v_xp >= 4500
       else false end
     order by c.sort
  loop
    insert into public.room_achievements (room_id, key, context, earned_by, match_id)
    values (p_room, r.key,
            case when v_game is not null then jsonb_build_object('game', v_game)
                 when p_match is null and r.key like 'lamp-%' then jsonb_build_object('source', 'lamplight')
                 else '{}'::jsonb end,
            case when r.scope <> 'person' then null when r.key like 'level-%' then v_top else p_sender end,
            p_match)
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 1 and not p_silent then
      insert into public.messages (room_id, sender_id, body, client_id, kind, meta)
      values (p_room, p_sender, 'Achievement unlocked: ' || r.name, gen_random_uuid(), 'achievement',
              jsonb_build_object('key', r.key, 'title', r.name, 'hint', r.hint));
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
    perform public.ach_check(new.room_id, coalesce(new.winner, new.player_a), false, new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.ach_check(uuid, uuid, boolean, uuid) from public, anon, authenticated;
revoke all on function public.ach_after_match() from public, anon, authenticated;
