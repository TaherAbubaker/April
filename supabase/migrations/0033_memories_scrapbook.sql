-- April 0033 — Memories, phase A: the Scrapbook.
--
-- A memory is something you two chose to keep: a finished game (the camera button on its result card)
-- or a note you wrote. Game memories are built HERE from the finished match, so a client can only say
-- which match to keep, never what happened in it. Each of you writes your own caption ("two voices")
-- and neither can edit the other's. Removing a memory hides it for 30 days; it can be restored, then a
-- purge deletes it for good.
--
-- A quiet "Maybe keep" tray is filled by a trigger when a game finishes, within a small budget so it
-- never nags: at most 4 a day, one per match, a 10-minute pause between them (the very first time you
-- play a game is exempt), and the tray holds 10 for 7 days.
--
-- Everything is written through security-definer functions; clients only read, and only their room's rows.

create table public.memories (
  id          uuid primary key default gen_random_uuid(),
  room_id     uuid not null references public.shared_rooms (id) on delete cascade,
  kind        text not null check (kind in ('game', 'note')),
  source_id   uuid,                                  -- the game_matches row for kind = 'game'
  title       text check (title is null or char_length(title) between 1 and 60),
  occurred_at timestamptz not null default now(),
  snapshot    jsonb not null default '{}'::jsonb,    -- built by the server, frozen
  stamp       text not null default 'hello' check (char_length(stamp) <= 24),
  pinned      boolean not null default false,
  kept_by     uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  check ((kind = 'game') = (source_id is not null))
);
create unique index memories_game_once on public.memories (room_id, source_id) where source_id is not null;
create index memories_room_idx on public.memories (room_id, occurred_at desc);

create table public.memory_captions (
  memory_id  uuid not null references public.memories (id) on delete cascade,
  author     uuid not null references public.profiles (id) on delete cascade,
  body       text not null check (char_length(body) between 1 and 280),
  mood       text check (mood in ('heart', 'star', 'sleepy', 'silly', 'teary')),
  updated_at timestamptz not null default now(),
  primary key (memory_id, author)
);

create table public.memory_suggestions (
  id           uuid primary key default gen_random_uuid(),
  room_id      uuid not null references public.shared_rooms (id) on delete cascade,
  source_id    uuid not null references public.game_matches (id) on delete cascade,
  reason       text not null,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '7 days',
  dismissed_at timestamptz,
  unique (room_id, source_id)
);

alter table public.memories enable row level security;
alter table public.memory_captions enable row level security;
alter table public.memory_suggestions enable row level security;
revoke all on public.memories, public.memory_captions, public.memory_suggestions from public, anon, authenticated;
grant select on public.memories, public.memory_captions, public.memory_suggestions to authenticated;

create policy memories_read on public.memories for select to authenticated
  using (public.is_room_member(room_id));
create policy memory_captions_read on public.memory_captions for select to authenticated
  using (exists (select 1 from public.memories m where m.id = memory_id and public.is_room_member(m.room_id)));
create policy memory_suggestions_read on public.memory_suggestions for select to authenticated
  using (public.is_room_member(room_id));

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.memories;
    alter publication supabase_realtime add table public.memory_captions;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Keeping a game
-- ---------------------------------------------------------------------------

