-- 0030: Under the Cushion: the hider may add a short hint the seeker can read while searching.
drop function if exists public.uc_hide(uuid, integer, text);

create or replace function public.uc_hide(p_match uuid, p_spot integer, p_note text, p_hint text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_me uuid := (select auth.uid());
  v_n  text := btrim(coalesce(p_note, ''));
  v_hint text := nullif(btrim(coalesce(p_hint, '')), '');
begin
  if v_me <> (m.state ->> 'hider')::uuid then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if m.state ->> 'phase' <> 'hide' then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if p_spot is null or p_spot < 0 or p_spot > 19 then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  if char_length(v_n) < 1 or char_length(v_n) > 140 then raise exception 'bad_note' using errcode = 'P0001'; end if;
  if v_hint is not null and char_length(v_hint) > 80 then raise exception 'bad_note' using errcode = 'P0001'; end if;
  insert into public.uc_secrets (match_id, spot, note) values (p_match, p_spot, v_n)
  on conflict (match_id) do update set spot = excluded.spot, note = excluded.note;
  perform public.gm_set(p_match, (m.state - 'hint') || jsonb_build_object('phase', 'seek', 'guesses', '[]'::jsonb, 'cols', 5, 'hint', to_jsonb(v_hint), 'last', jsonb_build_object('kind', 'hidden')));
end;
$$;

create or replace function public.uc_next(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m    public.game_matches := public.game_open(p_match, 'uc');
  v_r  integer := (m.state ->> 'round')::integer;
  v_h  uuid := (m.state ->> 'hider')::uuid;
begin
  if m.state ->> 'phase' not in ('found', 'missed') then raise exception 'wrong_phase' using errcode = 'P0001'; end if;
  if v_r >= (m.state ->> 'rounds')::integer then
    perform public.coop_finish(p_match, m.state || jsonb_build_object('last', jsonb_build_object('kind', 'end')), (m.state ->> 'found')::integer >= 2);
    return;
  end if;
  perform public.gm_set(p_match, (m.state - 'spot' - 'note' - 'hint') || jsonb_build_object('round', v_r + 1, 'phase', 'hide', 'guesses', '[]'::jsonb,
    'hider', case when v_h = m.player_a then m.player_b else m.player_a end, 'last', jsonb_build_object('kind', 'round')));
end;
$$;


revoke all on function public.uc_hide(uuid, integer, text, text) from public, anon;
grant execute on function public.uc_hide(uuid, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Chat: GIFs and stickers (links to GIPHY media, validated here)
-- ---------------------------------------------------------------------------
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text', 'achievement', 'gif', 'sticker'));

-- Chatting earns chat XP; the server's own achievement cards do not.
create or replace function public.trg_xp_chat()
returns trigger language plpgsql security definer set search_path = ''
as $$ begin
  if new.kind <> 'achievement' then perform public.grant_home_xp(new.room_id, 'chat', 2, 30); end if;
  return new;
end; $$;

create or replace function public.chat_send_media(p_kind text, p_url text, p_title text, p_client_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_room uuid;
  v_url  text := btrim(coalesce(p_url, ''));
  v_id   uuid;
begin
  if v_uid is null then raise exception 'not_signed_in' using errcode = '28000'; end if;
  if p_client_id is null or p_kind not in ('gif', 'sticker') then raise exception 'bad_message' using errcode = '22023'; end if;
  if char_length(v_url) > 400 or v_url !~ '^https://(media[0-9]*|i)\.giphy\.com/[A-Za-z0-9_./%~-]+$' then
    raise exception 'bad_message' using errcode = '22023';
  end if;
  select room_id into v_room from public.room_members where user_id = v_uid;
  if v_room is null then raise exception 'not_in_room' using errcode = '42501'; end if;
  select id into v_id from public.messages where room_id = v_room and sender_id = v_uid and client_id = p_client_id;
  if v_id is not null then return v_id; end if;
  if (select count(*) from public.messages where sender_id = v_uid and created_at > now() - interval '10 seconds') >= 20 then
    raise exception 'slow_down' using errcode = 'P0001';
  end if;
  insert into public.messages (room_id, sender_id, body, client_id, kind, meta)
  values (v_room, v_uid, v_url, p_client_id, p_kind, jsonb_build_object('title', left(btrim(coalesce(p_title, '')), 80)))
  returning id into v_id;
  update public.room_members set chat_read_at = now() where user_id = v_uid;
  return v_id;
end;
$$;

revoke all on function public.chat_send_media(text, text, text, uuid) from public, anon, authenticated;
grant execute on function public.chat_send_media(text, text, text, uuid) to authenticated;
