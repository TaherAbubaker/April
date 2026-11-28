-- Emote bubbles: a character can show a small speech bubble above their head for a few seconds.
-- It lives on the actor row, so the existing Realtime sync and polling deliver it to both people.

alter table public.room_actors
  add column bubble       text,
  add column bubble_until timestamptz;

create or replace function public.world_bubble(p_emote text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.room_actors;
begin
  if p_emote not in ('heart', 'smile', 'laugh', 'cry', 'angry', 'surprise', 'question', 'sleep') then
    raise exception 'unknown_emote' using errcode = '22023';
  end if;
  a := public.world_my_actor();
  update public.room_actors
     set bubble = p_emote,
         bubble_until = now() + interval '4 seconds',
         seq = seq + 1, updated_at = now()
   where id = a.id;
end;
$$;

revoke all on function public.world_bubble(text) from public, anon, authenticated;
grant execute on function public.world_bubble(text) to authenticated;
