-- April 0044 — thirty-five more trophies.
--
-- The rules still live in one place (ach_check). It now also looks at co-op wins, days played, how many of each game,
-- Harbor Lights, the Scrapbook, capsules, the Studio, chat and Duet. Things that are not games (keeping a memory, sealing
-- a capsule, finishing a drawing, a Harbor Lights night ending) now ask for a check too, so the trophy comes the moment it is earned.

alter table public.trophy_catalog drop constraint trophy_catalog_category_check;
alter table public.trophy_catalog add constraint trophy_catalog_category_check
  check (category in ('Playing', 'Winning', 'Together', 'Exploring', 'Harbor', 'Music', 'Memories', 'Studio', 'Chat'));

insert into public.trophy_catalog (key, name, hint, category, rarity, scope, hidden, sort) values
  ('hundred-games', 'Century',                  'Finish 100 games together.',                   'Playing',   'rare',      'together', false, 35),
  ('uno-10',        'UNO is life',              'Finish 10 UNO games.',                         'Playing',   'common',    'together', false, 36),
  ('xo-10',         'Crosses and noughts',      'Finish 10 XO games.',                          'Playing',   'common',    'together', false, 37),
  ('pool-5',        'Rack them up',             'Finish 5 Pool games.',                         'Playing',   'common',    'together', false, 38),
  ('runner-5',      'On your marks',            'Finish 5 Runner races.',                       'Playing',   'common',    'together', false, 39),
  ('days-7',        'A week of us',             'Play games on 7 different days.',              'Playing',   'uncommon',  'together', false, 42),
  ('days-30',       'A month of us',            'Play games on 30 different days.',             'Playing',   'rare',      'together', false, 44),
  ('variety-12',    'Well rounded',             'Play 12 different games.',                     'Exploring', 'uncommon',  'together', false, 85),
  ('variety-20',    'Explorers',                'Play 20 different games.',                     'Exploring', 'rare',      'together', false, 88),
  ('wins-10',       'Ten wins',                 'Win 10 games.',                                'Winning',   'uncommon',  'person',   false, 62),
  ('wins-25',       'Champion',                 'Win 25 games.',                                'Winning',   'rare',      'person',   false, 66),
  ('wins-50',       'Legend',                   'Win 50 games.',                                'Winning',   'legendary', 'person',   false, 72),
  ('streak-8',      'Unbeatable',               'Win 8 games in a row.',                        'Winning',   'legendary', 'person',   false, 75),
  ('coop-1',        'Better together',          'Win a co-op game.',                            'Together',  'common',    'together', false, 105),
  ('coop-10',       'A great team',             'Win 10 co-op games.',                          'Together',  'uncommon',  'together', false, 106),
  ('coop-25',       'Dream team',               'Win 25 co-op games.',                          'Together',  'rare',      'together', false, 107),
  ('draw-5',        'Mirror minds',             'Finish 5 games in a draw.',                    'Together',  'rare',      'together', true,  108),
  ('harbor-1',      'First light',              'Clear a Harbor Lights night.',                 'Harbor',    'common',    'together', false, 200),
  ('harbor-5',      'Keepers',                  'Clear 5 Harbor Lights nights.',                'Harbor',    'uncommon',  'together', false, 210),
  ('harbor-100',    'Safe harbour',             'Guide 100 ships home.',                        'Harbor',    'rare',      'together', false, 220),
  ('harbor-gift',   'A passenger''s thanks',    'Earn a keepsake from a passenger.',            'Harbor',    'uncommon',  'together', true,  230),
  ('duet-star',     'Perfect pitch',            'Earn three stars on a Duet song.',             'Music',     'rare',      'together', false, 250),
  ('duet-all',      'The full setlist',         'Pass all six Duet songs.',                     'Music',     'rare',      'together', false, 260),
  ('keep-1',        'First page',               'Keep a memory.',                               'Memories',  'common',    'together', false, 300),
  ('keep-10',       'Scrapbookers',             'Keep 10 memories.',                            'Memories',  'uncommon',  'together', false, 310),
  ('keep-25',       'Memory lane',              'Keep 25 memories.',                            'Memories',  'rare',      'together', false, 320),
  ('note-1',        'Dear us',                  'Write a note in the Scrapbook.',               'Memories',  'common',    'together', false, 330),
  ('capsule-1',     'Message in a bottle',      'Seal a time capsule.',                         'Memories',  'uncommon',  'together', false, 340),
  ('capsule-open',  'Opened together',          'Open a time capsule.',                         'Memories',  'rare',      'together', false, 350),
  ('studio-1',      'Little artists',           'Finish something in the Studio.',              'Studio',    'common',    'together', false, 400),
  ('studio-10',     'Gallery night',            'Finish 10 things in the Studio.',              'Studio',    'uncommon',  'together', false, 410),
  ('gift-1',        'A little surprise',        'Send a gift from the Studio.',                 'Studio',    'common',    'together', false, 420),
  ('chat-100',      'Chatterboxes',             'Send 100 messages.',                           'Chat',      'common',    'together', false, 500),
  ('chat-1000',     'Never a quiet night',      'Send 1,000 messages.',                         'Chat',      'uncommon',  'together', false, 510),
  ('chat-5000',     'Endless',                  'Send 5,000 messages.',                         'Chat',      'rare',      'together', false, 520);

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
  v_coop   integer;
  v_days   integer;
  v_uno    integer;
  v_xo     integer;
  v_pool   integer;
  v_run    integer;
  v_hl     integer;
  v_ships  integer;
  v_gift   integer;
  v_keep   integer;
  v_notes  integer;
  v_cap    integer;
  v_capo   integer;
  v_made   integer;
  v_gifts  integer;
  v_chat   integer;
  v_star   integer;
  v_songs  integer;
  r        record;
  v_rows   integer;
