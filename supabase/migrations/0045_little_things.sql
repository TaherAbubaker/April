-- April 0045 — Little Things.
--
--   lt  Little Things  co-op, no winner. Six rounds. Each round has a small theme ("Something that feels like home") and
--                      twelve little pixel objects. You each secretly pick one (and may add a few words), then both
--                      picks are revealed together. Picking the same thing is a sparkle. Every round goes on the
--                      Little Things shelf (lt_shelf) in the Museum.
--
-- Picks stay in lt_picks (no client access) until both are in, so nobody can peek. The match state only says who has picked.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 26 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.lt_picks (
  match_id uuid not null references public.game_matches (id) on delete cascade,
  round    integer not null,
  user_id  uuid not null references public.profiles (id) on delete cascade,
  obj      text not null,
  why      text not null default '' check (char_length(why) <= 60),
  primary key (match_id, round, user_id)
);
alter table public.lt_picks enable row level security;
revoke all on public.lt_picks from public, anon, authenticated;

-- The shelf: one row per round that was revealed. The Museum shows these.
create table public.lt_shelf (
  id         uuid primary key default gen_random_uuid(),
  room_id    uuid not null references public.shared_rooms (id) on delete cascade,
  match_id   uuid not null references public.game_matches (id) on delete cascade,
  round      integer not null,
  theme      text not null,
  user_a     uuid not null references public.profiles (id) on delete cascade,
  obj_a      text not null,
  why_a      text not null default '',
  user_b     uuid not null references public.profiles (id) on delete cascade,
  obj_b      text not null,
  why_b      text not null default '',
  same       boolean not null,
  made_at    timestamptz not null default now(),
  unique (match_id, round)
);
create index lt_shelf_room_idx on public.lt_shelf (room_id, made_at desc);
alter table public.lt_shelf enable row level security;
create policy lt_shelf_select_members on public.lt_shelf for select to authenticated using (public.is_room_member(room_id));
revoke all on public.lt_shelf from public, anon, authenticated;
grant select on public.lt_shelf to authenticated;

create or replace function public.lt_objects()
returns text[]
language sql
immutable
set search_path = ''
as $$ select array['heart', 'star', 'moon', 'sun', 'cloud', 'umbrella', 'flower', 'leaf', 'teacup', 'cake', 'cookie', 'apple', 'book', 'key', 'lamp', 'candle', 'letter', 'camera', 'headphones', 'note', 'kite', 'boat', 'mitten', 'sock', 'paw', 'feather', 'shell', 'balloon', 'ring', 'snowflake'] $$;

create or replace function public.lt_themes()
returns jsonb
language sql
immutable
set search_path = ''
as $$ select jsonb_build_array(
    jsonb_build_object('k', 'home', 'text', 'Something that feels like home'),
    jsonb_build_object('k', 'us', 'text', 'Something that reminds you of us'),
    jsonb_build_object('k', 'firstdate', 'text', 'Our first date, in one little thing'),
    jsonb_build_object('k', 'badday', 'text', 'What you''d give me on a bad day'),
    jsonb_build_object('k', 'rainy', 'text', 'A rainy day with me is...'),
    jsonb_build_object('k', 'smile', 'text', 'Something small that makes you smile'),
    jsonb_build_object('k', 'luck', 'text', 'What you''d keep in your pocket for luck'),
    jsonb_build_object('k', 'house', 'text', 'Our future home needs one of these'),
    jsonb_build_object('k', 'you', 'text', 'The one you''re playing with, in one little thing'),
    jsonb_build_object('k', 'sunday', 'text', 'The best part of a lazy Sunday'),
    jsonb_build_object('k', 'night', 'text', 'A little thing for the long-distance nights'),
    jsonb_build_object('k', 'letter', 'text', 'What you''d put in a letter to me'),
    jsonb_build_object('k', 'winter', 'text', 'Winter with us is...'),
    jsonb_build_object('k', 'summer', 'text', 'Summer with us is...'),
    jsonb_build_object('k', 'livingroom', 'text', 'What we''d put in our living room'),
    jsonb_build_object('k', 'souvenir', 'text', 'A tiny souvenir of this year'),
    jsonb_build_object('k', 'fifty', 'text', 'Something we''ll still have in 50 years'),
    jsonb_build_object('k', 'comfort', 'text', 'Comfort, in one little thing'),
    jsonb_build_object('k', 'wish', 'text', 'A birthday wish, shrunk down to one thing'),
    jsonb_build_object('k', 'adventure', 'text', 'What we''d take on an adventure')) $$;