create or replace function public.memory_keep(p_match uuid, p_caption text default null, p_mood text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_m     public.game_matches;
  v_id    uuid;
  v_coop  boolean;
  v_ok    boolean;
  v_stamp text;
  v_names jsonb;
begin
  select * into v_m from public.game_matches where id = p_match;
  if v_m.id is null or not public.is_room_member(v_m.room_id) then raise exception 'no_such_match' using errcode = '42501'; end if;
  if v_m.status <> 'finished' then raise exception 'not_finished' using errcode = '22023'; end if;
  if p_caption is not null and char_length(trim(p_caption)) > 280 then raise exception 'caption_too_long' using errcode = '22023'; end if;

  select id into v_id from public.memories where room_id = v_m.room_id and source_id = p_match;
  if v_id is not null then
    update public.memories set deleted_at = null where id = v_id;       -- keeping again brings it back
  else
    v_coop := v_m.state ? 'ok';
    v_ok := case when v_coop then coalesce((v_m.state ->> 'ok')::boolean, false) end;
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by p.id <> v_m.player_a, p.id)
      into v_names from public.profiles p where p.id in (v_m.player_a, v_m.player_b);
    v_stamp := case
      when not exists (select 1 from public.memories x where x.room_id = v_m.room_id and x.kind = 'game'
                          and (x.snapshot ->> 'game') = v_m.game) then 'first'
      when v_coop and v_ok then 'teamwork'
      when v_coop then 'never_give_up'
      when v_m.winner is null then 'phew'
      else 'gg' end;
    insert into public.memories (room_id, kind, source_id, occurred_at, snapshot, stamp, kept_by)
    values (v_m.room_id, 'game', p_match, coalesce(v_m.finished_at, v_m.updated_at),
            jsonb_build_object('game', v_m.game, 'players', v_names, 'winner', v_m.winner, 'coop', v_coop, 'ok', v_ok),
            v_stamp, v_uid)
    returning id into v_id;
  end if;

  if p_caption is not null and char_length(trim(p_caption)) > 0 then
    perform public.memory_caption(v_id, p_caption, p_mood);
  end if;
  update public.memory_suggestions set dismissed_at = now() where room_id = v_m.room_id and source_id = p_match and dismissed_at is null;
  return v_id;
end;
$$;

