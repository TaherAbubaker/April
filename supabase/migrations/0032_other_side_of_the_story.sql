-- April 0032 — The Other Side of the Story.
--
--   os  The Other Side of the Story  co-op whodunit. Every case is a story (os_stories) with four suspects and four
--                                    possible motives, rolled fresh each time (who did it, why, and who saw what).
--                                    Both players read the same scene clues, but each only holds their own slice:
--                                    one saw who had the first clue (e.g. frosting), the other saw who had the second
--                                    (e.g. ribbon). Each slice alone leaves two suspects; together they leave one.
--                                    Each also has an unreliable opinion ("What I think") aimed at an innocent suspect.
--                                    Motive works the same way: each overheard two possible reasons, one in common.
--                                    They talk it through, then both lock in the same culprit and motive. Three tries.
--
-- The truth and the slices live in os_secrets / os_stories (no client access). os_view returns only the caller's slice.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os'));

create table public.os_stories (
  id   integer primary key,
  data jsonb not null
);
alter table public.os_stories enable row level security;
revoke all on public.os_stories from public, anon, authenticated;

create table public.os_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  truth    jsonb not null,
  picks    jsonb not null default '{}'::jsonb
);
alter table public.os_secrets enable row level security;
revoke all on public.os_secrets from public, anon, authenticated;

