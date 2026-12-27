-- April 0059 — The Birthday Room's lock (phase 1 of the Birthday Room).
-- The password is checked here, in the database. Only a salted bcrypt hash is stored; the password itself is not in the code.
--   birthday_unlock(password)   up to 5 wrong tries, then a 10 minute lockout; a right one returns a one-time pass (token)
--   birthday_ping(token)        seconds the pass has left, or null
--   birthday_lock(token)        ends the pass
-- The pass lives only in the page's memory, lasts at most 30 minutes, and unlocking again ends any earlier pass, so leaving,
-- refreshing or reopening the room always means typing the password again. Later Birthday Room functions call
-- birthday_session_ok(token) before doing anything.

create table public.birthday_secret (
  id   integer primary key check (id = 1),
  hash text not null
);
alter table public.birthday_secret enable row level security;
revoke all on public.birthday_secret from public, anon, authenticated;
insert into public.birthday_secret (id, hash) values (1, '$2a$10$AE4BS7RzNeEs98F2NcDMseYJ7Sw0/5IZEvi82JJG4VkCNr0r10AjS');

create table public.birthday_attempts (
  user_id      uuid primary key,
  fails        integer not null default 0,
  locked_until timestamptz
);
alter table public.birthday_attempts enable row level security;
revoke all on public.birthday_attempts from public, anon, authenticated;

create table public.birthday_sessions (
  token      uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  expires_at timestamptz not null,
  ended_at   timestamptz
);
alter table public.birthday_sessions enable row level security;
revoke all on public.birthday_sessions from public, anon, authenticated;
create index birthday_sessions_user on public.birthday_sessions (user_id);

-- True while the caller holds a live pass. Other Birthday Room functions use this.
create or replace function public.birthday_session_ok(p_token uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.birthday_sessions s
     where s.token = p_token and s.user_id = (select auth.uid()) and s.ended_at is null and s.expires_at > now());
$$;

create or replace function public.birthday_unlock(p_password text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  att public.birthday_attempts;
  v_hash text;
  v_token uuid;
  v_wait integer;
begin
  if v_me is null then raise exception 'not_signed_in' using errcode = '42501'; end if;
  if not exists (select 1 from public.room_members where user_id = v_me) then raise exception 'not_in_room' using errcode = '42501'; end if;
  p_password := coalesce(p_password, '');
  if char_length(p_password) > 64 then p_password := left(p_password, 64); end if;

  insert into public.birthday_attempts (user_id) values (v_me) on conflict (user_id) do nothing;
  select * into att from public.birthday_attempts where user_id = v_me for update;

  if att.locked_until is not null and att.locked_until > now() then
    v_wait := ceil(extract(epoch from (att.locked_until - now())))::int;
    return jsonb_build_object('ok', false, 'locked', true, 'wait', v_wait);
  end if;

  select hash into v_hash from public.birthday_secret where id = 1;
  if v_hash is not null and extensions.crypt(p_password, v_hash) = v_hash then
    update public.birthday_attempts set fails = 0, locked_until = null where user_id = v_me;
    update public.birthday_sessions set ended_at = now() where user_id = v_me and ended_at is null;
    delete from public.birthday_sessions where expires_at < now() - interval '1 day';
    insert into public.birthday_sessions (user_id, expires_at) values (v_me, now() + interval '30 minutes') returning token into v_token;
    return jsonb_build_object('ok', true, 'token', v_token, 'ttl', 1800);
  end if;

  if att.fails + 1 >= 5 then
    update public.birthday_attempts set fails = 0, locked_until = now() + interval '10 minutes' where user_id = v_me;
    return jsonb_build_object('ok', false, 'locked', true, 'wait', 600);
  end if;
  update public.birthday_attempts set fails = att.fails + 1 where user_id = v_me;
  return jsonb_build_object('ok', false, 'locked', false, 'left', 5 - (att.fails + 1));
end;
$$;

create or replace function public.birthday_ping(p_token uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select case when public.birthday_session_ok(p_token)
    then ceil(extract(epoch from ((select expires_at from public.birthday_sessions where token = p_token) - now())))::int end;
$$;

create or replace function public.birthday_lock(p_token uuid)
returns void language sql security definer set search_path = ''
as $$
  update public.birthday_sessions set ended_at = now() where token = p_token and user_id = (select auth.uid()) and ended_at is null;
$$;

revoke all on function public.birthday_session_ok(uuid), public.birthday_unlock(text), public.birthday_ping(uuid), public.birthday_lock(uuid)
  from public, anon, authenticated;
grant execute on function public.birthday_unlock(text), public.birthday_ping(uuid), public.birthday_lock(uuid) to authenticated;
