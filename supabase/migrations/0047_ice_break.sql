-- April 0047 — Ice Break (game 27).
--
--   ib  Ice Break  two players, turn based. A penguin stands on a little ice platform (6 wide, 3 tall). You take turns
--                  hammering one block. A block takes two hits: the first cracks it, the second breaks it. Whatever
--                  hangs over the gap drops. The player whose hit makes the penguin fall loses.
--
-- The rules run here, never in the browser. Three blocks are secretly "loose": when a loose block breaks, the block above
-- it and the blocks beside it break too. Where they are stays in ib_secrets (no client access) until the game ends.
-- After ten hits the ice is warming, and every block breaks in a single hit, so a game always ends.
--
-- The platform:     row 2 (top)    . . . . . .      grid[0] is the bottom row, '2' fresh, '1' cracked, '.' empty
--                   row 1          . . . . . .      the penguin stands on columns 2 and 3
--                   row 0 (bottom) . . . . . .
-- Falls when columns 2 and 3 together hold two blocks or fewer.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 27 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

-- Which blocks are loose. One char per cell like the grid: 'L' loose, '.' not.
create table public.ib_secrets (
  match_id uuid primary key references public.game_matches (id) on delete cascade,
  loose    text[] not null
);
alter table public.ib_secrets enable row level security;
revoke all on public.ib_secrets from public, anon, authenticated;

create or replace function public.ib_create(p_room uuid, p_a uuid, p_b uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_cells integer[];
  v_loose text[] := array['......', '......', '......'];
  v_k     integer;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  select array_agg(x) into v_cells from (select x from generate_series(0, 17) x order by random() limit 3) q;
  foreach v_k in array v_cells loop
    v_loose[v_k / 6 + 1] := overlay(v_loose[v_k / 6 + 1] placing 'L' from v_k % 6 + 1 for 1);
  end loop;
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, 'ib', p_a, p_b, p_a,
          jsonb_build_object('grid', jsonb_build_array('222222', '222222', '222222'), 'hits', 0, 'warm', false, 'shiver', 0,
                             'fallen', false, 'loose', null, 'last', jsonb_build_object('kind', 'start')))
  returning id into v_id;
  insert into public.ib_secrets (match_id, loose) values (v_id, v_loose);
  return v_id;
end;
$$;