begin
  select count(*), count(*) filter (where winner is null), count(distinct game),
         count(*) filter (where state ? 'ok' and coalesce((state ->> 'ok')::boolean, false)),
         count(distinct (finished_at at time zone 'utc')::date),
         count(*) filter (where game = 'uno'), count(*) filter (where game = 'xo'),
         count(*) filter (where game = 'pl'), count(*) filter (where game = 'rn')
    into v_total, v_draws, v_kinds, v_coop, v_days, v_uno, v_xo, v_pool, v_run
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

  select count(*) filter (where ok), coalesce(sum(correct), 0) into v_hl, v_ships from public.hl_nights where room_id = p_room;
  select count(*) filter (where snapshot ? 'keepsake'), count(*) filter (where kind = 'note'), count(*)
    into v_gift, v_notes, v_keep from public.memories where room_id = p_room and deleted_at is null;
  select count(*), count(*) filter (where opened_at is not null) into v_cap, v_capo from public.capsules where room_id = p_room;
  select count(*) filter (where status = 'finished') into v_made from public.creations where room_id = p_room;
  select count(*) into v_gifts from public.creation_gifts where room_id = p_room;
  select count(*) into v_chat from public.messages where room_id = p_room and kind = 'text';
  select count(*) filter (where best_stars = 3), count(*) filter (where best_pct >= 60) into v_star, v_songs from public.duet_progress where room_id = p_room;

  for r in
    select c.key, c.name, c.hint, c.scope from public.trophy_catalog c
     where case c.key
       when 'first-game'  then v_total >= 1
       when 'ten-games'   then v_total >= 10
       when 'fifty-games' then v_total >= 50
       when 'hundred-games' then v_total >= 100
       when 'uno-10'      then v_uno >= 10
       when 'xo-10'       then v_xo >= 10
       when 'pool-5'      then v_pool >= 5
       when 'runner-5'    then v_run >= 5
       when 'days-7'      then v_days >= 7
       when 'days-30'     then v_days >= 30
       when 'first-win'   then v_most >= 1
       when 'wins-10'     then v_most >= 10
       when 'wins-25'     then v_most >= 25
       when 'wins-50'     then v_most >= 50
       when 'both-win'    then v_ppl = 2 and v_least >= 3
       when 'streak-3'    then v_streak >= 3
       when 'streak-5'    then v_streak >= 5
       when 'streak-8'    then v_streak >= 8
       when 'variety-4'   then v_kinds >= 4
       when 'variety-12'  then v_kinds >= 12
       when 'variety-20'  then v_kinds >= 20
       when 'variety-all' then v_kinds >= public.arcade_game_count()
       when 'draw'        then v_draws >= 1
       when 'draw-5'      then v_draws >= 5
       when 'coop-1'      then v_coop >= 1
       when 'coop-10'     then v_coop >= 10
       when 'coop-25'     then v_coop >= 25
       when 'lamp-1'      then v_nights >= 1
       when 'lamp-5'      then v_nights >= 5
       when 'level-5'     then v_xp >= 1000
       when 'level-10'    then v_xp >= 4500
       when 'harbor-1'    then v_hl >= 1
       when 'harbor-5'    then v_hl >= 5
       when 'harbor-100'  then v_ships >= 100
       when 'harbor-gift' then v_gift >= 1
       when 'duet-star'   then v_star >= 1
       when 'duet-all'    then v_songs >= 6
       when 'keep-1'      then v_keep >= 1
       when 'keep-10'     then v_keep >= 10
       when 'keep-25'     then v_keep >= 25
       when 'note-1'      then v_notes >= 1
       when 'capsule-1'   then v_cap >= 1
       when 'capsule-open' then v_capo >= 1
       when 'studio-1'    then v_made >= 1
       when 'studio-10'   then v_made >= 10
       when 'gift-1'      then v_gifts >= 1
       when 'chat-100'    then v_chat >= 100
       when 'chat-1000'   then v_chat >= 1000
       when 'chat-5000'   then v_chat >= 5000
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
revoke all on function public.ach_check(uuid, uuid, boolean, uuid) from public, anon, authenticated;

-- Things that are not games ask for a check too. A trophy must never get in the way of the thing that earned it.
create or replace function public.ach_after_other()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid := new.room_id;
  v_who  uuid;
begin
  begin
    if tg_table_name = 'messages' then
      if to_jsonb(new) ->> 'kind' <> 'text' or (select count(*) from public.messages where room_id = v_room and kind = 'text') not in (100, 1000, 5000) then return new; end if;
      v_who := (to_jsonb(new) ->> 'sender_id')::uuid;
    elsif tg_table_name = 'creations' and to_jsonb(new) ->> 'status' <> 'finished' then
      return new;
    else
      v_who := (select user_id from public.room_members where room_id = v_room order by user_id limit 1);
    end if;
    perform public.ach_check(v_room, v_who);
  exception when others then
    null;
  end;
  return new;
end;
$$;
revoke all on function public.ach_after_other() from public, anon, authenticated;

create trigger memories_trophies after insert on public.memories for each row execute function public.ach_after_other();
create trigger capsules_trophies after insert or update of opened_at on public.capsules for each row execute function public.ach_after_other();
create trigger creations_trophies after insert or update of status on public.creations for each row execute function public.ach_after_other();
create trigger gifts_trophies after insert on public.creation_gifts for each row execute function public.ach_after_other();
create trigger hl_nights_trophies after insert on public.hl_nights for each row execute function public.ach_after_other();
create trigger messages_trophies after insert on public.messages for each row execute function public.ach_after_other();