-- Story fields: title, intro, suspects[{name,look,blurb}], a/b {evidence, seen, yes, no}, motives[{name,text,l0,l1,confession}],
-- views[{who}] (view 0 saw attribute a, view 1 saw attribute b), opinions[2], epilogue ({culprit} and {confession} are filled in).
insert into public.os_stories (id, data) values
(1, $j$
{
 "title": "The Missing Birthday Cake",
 "intro": "The cake was on the table at nine. At ten past, the table was empty, and the party was about to start. Somebody in this room knows where it went.",
 "suspects": [
  {"name": "Lucky", "look": "cat", "blurb": "The cat. Claims she was asleep. Nobody saw her sleeping."},
  {"name": "Biscuit", "look": "dog", "blurb": "The neighbour's dog. Very polite. Very hungry."},
  {"name": "Pip", "look": "kid", "blurb": "Seven years old and seven candles' worth of ideas."},
  {"name": "Auntie Moth", "look": "moth", "blurb": "Arrived early, stayed by the lamp, says she saw nothing."}
 ],
 "a": {"evidence": "Little frosting-coloured footprints lead away from the table.", "seen": "You stood by the kitchen door and had a good look at everyone as they went past.", "yes": "Frosting on them", "no": "Spotless"},
 "b": {"evidence": "A scrap of red ribbon was left on the cake stand.", "seen": "You were by the window and watched who was tangled up in the party ribbons.", "yes": "Red ribbon on them", "no": "No ribbon"},
 "motives": [
  {"name": "Hunger", "text": "Could not wait any longer.", "l0": "I heard a stomach growl right before the lights flickered.", "l1": "Somebody muttered 'just one tiny bite' in the dark.", "confession": "They only meant to take one bite. Then it was two. Then it was a cake-shaped absence."},
  {"name": "Surprise", "text": "Hid it to make the party better.", "l0": "There was a whisper: 'Shh, it's a surprise.'", "l1": "I heard the cupboard door close very, very gently.", "confession": "They hid it in the cupboard to bring it out with sparklers. The sparklers were still in the shop."},
  {"name": "Left out", "text": "Felt left out of the planning.", "l0": "Someone sighed and said nobody asked them about the flavour.", "l1": "I heard 'Of course I wasn't invited to choose' from the hallway.", "confession": "Nobody had asked them what flavour it should be. They took the cake to make a point. The point was lost in the frosting."},
  {"name": "Mischief", "text": "Wanted to see what would happen.", "l0": "I heard giggling that did not stop.", "l1": "Someone said 'Everyone will freak out' and then tiptoed away.", "confession": "They wanted to see what would happen. What happened was a lot of gasping. Worth it, they say."}
 ],
 "views": [{"who": "By the kitchen door"}, {"who": "By the window"}],
 "opinions": ["{name}? Wouldn't surprise me. {name} always has a sweet tooth.", "I'd look at {name} if I were you. Far too quiet all evening."],
 "epilogue": "It was {culprit}. {confession} The cake was found, slightly shorter. The party went on."
}
$j$::jsonb),
(2, $j$
{
 "title": "The Night the Jukebox Went Quiet",
 "intro": "One minute the jukebox was playing the good song. The next: silence, a click, and a very guilty-feeling hush. Somebody touched it.",
 "suspects": [
  {"name": "Old Walter", "look": "elder", "blurb": "The neighbour. Has opinions about every song."},
  {"name": "Rocco", "look": "raccoon", "blurb": "Showed up for the snacks. Stayed for the buttons."},
  {"name": "Pip", "look": "kid", "blurb": "Can reach every button. Not allowed to."},
  {"name": "Mothball", "look": "moth", "blurb": "Loves anything with a glowing light."}
 ],
 "a": {"evidence": "There is a greasy smudge on the jukebox's back panel.", "seen": "You were by the snack table and noticed who had been handling the greasy chips.", "yes": "Greasy fingers", "no": "Clean hands"},
 "b": {"evidence": "A coin that is not a game token is stuck in the slot.", "seen": "You were by the door and heard whose pockets jingled when they walked.", "yes": "Jingling pockets", "no": "Silent pockets"},
 "motives": [
  {"name": "Silence", "text": "Wanted a break from the song.", "l0": "Somebody whispered 'Not this song again.'", "l1": "I heard a sigh of relief when the music stopped.", "confession": "They had heard that song four hundred times. They pulled the plug and enjoyed the quiet for exactly nine seconds."},
  {"name": "Fixing it", "text": "Tried to help and made it worse.", "l0": "I heard 'It just needs a little nudge.'", "l1": "Something went 'bonk' followed by 'oh no'.", "confession": "It had a tiny hiccup. They tried to fix it. Now it has a larger hiccup."},
  {"name": "Coins", "text": "Thought there was money inside.", "l0": "Somebody said 'There must be coins in there.'", "l1": "I heard shaking. Rattling. More shaking.", "confession": "They were sure there was treasure inside. There was a lot of dust and one very old song."},
  {"name": "Different song", "text": "Wanted to play something else.", "l0": "Someone muttered 'I have a better one.'", "l1": "I heard buttons being pressed in a hopeful rhythm.", "confession": "They had a better song. The jukebox had other ideas. The song is, in fairness, better."}
 ],
 "views": [{"who": "By the snack table"}, {"who": "By the door"}],
 "opinions": ["I saw {name} hovering near the jukebox earlier. Looked shifty.", "If you ask me it's {name}. Always touching things."],
 "epilogue": "It was {culprit}. {confession} The music came back, a little unsure of itself."
}
$j$::jsonb),
(3, $j$
{
 "title": "The Overwatered Fern",
 "intro": "The fern was fine at breakfast. By evening it is soaked, a little offended, and the soil is sloshing. Someone has been very generous with the watering can.",
 "suspects": [
  {"name": "Lucky", "look": "cat", "blurb": "Knocked over exactly one glass this week. Probably unrelated."},
  {"name": "Gran Olive", "look": "elder", "blurb": "Believes every plant is thirsty. All the time."},
  {"name": "The Postman", "look": "postie", "blurb": "Only meant to leave a parcel. Stayed for the tour."},
  {"name": "Theo", "look": "kid", "blurb": "Is convinced fern leaves grow faster with encouragement."}
 ],
 "a": {"evidence": "The watering can is still dripping by the door.", "seen": "You were sitting by the door, where the watering can lives, and saw whose sleeves were wet.", "yes": "Wet sleeves", "no": "Dry sleeves"},
 "b": {"evidence": "A trail of potting soil leads out of the room.", "seen": "You were by the sofa and spotted whose shoes were muddy as they left.", "yes": "Muddy shoes", "no": "Clean shoes"},
 "motives": [
  {"name": "Thirsty fern", "text": "Honestly thought it looked thirsty.", "l0": "Somebody said 'Poor thing, it looks so dry.'", "l1": "I heard the can pouring for a long time, and a hum.", "confession": "It looked a bit droopy. They gave it a drink. Then another. Then a third, to be sure."},
  {"name": "Too much love", "text": "Cared a little too much.", "l0": "I heard 'You deserve all the water.' Sweet, but concerning.", "l1": "Someone was whispering encouragement to the plant.", "confession": "They love that fern more than anyone has loved a fern. The fern needed that less than they thought."},
  {"name": "Growth plan", "text": "Wanted it to grow faster.", "l0": "I heard 'Let's see you be a tree by Friday.'", "l1": "Someone was measuring the leaves with a ruler.", "confession": "They had a plan for a bigger fern, quickly. The fern did not read the plan."},
  {"name": "Covering a spill", "text": "Was hiding a different spill.", "l0": "Somebody said 'Maybe the fern will drink it up.'", "l1": "I heard a clink, a splash and a very quick 'nothing happened'.", "confession": "A glass had tipped over, and the fern was the closest thing to blame. Now the fern is the one in trouble."}
 ],
 "views": [{"who": "By the door"}, {"who": "By the sofa"}],
 "opinions": ["Honestly? {name}. I just have a feeling.", "It's got to be {name}. They looked far too innocent."],
 "epilogue": "It was {culprit}. {confession} The fern is recovering. It would like everyone to leave it alone for a week."
}
$j$::jsonb);