-- Hammer the block at column p_col (0..5), row p_row (0 = bottom .. 2 = top).
create or replace function public.ib_hit(p_match uuid, p_col integer, p_row integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m       public.game_matches := public.game_open(p_match, 'ib');
  v_me    uuid := (select auth.uid());
  v_opp   uuid := case when v_me = m.player_a then m.player_b else m.player_a end;
  v_st    jsonb := m.state;
  v_hp    text[] := array['', '', ''];
  v_lo    text[];
  v_hits  integer := (m.state ->> 'hits')::integer;
  v_warm  boolean := v_hits >= 10;
  v_c     integer;
  v_r     integer;
  v_ch    text;
  v_broke jsonb := '[]'::jsonb;
  v_drops jsonb := '[]'::jsonb;
  v_chain boolean := false;
  v_kind  text;
  v_to    integer;
  v_h2    integer := 0;
  v_tot   integer := 0;
  v_shiv  integer;
  v_fell  boolean;
  v_col_hp text;
  v_col_lo text;
  v_new_hp text;
  v_new_lo text;
  v_g     jsonb;
  v_last  jsonb;
begin
  if m.turn is distinct from v_me then raise exception 'not_your_turn' using errcode = 'P0001'; end if;
  if p_col is null or p_row is null or p_col not between 0 and 5 or p_row not between 0 and 2 then raise exception 'bad_block' using errcode = 'P0001'; end if;
  for v_r in 0 .. 2 loop v_hp[v_r + 1] := m.state -> 'grid' ->> v_r; end loop;
  if substr(v_hp[p_row + 1], p_col + 1, 1) = '.' then raise exception 'bad_block' using errcode = 'P0001'; end if;
  select s.loose into v_lo from public.ib_secrets s where s.match_id = p_match;

  v_hits := v_hits + 1;
  v_ch := substr(v_hp[p_row + 1], p_col + 1, 1);

  if v_ch = '2' and not v_warm then
    -- a first hit only cracks the block
    v_hp[p_row + 1] := overlay(v_hp[p_row + 1] placing '1' from p_col + 1 for 1);
    v_kind := 'crack';
  else
    v_kind := 'break';
    v_hp[p_row + 1] := overlay(v_hp[p_row + 1] placing '.' from p_col + 1 for 1);
    v_broke := jsonb_build_array(jsonb_build_array(p_col, p_row));
    if substr(v_lo[p_row + 1], p_col + 1, 1) = 'L' then
      -- a loose block takes its neighbours with it: above, left and right
      v_chain := true;
      v_lo[p_row + 1] := overlay(v_lo[p_row + 1] placing '.' from p_col + 1 for 1);
      if p_row < 2 and substr(v_hp[p_row + 2], p_col + 1, 1) <> '.' then
        v_hp[p_row + 2] := overlay(v_hp[p_row + 2] placing '.' from p_col + 1 for 1);
        v_broke := v_broke || jsonb_build_array(jsonb_build_array(p_col, p_row + 1));
      end if;
      if p_col > 0 and substr(v_hp[p_row + 1], p_col, 1) <> '.' then
        v_hp[p_row + 1] := overlay(v_hp[p_row + 1] placing '.' from p_col for 1);
        v_broke := v_broke || jsonb_build_array(jsonb_build_array(p_col - 1, p_row));
      end if;
      if p_col < 5 and substr(v_hp[p_row + 1], p_col + 2, 1) <> '.' then
        v_hp[p_row + 1] := overlay(v_hp[p_row + 1] placing '.' from p_col + 2 for 1);
        v_broke := v_broke || jsonb_build_array(jsonb_build_array(p_col + 1, p_row));
      end if;
    end if;
    -- gravity: in every column, what is left drops to the bottom
    for v_c in 0 .. 5 loop
      v_col_hp := ''; v_col_lo := '';
      for v_r in 0 .. 2 loop
        if substr(v_hp[v_r + 1], v_c + 1, 1) <> '.' then
          v_to := length(v_col_hp);
          if v_to <> v_r then v_drops := v_drops || jsonb_build_array(jsonb_build_array(v_c, v_r, v_to)); end if;
          v_col_hp := v_col_hp || substr(v_hp[v_r + 1], v_c + 1, 1);
          v_col_lo := v_col_lo || substr(v_lo[v_r + 1], v_c + 1, 1);
        end if;
      end loop;
      v_col_hp := rpad(v_col_hp, 3, '.');
      v_col_lo := rpad(v_col_lo, 3, '.');
      for v_r in 0 .. 2 loop
        v_hp[v_r + 1] := overlay(v_hp[v_r + 1] placing substr(v_col_hp, v_r + 1, 1) from v_c + 1 for 1);
        v_lo[v_r + 1] := overlay(v_lo[v_r + 1] placing substr(v_col_lo, v_r + 1, 1) from v_c + 1 for 1);
      end loop;
    end loop;
  end if;

  for v_r in 0 .. 2 loop
    v_tot := v_tot + length(replace(v_hp[v_r + 1], '.', ''));
    v_h2 := v_h2 + length(replace(substr(v_hp[v_r + 1], 3, 2), '.', ''));
  end loop;
  v_fell := v_h2 <= 2;
  v_shiv := case when v_fell then 3 when v_h2 >= 5 then 0 when v_h2 = 4 then 1 else 2 end;
  if not v_fell and v_tot <= 8 then v_shiv := least(3, v_shiv + 1); end if;

  v_g := jsonb_build_array(v_hp[1], v_hp[2], v_hp[3]);
  v_last := jsonb_build_object('kind', case when v_fell then 'fall' when v_chain then 'chain' else v_kind end, 'by', v_me,
                               'col', p_col, 'row', p_row, 'broke', v_broke, 'drops', v_drops);
  v_st := v_st || jsonb_build_object('grid', v_g, 'hits', v_hits, 'warm', v_hits >= 10, 'shiver', v_shiv, 'fallen', v_fell, 'last', v_last);

  update public.ib_secrets set loose = v_lo where match_id = p_match;
  if v_fell then
    -- the game is over, so the loose blocks can be shown now
    v_st := v_st || jsonb_build_object('loose', jsonb_build_array(v_lo[1], v_lo[2], v_lo[3]));
    perform public.game_finish(p_match, v_opp, v_st);
  else
    perform public.gm_set_turn(p_match, v_st, v_opp);
  end if;
end;
$$;

-- Patch the accept function (the base one: 0046 wraps it for the mode toggle).
do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''os'', ''lt'')', '''os'', ''lt'', ''ib'')');
  v_def := replace(v_def, 'if v_game = ''lt'' then return public.lt_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''lt'' then return public.lt_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game = ''ib'' then return public.ib_create(r.room_id, r.from_user, v_uid); end if;');
  if position('ib_create' in v_def) = 0 or position('''ib'')' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

revoke all on function public.ib_create(uuid, uuid, uuid), public.ib_hit(uuid, integer, integer), public.game_accept_invite_base(uuid) from public, anon, authenticated;
grant execute on function public.ib_hit(uuid, integer, integer) to authenticated;
