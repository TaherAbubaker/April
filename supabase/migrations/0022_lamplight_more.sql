-- Lamplight: more cards, more decks, and a second kind of question.
-- Decks are 'write' (answered in words) or 'pick' (answered with one of two options). lamp_seal used to
-- hardcode the Either/Or deck as the only pick deck; now the deck's kind decides.

alter table public.lamp_decks add column if not exists kind text not null default 'write' check (kind in ('write', 'pick'));
update public.lamp_decks set kind = 'pick' where deck = 'either';

update public.lamp_decks set size = 50 where deck in ('small', 'midnight', 'either');
insert into public.lamp_decks (deck, size, kind) values
  ('someday', 30, 'write'),
  ('remember', 30, 'write'),
  ('sparks', 30, 'write'),
  ('know', 30, 'write'),
  ('likely', 30, 'pick')
on conflict (deck) do nothing;

create or replace function public.lamp_seal(p_round uuid, p_body text, p_choice smallint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r      public.lamp_rounds;
  v_me   uuid := (select auth.uid());
  v_body text := btrim(coalesce(p_body, ''));
  v_kind text;
begin
  select * into r from public.lamp_rounds where id = p_round and room_id = public.lamp_room() for update;
  if r.id is null then raise exception 'no_such_round' using errcode = 'P0001'; end if;
  if r.status <> 'open' then raise exception 'round_closed' using errcode = 'P0001'; end if;
  if char_length(v_body) > 400 then raise exception 'too_long' using errcode = 'P0001'; end if;
  select kind into v_kind from public.lamp_decks where deck = r.deck;
  if v_kind = 'pick' then
    if p_choice is null or p_choice not in (0, 1) then raise exception 'pick_one' using errcode = 'P0001'; end if;
  else
    if v_body = '' then raise exception 'write_something' using errcode = 'P0001'; end if;
    p_choice := null;
  end if;
  if exists (select 1 from public.lamp_answers where round_id = p_round and user_id = v_me) then
    raise exception 'already_sealed' using errcode = 'P0001';
  end if;
  insert into public.lamp_answers (round_id, user_id, body, choice) values (p_round, v_me, v_body, p_choice);
  if (select count(*) from public.lamp_answers where round_id = p_round) >= 2 then
    update public.lamp_rounds set status = 'revealed' where id = p_round;
    update public.lamp_nights set rounds_done = rounds_done + 1 where id = r.night_id;
  end if;
end;
$$;