create or replace function public.lt_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_themes jsonb := '[]'::jsonb;
  t        jsonb;
  v_opts   jsonb;
  v_id     uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  for t in select x from jsonb_array_elements(public.lt_themes()) x order by random() limit 6 loop
    select to_jsonb(array_agg(o)) into v_opts from (select o from unnest(public.lt_objects()) o order by random() limit 12) q;
    v_themes := v_themes || jsonb_build_array(t || jsonb_build_object('opts', v_opts));
  end loop;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'lt', p_a, p_b, null,
          jsonb_build_object('phase', 'pick', 'round', 0, 'rounds', 6, 'themes', v_themes, 'picked', '{}'::jsonb, 'ready', '{}'::jsonb,
                             'reveal', null, 'same', 0, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  return v_id;
end;
$$;

-- Lock in your pick for this round. Both picked: the round is revealed and goes on the shelf.
create or replace function public.lt_pick(p_match uuid, p_obj text, p_why text default '')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m      public.game_matches := public.game_open(p_match, 'lt');
  v_me   uuid := (select auth.uid());
  s      jsonb := m.state;
  v_r    integer := (s ->> 'round')::integer;
  v_th   jsonb := s -> 'themes' -> v_r;
  v_why  text := left(btrim(coalesce(p_why, '')), 60);
  v_rows integer;
  pa     public.lt_picks;
  pb     public.lt_picks;
begin
  if s ->> 'phase' <> 'pick' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_obj is null or not ((v_th -> 'opts') @> to_jsonb(p_obj)) then raise exception 'bad_pick' using errcode = 'P0001'; end if;
  insert into public.lt_picks (match_id, round, user_id, obj, why) values (p_match, v_r, v_me, p_obj, v_why) on conflict do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then raise exception 'already_picked' using errcode = 'P0001'; end if;
  s := jsonb_set(s, array['picked', v_me::text], 'true'::jsonb);
  if (select count(*) from public.lt_picks where match_id = p_match and round = v_r) = 2 then
    select * into pa from public.lt_picks where match_id = p_match and round = v_r and user_id = m.player_a;
    select * into pb from public.lt_picks where match_id = p_match and round = v_r and user_id = m.player_b;
    insert into public.lt_shelf (room_id, match_id, round, theme, user_a, obj_a, why_a, user_b, obj_b, why_b, same)
    values (m.room_id, p_match, v_r, v_th ->> 'text', pa.user_id, pa.obj, pa.why, pb.user_id, pb.obj, pb.why, pa.obj = pb.obj)
    on conflict do nothing;
    s := s || jsonb_build_object('phase', 'reveal', 'ready', '{}'::jsonb,
      'same', (s ->> 'same')::integer + case when pa.obj = pb.obj then 1 else 0 end,
      'reveal', jsonb_build_object('round', v_r, 'text', v_th ->> 'text', 'same', pa.obj = pb.obj,
                                   'picks', jsonb_build_object(pa.user_id::text, jsonb_build_object('obj', pa.obj, 'why', pa.why),
                                                               pb.user_id::text, jsonb_build_object('obj', pb.obj, 'why', pb.why))),
      'last', jsonb_build_object('kind', 'reveal'));
  else
    s := s || jsonb_build_object('last', jsonb_build_object('kind', 'pick'));
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

-- Both press Next: the next round, or the end of the game after the sixth.
create or replace function public.lt_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'lt');
  v_me uuid := (select auth.uid());
  s    jsonb := m.state;
  v_r  integer := (s ->> 'round')::integer;
begin
  if s ->> 'phase' <> 'reveal' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  s := jsonb_set(s, array['ready', v_me::text], 'true'::jsonb);
  if (s -> 'ready' ->> m.player_a::text) = 'true' and (s -> 'ready' ->> m.player_b::text) = 'true' then
    if v_r < (s ->> 'rounds')::integer - 1 then
      s := s || jsonb_build_object('phase', 'pick', 'round', v_r + 1, 'picked', '{}'::jsonb, 'ready', '{}'::jsonb, 'reveal', null,
                                   'last', jsonb_build_object('kind', 'round'));
    else
      perform public.coop_finish(p_match, s || jsonb_build_object('phase', 'done', 'last', jsonb_build_object('kind', 'end')), true);
      return;
    end if;
  end if;
  perform public.gm_set(p_match, s);
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''hl'', ''os'')', '''hl'', ''os'', ''lt'')');
  v_def := replace(v_def, 'if v_game = ''os'' then return public.os_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''os'' then return public.os_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''lt'' then return public.lt_create(r.room_id, r.from_user, v_uid); end if;');
  if position('lt_create' in v_def) = 0 or position('''lt'')' in v_def) = 0 then raise exception 'game_accept_invite patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.lt_objects(), public.lt_themes(), public.lt_create(uuid, uuid, uuid), public.lt_pick(uuid, text, text),
  public.lt_next(uuid), public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.lt_pick(uuid, text, text), public.lt_next(uuid), public.game_accept_invite(uuid) to authenticated;