-- "A and B" for two suspect indexes.
create or replace function public.os_pair(p_story jsonb, p_i integer, p_j integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select (p_story -> 'suspects' -> p_i ->> 'name') || ' and ' || (p_story -> 'suspects' -> p_j ->> 'name');
$$;

create or replace function public.os_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_story integer;
  v_data  jsonb;
  v_s     integer[];
  v_m     integer[];
  v_aw    uuid := case when random() < 0.5 then p_a else p_b end;
  v_id    uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  -- the story this room has seen least; ties at random
  select st.id into v_story
    from public.os_stories st
    left join (select (state ->> 'story')::integer as sid, count(*) as n from public.game_matches
                where room_id = p_room and game = 'os' group by 1) c on c.sid = st.id
   order by coalesce(c.n, 0), random() limit 1;
  select data into v_data from public.os_stories where id = v_story;
  select array_agg(i order by random()) into v_s from generate_series(0, 3) i;
  select array_agg(i order by random()) into v_m from generate_series(0, 3) i;

  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'os', p_a, p_b, null,
          jsonb_build_object('story', v_story, 'title', v_data ->> 'title', 'intro', v_data ->> 'intro', 'suspects', v_data -> 'suspects',
                             'motives', (select jsonb_agg(jsonb_build_object('name', x ->> 'name', 'text', x ->> 'text')) from jsonb_array_elements(v_data -> 'motives') x),
                             'evidence', jsonb_build_array(v_data -> 'a' ->> 'evidence', v_data -> 'b' ->> 'evidence'),
                             'attempt', 0, 'max', 3, 'locked', '{}'::jsonb, 'history', '[]'::jsonb, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  -- culprit k; x shares the first clue, y shares the second, z shares neither. Same for motive.
  insert into public.os_secrets (match_id, truth)
  values (v_id, jsonb_build_object('k', v_s[1], 'x', v_s[2], 'y', v_s[3], 'z', v_s[4], 'mk', v_m[1], 'mx', v_m[2], 'my', v_m[3], 'mz', v_m[4], 'aw', v_aw));
  return v_id;
end;
$$;

-- Your own slice of the story. Nobody else's.
create or replace function public.os_view(p_match uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  m    public.game_matches;
  t    jsonb;
  d    jsonb;
  v_me uuid := (select auth.uid());
  v_a  boolean;
  v_at jsonb;
  v_ay text;
  v_an text;
  v_op integer;
  v_h  jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'os';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  select truth into t from public.os_secrets where match_id = p_match;
  select data into d from public.os_stories where id = (m.state ->> 'story')::integer;
  v_a := (t ->> 'aw')::uuid = v_me;
  v_at := case when v_a then d -> 'a' else d -> 'b' end;
  -- who had the clue: the culprit and one decoy; the other two did not
  if v_a then
    v_ay := public.os_pair(d, (t ->> 'k')::integer, (t ->> 'x')::integer);
    v_an := public.os_pair(d, (t ->> 'y')::integer, (t ->> 'z')::integer);
    v_op := (t ->> 'z')::integer;
    select jsonb_agg(jsonb_build_object('idx', i, 'line', d -> 'motives' -> i ->> 'l0') order by random())
      into v_h from unnest(array[(t ->> 'mk')::integer, (t ->> 'mx')::integer]) i;
  else
    v_ay := public.os_pair(d, (t ->> 'k')::integer, (t ->> 'y')::integer);
    v_an := public.os_pair(d, (t ->> 'x')::integer, (t ->> 'z')::integer);
    v_op := (t ->> 'x')::integer;
    select jsonb_agg(jsonb_build_object('idx', i, 'line', d -> 'motives' -> i ->> 'l1') order by random())
      into v_h from unnest(array[(t ->> 'mk')::integer, (t ->> 'my')::integer]) i;
  end if;
  return jsonb_build_object(
    'where', d -> 'views' -> (case when v_a then 0 else 1 end) ->> 'who',
    'saw', jsonb_build_array(v_at ->> 'seen', (v_at ->> 'yes') || ': ' || v_ay || '.', (v_at ->> 'no') || ': ' || v_an || '.'),
    'think', replace(d -> 'opinions' ->> (case when v_a then 0 else 1 end), '{name}', d -> 'suspects' -> v_op ->> 'name'),
    'heard', v_h);
end;
$$;

-- Lock in an accusation. When both locks are in and match, the case is judged; if they differ, both are told and unlocked.
create or replace function public.os_accuse(p_match uuid, p_culprit integer, p_motive integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'os');
  s    jsonb := m.state;
  t    jsonb;
  pk   jsonb;
  v_me uuid := (select auth.uid());
  v_o  uuid;
  v_ca integer;
  v_ma integer;
  v_cok boolean;
  v_mok boolean;
  d    jsonb;
begin
  if p_culprit not between 0 and 3 or p_motive not between 0 and 3 then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  v_o := case when v_me = m.player_a then m.player_b else m.player_a end;
  select truth, picks into t, pk from public.os_secrets where match_id = p_match for update;
  pk := pk || jsonb_build_object(v_me::text, jsonb_build_object('c', p_culprit, 'm', p_motive));
  s := jsonb_set(s, array['locked', v_me::text], 'true'::jsonb);
  if pk -> v_o::text is null then
    update public.os_secrets set picks = pk where match_id = p_match;
    perform public.gm_set(p_match, s || jsonb_build_object('last', jsonb_build_object('kind', 'lock', 'by', v_me)));
    return;
  end if;
  v_ca := (pk -> v_me::text ->> 'c')::integer;
  v_ma := (pk -> v_me::text ->> 'm')::integer;
  if v_ca <> (pk -> v_o::text ->> 'c')::integer or v_ma <> (pk -> v_o::text ->> 'm')::integer then
    update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
    perform public.gm_set(p_match, (s || jsonb_build_object('locked', '{}'::jsonb))
      || jsonb_build_object('last', jsonb_build_object('kind', 'disagree', 'picks', pk)));
    return;
  end if;
  v_cok := v_ca = (t ->> 'k')::integer;
  v_mok := v_ma = (t ->> 'mk')::integer;
  update public.os_secrets set picks = '{}'::jsonb where match_id = p_match;
  s := s || jsonb_build_object('attempt', (s ->> 'attempt')::integer + 1, 'locked', '{}'::jsonb,
                               'history', (s -> 'history') || jsonb_build_array(jsonb_build_object('c', v_ca, 'm', v_ma, 'cok', v_cok, 'mok', v_mok)),
                               'last', jsonb_build_object('kind', case when v_cok and v_mok then 'solved' else 'wrong' end));
  if (v_cok and v_mok) or (s ->> 'attempt')::integer >= (s ->> 'max')::integer then
    select data into d from public.os_stories where id = (s ->> 'story')::integer;
    s := s || jsonb_build_object('phase', 'done', 'reveal', jsonb_build_object(
      'culprit', (t ->> 'k')::integer, 'motive', (t ->> 'mk')::integer,
      'text', replace(replace(d ->> 'epilogue', '{culprit}', d -> 'suspects' -> (t ->> 'k')::integer ->> 'name'),
                      '{confession}', d -> 'motives' -> (t ->> 'mk')::integer ->> 'confession'),
      'first', (t ->> 'x')::integer, 'second', (t ->> 'y')::integer));
    perform public.coop_finish(p_match, s, v_cok and v_mok);
  else
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

-- Take your lock back to talk some more.
create or replace function public.os_unlock(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'os');
  v_me uuid := (select auth.uid());
begin
  update public.os_secrets set picks = picks - v_me::text where match_id = p_match;
  perform public.gm_set(p_match, jsonb_set(m.state, array['locked'], (m.state -> 'locked') - v_me::text)
    || jsonb_build_object('last', jsonb_build_object('kind', 'unlock', 'by', v_me)));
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
  if v_game not in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os') then
    raise exception 'unknown_game' using errcode = '22023';
  end if;
  update public.requests set status = 'accepted', responded_at = now() where id = p_request;
  if v_game = 'xo' then return public.xo_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'uno' then return public.uno_create_match(r.room_id, r.from_user, v_uid); end if;
  if v_game in ('rn', 'du', 'pl') then return public.rt_create_match(v_game, r.room_id, r.from_user, v_uid); end if;
  if v_game = 'ms' then return public.ms_create(r.room_id, r.from_user, v_uid, coalesce(r.payload ->> 'mode', 'duel')); end if;
  if v_game = 'hl' then return public.hl_create(r.room_id, r.from_user, v_uid); end if;
  if v_game = 'os' then return public.os_create(r.room_id, r.from_user, v_uid); end if;
  return public.game_create_match(v_game, r.room_id, r.from_user, v_uid);
end;
$$;

revoke all on function public.os_pair(jsonb, integer, integer), public.os_create(uuid, uuid, uuid), public.os_view(uuid),
  public.os_accuse(uuid, integer, integer), public.os_unlock(uuid), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.os_view(uuid), public.os_accuse(uuid, integer, integer), public.os_unlock(uuid), public.game_accept_invite(uuid) to authenticated;