create or replace function public.memory_note(p_title text, p_caption text default null, p_mood text default null, p_when date default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_room uuid;
  v_id   uuid;
begin
  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 60 then raise exception 'bad_title' using errcode = '22023'; end if;
  if p_when is not null and p_when > (current_date + 1) then raise exception 'future_date' using errcode = '22023'; end if;
  insert into public.memories (room_id, kind, title, occurred_at, stamp, kept_by)
  values (v_room, 'note', trim(p_title), coalesce(p_when::timestamptz + interval '12 hours', now()), 'hello', v_uid)
  returning id into v_id;
  if p_caption is not null and char_length(trim(p_caption)) > 0 then
    perform public.memory_caption(v_id, p_caption, p_mood);
  end if;
  return v_id;
end;
$$;

-- Your own caption on a memory. An empty one takes it away. You cannot touch your partner's.
create or replace function public.memory_caption(p_memory uuid, p_text text, p_mood text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_room uuid;
  v_t text := trim(coalesce(p_text, ''));
begin
  select room_id into v_room from public.memories where id = p_memory;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_memory' using errcode = '42501'; end if;
  if char_length(v_t) > 280 then raise exception 'caption_too_long' using errcode = '22023'; end if;
  if p_mood is not null and p_mood not in ('heart', 'star', 'sleepy', 'silly', 'teary') then raise exception 'bad_mood' using errcode = '22023'; end if;
  if v_t = '' then
    delete from public.memory_captions where memory_id = p_memory and author = v_uid;
  else
    insert into public.memory_captions (memory_id, author, body, mood) values (p_memory, v_uid, v_t, p_mood)
    on conflict (memory_id, author) do update set body = excluded.body, mood = excluded.mood, updated_at = now();
  end if;
end;
$$;

-- Either of you can pin a memory. No approval needed.
create or replace function public.memory_pin(p_memory uuid, p_pinned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select room_id into v_room from public.memories where id = p_memory and deleted_at is null;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_memory' using errcode = '42501'; end if;
  update public.memories set pinned = coalesce(p_pinned, false) where id = p_memory;
end;
$$;

create or replace function public.memory_delete(p_memory uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select room_id into v_room from public.memories where id = p_memory;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_memory' using errcode = '42501'; end if;
  update public.memories set deleted_at = coalesce(deleted_at, now()), pinned = false where id = p_memory;
end;
$$;

create or replace function public.memory_restore(p_memory uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select room_id into v_room from public.memories where id = p_memory;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_memory' using errcode = '42501'; end if;
  update public.memories set deleted_at = null where id = p_memory;
end;
$$;

-- The 30-day clock. Runs when someone opens the Scrapbook (no scheduler needed). Returns how many went.
create or replace function public.memories_purge()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room uuid;
  v_n    integer;
begin
  select room_id into v_room from public.room_members where user_id = (select auth.uid());
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  delete from public.memories where room_id = v_room and deleted_at is not null and deleted_at < now() - interval '30 days';
  get diagnostics v_n = row_count;
  delete from public.memory_suggestions where room_id = v_room and created_at < now() - interval '14 days';
  return v_n;
end;
$$;

create or replace function public.memory_suggestion_dismiss(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_room uuid;
begin
  select room_id into v_room from public.memory_suggestions where id = p_id;
  if v_room is null or not public.is_room_member(v_room) then raise exception 'no_such_suggestion' using errcode = '42501'; end if;
  update public.memory_suggestions set dismissed_at = now() where id = p_id and dismissed_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- The "Maybe keep" tray: a game finishing may drop a quiet suggestion
-- ---------------------------------------------------------------------------

create or replace function public.memory_suggest_for_match()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
  v_prev   uuid[];
  v_coop   boolean := new.state ? 'ok';
begin
  begin
    if new.status <> 'finished' or old.status = 'finished' then return new; end if;
    if exists (select 1 from public.memories where room_id = new.room_id and source_id = new.id) then return new; end if;

    if not exists (select 1 from public.game_matches g where g.room_id = new.room_id and g.game = new.game
                      and g.status = 'finished' and g.id <> new.id) then
      v_reason := 'first';
    elsif v_coop and coalesce((new.state ->> 'ok')::boolean, false) then
      v_reason := 'teamwork';
    elsif not v_coop and new.winner is null then
      v_reason := 'draw';
    elsif not v_coop and new.winner is not null then
      select array_agg(winner) into v_prev from (
        select winner from public.game_matches g
         where g.room_id = new.room_id and g.status = 'finished' and g.id <> new.id and not (g.state ? 'ok')
         order by g.finished_at desc nulls last limit 2) s;
      if coalesce(array_length(v_prev, 1), 0) = 2 and v_prev[1] = new.winner and v_prev[2] = new.winner then v_reason := 'streak'; end if;
    end if;
    if v_reason is null then return new; end if;

    if v_reason <> 'first' then
      if exists (select 1 from public.memory_suggestions s where s.room_id = new.room_id and s.created_at > now() - interval '10 minutes') then return new; end if;
    end if;
    if (select count(*) from public.memory_suggestions s where s.room_id = new.room_id and s.created_at >= date_trunc('day', now())) >= 4 then return new; end if;

    insert into public.memory_suggestions (room_id, source_id, reason) values (new.room_id, new.id, v_reason)
    on conflict do nothing;
    -- the tray holds ten
    delete from public.memory_suggestions where id in (
      select id from public.memory_suggestions where room_id = new.room_id and dismissed_at is null and expires_at > now()
       order by created_at desc offset 10);
  exception when others then
    null; -- a suggestion must never get in the way of finishing a game
  end;
  return new;
end;
$$;

create trigger game_matches_memory_suggest
  after update of status on public.game_matches
  for each row execute function public.memory_suggest_for_match();

revoke all on function public.memory_suggest_for_match() from public, anon, authenticated;
revoke all on function public.memory_keep(uuid, text, text) from public, anon, authenticated;
revoke all on function public.memory_note(text, text, text, date) from public, anon, authenticated;
revoke all on function public.memory_caption(uuid, text, text) from public, anon, authenticated;
revoke all on function public.memory_pin(uuid, boolean) from public, anon, authenticated;
revoke all on function public.memory_delete(uuid) from public, anon, authenticated;
revoke all on function public.memory_restore(uuid) from public, anon, authenticated;
revoke all on function public.memories_purge() from public, anon, authenticated;
revoke all on function public.memory_suggestion_dismiss(uuid) from public, anon, authenticated;
grant execute on function public.memory_keep(uuid, text, text) to authenticated;
grant execute on function public.memory_note(text, text, text, date) to authenticated;
grant execute on function public.memory_caption(uuid, text, text) to authenticated;
grant execute on function public.memory_pin(uuid, boolean) to authenticated;
grant execute on function public.memory_delete(uuid) to authenticated;
grant execute on function public.memory_restore(uuid) to authenticated;
grant execute on function public.memories_purge() to authenticated;
grant execute on function public.memory_suggestion_dismiss(uuid) to authenticated;
