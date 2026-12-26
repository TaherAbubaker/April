-- April 0057 — Know Your Person (game 35, key kp): how well do you two know each other?
-- Twelve rounds, taking turns being the one who is guessed about. You can write your own questions first (typed, with 2-4
-- answers and an optional photo); the rest come from a deck of 36. A custom question's right answer is the one its author
-- marked; for a deck question the person it is about picks their real answer in secret. Everything you answered together
-- counts: score 6 or more of 12 is a win for both of you.
-- Photos live in the private bucket kyp-photos and are deleted as soon as the round they belong to is over.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd', 'lr', 'od', 'kp'));

create or replace function public.arcade_game_count()
returns integer language sql immutable set search_path = '' as $$ select 35 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.kp_deck (
  id      text primary key,
  prompt  text not null,
  options jsonb not null
);
alter table public.kp_deck enable row level security;
revoke all on public.kp_deck from public, anon, authenticated;
insert into public.kp_deck (id, prompt, options) values
('d01', $q$What would I pick for a lazy Sunday?$q$, '["A long movie", "A walk outside", "Sleeping in", "Cooking something big"]'::jsonb),
('d02', $q$My go-to comfort food is...$q$, '["Something cheesy", "Something sweet", "Soup or stew", "Fries"]'::jsonb),
('d03', $q$How do I take my morning drink?$q$, '["Coffee, strong", "Tea", "Something cold", "I skip it"]'::jsonb),
('d04', $q$If I could live anywhere, it would be...$q$, '["By the sea", "In the mountains", "In a big city", "In a tiny village"]'::jsonb),
('d05', $q$Which season am I happiest in?$q$, '["Spring", "Summer", "Autumn", "Winter"]'::jsonb),
('d06', $q$What would I rather do on a trip?$q$, '["Wander with no plan", "Follow a careful plan", "Eat my way through it", "Relax by the water"]'::jsonb),
('d07', $q$What makes me laugh the most?$q$, '["Silly voices", "Dry sarcasm", "Clumsy accidents", "Old inside jokes"]'::jsonb),
('d08', $q$When I am stressed I usually...$q$, '["Go quiet", "Talk it all out", "Keep busy", "Need a nap"]'::jsonb),
('d09', $q$My ideal evening is...$q$, '["Games together", "A film and snacks", "A long call", "Time alone"]'::jsonb),
('d10', $q$Which would I pick as a superpower?$q$, '["Flying", "Invisibility", "Reading minds", "Pausing time"]'::jsonb),
('d11', $q$What do I notice first about a place?$q$, '["The smell", "The people", "The light", "The sounds"]'::jsonb),
('d12', $q$What would I do with a free day?$q$, '["Build or make something", "See friends", "Explore somewhere new", "Do absolutely nothing"]'::jsonb),
('d13', $q$Which snack am I most likely to steal?$q$, '["Chocolate", "Chips", "Fruit", "Bread or pastry"]'::jsonb),
('d14', $q$My phone is usually...$q$, '["On silent", "Almost out of battery", "At 100 percent", "Lost somewhere"]'::jsonb),
('d15', $q$I am happiest when I...$q$, '["Finish a project", "Hear good news", "Am with you", "Find a quiet corner"]'::jsonb),
('d16', $q$What kind of music do I reach for first?$q$, '["Calm and soft", "Upbeat", "Something nostalgic", "Whatever is new"]'::jsonb),
('d17', $q$Which would I pick for a pet?$q$, '["A cat", "A dog", "A tiny dragon", "Something that swims"]'::jsonb),
('d18', $q$What is my biggest small fear?$q$, '["Being late", "Bugs", "Heights", "Forgetting something"]'::jsonb),
('d19', $q$How do I handle a deadline?$q$, '["Start early", "Panic at the last minute", "Make a list", "Ask for help"]'::jsonb),
('d20', $q$What would I rather have on a rainy day?$q$, '["Blanket and book", "A game night", "A long walk in the rain", "A noisy cafe"]'::jsonb),
('d21', $q$Which colour fits my mood most days?$q$, '["Warm orange", "Deep blue", "Soft green", "Bold red"]'::jsonb),
('d22', $q$What would I pick as a dinner treat?$q$, '["Pizza", "Something grilled", "A big dessert", "Something I cook myself"]'::jsonb),
('d23', $q$My favourite way to be cheered up is...$q$, '["A hug", "A joke", "A surprise snack", "A long chat"]'::jsonb),
('d24', $q$What do I do first in the morning?$q$, '["Check my phone", "Stretch", "Eat", "Hit snooze"]'::jsonb),
('d25', $q$Which of these is most me?$q$, '["Planner", "Dreamer", "Joker", "Fixer"]'::jsonb),
('d26', $q$What would I want in a tiny house?$q$, '["A huge window", "A reading nook", "A big kitchen", "A workshop"]'::jsonb),
('d27', $q$What would I pack first for a trip?$q$, '["Headphones", "A charger", "Snacks", "A book or a game"]'::jsonb),
('d28', $q$What is my kind of adventure?$q$, '["A cave", "A forest trail", "A new city", "A late-night drive"]'::jsonb),
('d29', $q$What do I do with a free hour?$q$, '["Draw or build", "Scroll", "Tidy up", "Take a nap"]'::jsonb),
('d30', $q$If we got a surprise day off together, I would pick...$q$, '["Theme park", "Beach", "Museum", "Staying in"]'::jsonb),
('d31', $q$What is the best gift to get me?$q$, '["Something handmade", "Something useful", "Something silly", "Something to eat"]'::jsonb),
('d32', $q$Which is my winter habit?$q$, '["Hot drinks", "Big jumpers", "Staying inside", "Watching snow"]'::jsonb),
('d33', $q$How do I like to say sorry?$q$, '["With words", "With a small gift", "With a hug", "By fixing the problem"]'::jsonb),
('d34', $q$What is my sleep style?$q$, '["Early bird", "Night owl", "Anytime, anywhere", "Light and restless"]'::jsonb),
('d35', $q$Which would I never skip?$q$, '["Breakfast", "Dessert", "Water", "A good song"]'::jsonb),
('d36', $q$What is my best quality, in my own opinion?$q$, '["Kindness", "Humour", "Patience", "Curiosity"]'::jsonb);

