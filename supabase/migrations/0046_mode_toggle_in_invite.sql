-- 0046: choose the game mode before the game starts, like Minefield.
-- Pool (Normal / April's) and The Other Side of the Story (Co-op / Rival) now
-- carry the chosen mode in the invite. When the invite is accepted the match
-- starts already in that mode. The in-game pickers are gone from the client.
--
-- The existing accept function keeps all its routing. It is renamed to
-- game_accept_invite_base (nobody can call it directly), and a thin wrapper
-- applies the mode afterwards. Later migrations that add a game patch the base.

alter function public.game_accept_invite(uuid) rename to game_accept_invite_base;
revoke all on function public.game_accept_invite_base(uuid) from public, anon, authenticated;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game text;
  v_mode text;
  v_id   uuid;
begin
  select payload ->> 'game', payload ->> 'mode' into v_game, v_mode
    from public.requests where id = p_request;
  v_id := public.game_accept_invite_base(p_request);
  if v_game = 'pl' and v_mode = 'april' then
    perform public.pl_set_mode(v_id, 'april');
  elsif v_game = 'os' and v_mode = 'rival' then
    perform public.os_set_mode(v_id, 'rival');
  end if;
  return v_id;
end;
$$;

revoke all on function public.game_accept_invite(uuid) from public, anon, authenticated;
grant execute on function public.game_accept_invite(uuid) to authenticated;