-- Questions written by the players. Includes the right answer, so clients never read this table directly.
create table public.kp_questions (
  id         uuid primary key default gen_random_uuid(),
  match_id   uuid not null references public.game_matches (id) on delete cascade,
  author     uuid not null,
  prompt     text not null check (char_length(prompt) between 3 and 140),
  options    jsonb not null,
  answer     integer not null check (answer between 0 and 3),
  photo_path text,
  used       boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.kp_questions enable row level security;
revoke all on public.kp_questions from public, anon, authenticated;

-- A deck question's secret answer, kept only until the guess is in.
create table public.kp_secret (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  round    integer not null,
  answer   integer not null,
  primary key (match_id, round)
);
alter table public.kp_secret enable row level security;
revoke all on public.kp_secret from public, anon, authenticated;

create table public.kp_done (
  id       uuid primary key default gen_random_uuid(),
  room_id  uuid not null references public.shared_rooms (id) on delete cascade,
  match_id uuid not null unique,
  score    integer not null,
  total    integer not null,
  made_at  timestamptz not null default now()
);
alter table public.kp_done enable row level security;
revoke all on public.kp_done from public, anon, authenticated;
grant select on public.kp_done to authenticated;
create policy kp_done_select on public.kp_done for select to authenticated using (public.is_room_member(room_id));

-- Photo storage: private, room members only, path is <room id>/<match id>/<file>.
create or replace function public.kyp_path_ok(p_name text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,80}$'
     and exists (
       select 1 from public.game_matches m
        where m.id = split_part(p_name, '/', 2)::uuid
          and m.room_id = split_part(p_name, '/', 1)::uuid
          and m.game = 'kp'
          and public.is_room_member(m.room_id));
$$;
revoke all on function public.kyp_path_ok(text) from public, anon;
grant execute on function public.kyp_path_ok(text) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kyp-photos', 'kyp-photos', false, 4194304, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy kyp_files_read on storage.objects for select to authenticated
  using (bucket_id = 'kyp-photos' and public.kyp_path_ok(name));
create policy kyp_files_add on storage.objects for insert to authenticated
  with check (bucket_id = 'kyp-photos' and public.kyp_path_ok(name));
create policy kyp_files_remove on storage.objects for delete to authenticated
  using (bucket_id = 'kyp-photos' and public.kyp_path_ok(name));

-- Best-effort sweep of a match's photos (the app deletes through the Storage API first; this is the backstop).
create or replace function public.kp_sweep(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  begin
    delete from storage.objects where bucket_id = 'kyp-photos' and split_part(name, '/', 2) = p_match::text;
  exception when others then null;
  end;
  update public.kp_questions set photo_path = null where match_id = p_match;
end;
$$;
revoke all on function public.kp_sweep(uuid) from public, anon, authenticated;

create or replace function public.kp_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.game <> 'kp' or new.status = 'active' or old.status <> 'active' then return new; end if;
  begin
    if new.status = 'finished' then
      insert into public.kp_done (room_id, match_id, score, total)
      values (new.room_id, new.id, coalesce((new.state ->> 'score')::int, 0), coalesce((new.state ->> 'total')::int, 12))
      on conflict (match_id) do nothing;
    end if;
    perform public.kp_sweep(new.id);
  exception when others then null;
  end;
  return new;
end;
$$;
revoke all on function public.kp_record() from public, anon, authenticated;
create trigger game_matches_kp_record after update on public.game_matches
  for each row execute function public.kp_record();

create or replace function public.kp_open(p_match uuid)
returns public.game_matches language plpgsql security definer set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g is distinct from 'kp' then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, 'kp');
end;
$$;

create or replace function public.kp_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'kp', p_a, p_b, null, jsonb_build_object(
    'phase', 'write', 'round', 0, 'total', 12, 'score', 0, 'cur', null, 'last', null, 'deck_used', '[]'::jsonb,
    'ready', jsonb_build_object(p_a::text, false, p_b::text, false),
    'counts', jsonb_build_object(p_a::text, 0, p_b::text, 0)))
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.kp_add(p_match uuid, p_prompt text, p_options jsonb, p_answer integer, p_photo text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.kp_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; n integer; v_id uuid; o jsonb; opts jsonb := '[]'::jsonb; seen text[] := '{}'; t text;
begin
  if s ->> 'phase' <> 'write' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if (s -> 'ready' ->> v_me::text)::boolean then raise exception 'already_ready' using errcode = 'P0001'; end if;
  p_prompt := btrim(coalesce(p_prompt, ''));
  if char_length(p_prompt) < 3 or char_length(p_prompt) > 140 then raise exception 'bad_question' using errcode = 'P0001'; end if;
  if jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) not between 2 and 4 then raise exception 'bad_options' using errcode = 'P0001'; end if;
  for o in select * from jsonb_array_elements(p_options) loop
    t := btrim(coalesce(o #>> '{}', ''));
    if t = '' or char_length(t) > 60 or lower(t) = any (seen) then raise exception 'bad_options' using errcode = 'P0001'; end if;
    seen := seen || lower(t); opts := opts || to_jsonb(t);
  end loop;
  if p_answer < 0 or p_answer >= jsonb_array_length(opts) then raise exception 'bad_options' using errcode = 'P0001'; end if;
  if p_photo is not null and p_photo !~ ('^' || m.room_id::text || '/' || m.id::text || '/[A-Za-z0-9._-]{1,80}$') then raise exception 'bad_photo' using errcode = 'P0001'; end if;
  select count(*) into n from public.kp_questions where match_id = p_match and author = v_me;
  if n >= 4 then raise exception 'too_many' using errcode = 'P0001'; end if;
  insert into public.kp_questions (match_id, author, prompt, options, answer, photo_path)
  values (p_match, v_me, p_prompt, opts, p_answer, p_photo) returning id into v_id;
  s := jsonb_set(s, array['counts', v_me::text], to_jsonb(n + 1));
  perform public.gm_set(p_match, s);
  return v_id;
end;
$$;

create or replace function public.kp_remove(p_match uuid, p_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.kp_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; v_path text; n integer;
begin
  if s ->> 'phase' <> 'write' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  delete from public.kp_questions where id = p_id and match_id = p_match and author = v_me returning photo_path into v_path;
  select count(*) into n from public.kp_questions where match_id = p_match and author = v_me;
  s := jsonb_set(s, array['counts', v_me::text], to_jsonb(n));
  perform public.gm_set(p_match, s);
  return v_path;
end;
$$;

-- The caller's own questions (with the answers they chose).
create or replace function public.kp_mine(p_match uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare v_me uuid := (select auth.uid());
begin
  if not exists (select 1 from public.game_matches g where g.id = p_match and g.game = 'kp' and v_me in (g.player_a, g.player_b)) then
    raise exception 'no_such_match' using errcode = 'P0001';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'prompt', prompt, 'options', options, 'answer', answer, 'photo', photo_path, 'used', used) order by created_at)
                     from public.kp_questions where match_id = p_match and author = v_me), '[]'::jsonb);
end;
$$;

-- Begin round p_round: the subject is player A on odd rounds, B on even ones.
create or replace function public.kp_start_round(m public.game_matches, s jsonb, p_round integer)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  subj uuid := case when p_round % 2 = 1 then m.player_a else m.player_b end;
  q public.kp_questions; d public.kp_deck;
begin
  select * into q from public.kp_questions where match_id = m.id and author = subj and not used order by created_at limit 1 for update;
  if found then
    update public.kp_questions set used = true where id = q.id;
    s := jsonb_set(s, '{cur}', jsonb_build_object('round', p_round, 'subject', subj, 'kind', 'custom', 'qid', q.id,
      'prompt', q.prompt, 'options', q.options, 'photo', q.photo_path, 'stage', 'guess'));
  else
    select * into d from public.kp_deck where not (s -> 'deck_used' ? id) order by random() limit 1;
    if not found then select * into d from public.kp_deck order by random() limit 1; end if;
    s := jsonb_set(s, '{deck_used}', (s -> 'deck_used') || to_jsonb(d.id));
    s := jsonb_set(s, '{cur}', jsonb_build_object('round', p_round, 'subject', subj, 'kind', 'deck',
      'prompt', d.prompt, 'options', d.options, 'photo', null, 'stage', 'subject'));
  end if;
  s := jsonb_set(s, '{round}', to_jsonb(p_round));
  return jsonb_set(s, '{phase}', '"play"');
end;
$$;
revoke all on function public.kp_start_round(public.game_matches, jsonb, integer) from public, anon, authenticated;

create or replace function public.kp_ready(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.kp_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state;
begin
  if s ->> 'phase' <> 'write' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  s := jsonb_set(s, array['ready', v_me::text], 'true'::jsonb);
  if (s -> 'ready' ->> m.player_a::text)::boolean and (s -> 'ready' ->> m.player_b::text)::boolean then
    s := public.kp_start_round(m, s, 1);
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

create or replace function public.kp_pick(p_match uuid, p_idx integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.kp_open(p_match);
  v_me uuid := (select auth.uid());
  s jsonb := m.state; cur jsonb := s -> 'cur'; rd integer := (s ->> 'round')::int;
  subj uuid; n integer; ans integer; hit boolean;
begin
  if s ->> 'phase' <> 'play' or cur is null then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  subj := (cur ->> 'subject')::uuid;
  n := jsonb_array_length(cur -> 'options');
  if p_idx < 0 or p_idx >= n then raise exception 'bad_choice' using errcode = 'P0001'; end if;
  if cur ->> 'stage' = 'subject' then
    if v_me <> subj then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    insert into public.kp_secret (match_id, round, answer) values (p_match, rd, p_idx);
    s := jsonb_set(s, '{cur,stage}', '"guess"');
  elsif cur ->> 'stage' = 'guess' then
    if v_me = subj then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
    if cur ->> 'kind' = 'custom' then select answer into ans from public.kp_questions where id = (cur ->> 'qid')::uuid;
    else select answer into ans from public.kp_secret where match_id = p_match and round = rd; end if;
    hit := p_idx = ans;
    s := jsonb_set(s, '{cur,stage}', '"reveal"');
    s := jsonb_set(s, '{score}', to_jsonb((s ->> 'score')::int + case when hit then 1 else 0 end));
    s := jsonb_set(s, '{last}', jsonb_build_object('round', rd, 'subject', subj, 'guess', p_idx, 'answer', ans, 'right', hit));
    delete from public.kp_secret where match_id = p_match and round = rd;
  else
    raise exception 'bad_phase' using errcode = 'P0001';
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

-- Move on from a revealed round. Either of you can do it; the app deletes the round's photo first.
create or replace function public.kp_next(p_match uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  m public.game_matches := public.kp_open(p_match);
  s jsonb := m.state; rd integer := (s ->> 'round')::int; v_path text;
begin
  if s ->> 'phase' <> 'play' or s -> 'cur' ->> 'stage' <> 'reveal' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  v_path := s -> 'cur' ->> 'photo';
  if v_path is not null then
    begin delete from storage.objects where bucket_id = 'kyp-photos' and name = v_path; exception when others then null; end;
    update public.kp_questions set photo_path = null where match_id = p_match and photo_path = v_path;
  end if;
  if rd >= (s ->> 'total')::int then
    s := jsonb_set(s, '{cur}', 'null'::jsonb);
    s := jsonb_set(s, '{phase}', '"done"');
    perform public.coop_finish(p_match, s, (s ->> 'score')::int >= 6);
    return;
  end if;
  s := public.kp_start_round(m, s, rd + 1);
  perform public.gm_set(p_match, s);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, 'if v_game = ''od'' then return public.od_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''od'' then return public.od_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''kp'' then return public.kp_create(r.room_id, r.from_user, v_uid); end if;');
  v_def := replace(v_def, 'not in (''od'', ''lr'', ''uno''', 'not in (''kp'', ''od'', ''lr'', ''uno''');
  if position('kp_create' in v_def) = 0 or position('''kp'', ''od''' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.kp_open(uuid), public.kp_create(uuid, uuid, uuid), public.kp_add(uuid, text, jsonb, integer, text),
  public.kp_remove(uuid, uuid), public.kp_mine(uuid), public.kp_ready(uuid), public.kp_pick(uuid, integer), public.kp_next(uuid)
  from public, anon, authenticated;
grant execute on function public.kp_add(uuid, text, jsonb, integer, text), public.kp_remove(uuid, uuid), public.kp_mine(uuid),
  public.kp_ready(uuid), public.kp_pick(uuid, integer), public.kp_next(uuid) to authenticated;
