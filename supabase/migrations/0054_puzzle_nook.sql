-- April 0054 — Puzzle Nook (games 31 and 32): Tents and Trees, and Sudoku, on one shared engine.
--
--   tt  Tents and Trees  Split clues: Taher sees only the row numbers, Dua only the column numbers, one shared grid.
--                        Or Race: the same puzzle each, both see every number, first to finish wins.
--   sd  Sudoku           Odd and Even: Taher may only place odd digits, Dua only even, one shared grid.
--                        Or Race: the same puzzle each, first correct grid wins. Grids are 9x9 (easy, medium, hard) or 6x6 (mini).
--
-- The puzzles are pre-made (src/features/arcade/puzzles/packs.json, each checked to have exactly one answer) and seeded
-- below. Answers live in pz_puzzles, which clients cannot read; the server checks every finished grid.

alter table public.game_matches drop constraint game_matches_game_check;
alter table public.game_matches add constraint game_matches_game_check
  check (game in ('uno', 'xo', 'rps', 'c4', 'dab', 'sb', 'gp', 'dom', 'bb', 'lf', 'dt', 'ff', 'lm', 'sl', 'ld', 'bg', 'fs', 'sn', 'uc', 'rn', 'du', 'pl', 'ms', 'hl', 'os', 'lt', 'ib', 'mp', 'hu', 'dg', 'tt', 'sd'));

create or replace function public.arcade_game_count()
returns integer
language sql
immutable
set search_path = ''
as $$ select 32 $$;
revoke all on function public.arcade_game_count() from public, anon, authenticated;

create table public.pz_puzzles (
  id   text primary key,
  kind text not null check (kind in ('tt', 'sd')),
  diff text not null,
  n    integer not null,
  data jsonb not null,
  sol  text not null
);
alter table public.pz_puzzles enable row level security;
revoke all on public.pz_puzzles from public, anon, authenticated;

create table public.pz_seen (
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  puzzle_id text not null references public.pz_puzzles (id) on delete cascade,
  primary key (room_id, puzzle_id)
);
alter table public.pz_seen enable row level security;
revoke all on public.pz_seen from public, anon, authenticated;

-- Every puzzle you have solved.
create table public.pz_done (
  id        uuid primary key default gen_random_uuid(),
  room_id   uuid not null references public.shared_rooms (id) on delete cascade,
  kind      text not null,
  diff      text not null,
  mode      text not null,
  secs      integer not null,
  puzzle_id text not null,
  solved_by uuid,
  made_at   timestamptz not null default now()
);
alter table public.pz_done enable row level security;
revoke all on public.pz_done from public, anon, authenticated;
grant select on public.pz_done to authenticated;
create policy pz_done_select on public.pz_done for select to authenticated using (public.is_room_member(room_id));

-- @packs-begin
insert into public.pz_puzzles (id, kind, diff, n, data, sol) values
('tt-ea-01', 'tt', 'easy', 6, '{"trees":"...R.............R.R.RR..R...R....R.","rows":[1,1,2,1,1,2],"cols":[1,1,1,2,0,3]}'::jsonb, '..T........T.T.T.......TT........T.T'),
('tt-ea-02', 'tt', 'easy', 6, '{"trees":"R......R...R...R.............R.RR.R.","rows":[2,1,1,1,0,3],"cols":[1,2,0,2,0,3]}'::jsonb, '.T...T...T...T.........T......T..T.T'),
('tt-ea-03', 'tt', 'easy', 6, '{"trees":"......R...R..R....R....R...R...R..R.","rows":[2,0,3,0,1,2],"cols":[2,1,1,1,1,2]}'::jsonb, 'T...T.......T.T..T.......T.......T.T'),
('tt-ea-04', 'tt', 'easy', 6, '{"trees":"R...R......R...R.....R..R......R..R.","rows":[1,2,1,1,0,3],"cols":[2,0,2,1,0,3]}'::jsonb, '.....TT..T.......T..T.........T.T..T'),
('tt-ea-05', 'tt', 'easy', 6, '{"trees":"....R.RR..RR.R.......R...R..........","rows":[3,0,3,0,2,0],"cols":[2,1,1,2,1,1]}'::jsonb, '.T.T.T......T.T.T.......T..T........'),
('tt-ea-06', 'tt', 'easy', 6, '{"trees":"....R..RR..R..R..........R.RR.......","rows":[2,1,2,0,1,2],"cols":[0,3,0,2,0,3]}'::jsonb, '.T...T...T...T...T...........T.T.T..'),
('tt-ea-07', 'tt', 'easy', 6, '{"trees":"R................R...RR..R......R.R.","rows":[0,2,1,1,2,1],"cols":[2,0,1,1,0,3]}'::jsonb, '......T....T...T.......TT.T........T'),
('tt-ea-08', 'tt', 'easy', 6, '{"trees":"..R...R....R..R.........R..R..R....R","rows":[1,1,1,2,1,2],"cols":[1,2,1,2,0,2]}'::jsonb, '...T...T.........TT.T........T.T.T..'),
('tt-ea-09', 'tt', 'easy', 6, '{"trees":"...R..R....R.R.........RR..R...R....","rows":[2,1,1,1,1,2],"cols":[3,0,1,2,0,2]}'::jsonb, 'T....T...T..T........T.......TT.T...'),
('tt-ea-10', 'tt', 'easy', 6, '{"trees":"..R...R....R.........R.R.R...R......","rows":[2,1,1,0,2,1],"cols":[2,0,1,1,0,3]}'::jsonb, 'T....T..T........T......T..T.......T'),
('tt-ea-11', 'tt', 'easy', 6, '{"trees":"..R......R......RR......RR..R..R....","rows":[2,1,1,1,1,2],"cols":[2,1,1,2,1,1]}'::jsonb, '.T.T.......T...T..T.......T...T...T.'),
('tt-ea-12', 'tt', 'easy', 6, '{"trees":".....R.R....R........R.RR.........R.","rows":[2,0,3,0,0,2],"cols":[1,2,0,2,1,1]}'::jsonb, '.T..T........T.T.T............T..T..'),
('tt-ea-13', 'tt', 'easy', 6, '{"trees":"....R.....R.RR............R.R...R...","rows":[1,1,1,2,1,1],"cols":[1,2,1,0,1,2]}'::jsonb, '.....T.T........T.T.T........T.T....'),
('tt-ea-14', 'tt', 'easy', 6, '{"trees":".R..R....RR.R.............R....R...R","rows":[3,0,2,0,3,0],"cols":[1,2,0,2,1,2]}'::jsonb, 'T..T.T.......T..T........T.T.T......'),
('tt-ea-15', 'tt', 'easy', 6, '{"trees":"..R.....RR.R.....RR..........R....R.","rows":[3,0,1,1,1,2],"cols":[1,1,1,2,0,3]}'::jsonb, '.T.T.T........T........TT........T.T'),
('tt-ea-16', 'tt', 'easy', 6, '{"trees":"......R..RR........R.RR.....R...R...","rows":[1,2,0,3,0,2],"cols":[1,2,1,1,1,2]}'::jsonb, '...T...T...T......T.T..T.......T..T.'),
('tt-ea-17', 'tt', 'easy', 6, '{"trees":"..R......R.......RR.R....R.R......R.","rows":[0,2,1,2,1,2],"cols":[2,0,1,2,1,2]}'::jsonb, '........T.T.T........T.TT........T.T'),
('tt-ea-18', 'tt', 'easy', 6, '{"trees":".R...R.......R.R..RR...........R..R.","rows":[2,0,2,1,2,1],"cols":[2,0,3,0,3,0]}'::jsonb, '..T.T.......T...T...T...T...T...T...'),
('tt-ea-19', 'tt', 'easy', 6, '{"trees":".R...R..R....R...........R..RR..R...","rows":[3,0,0,2,0,3],"cols":[1,2,1,1,2,1]}'::jsonb, 'T.T.T..............T..T........T.T.T'),
('tt-ea-20', 'tt', 'easy', 6, '{"trees":"....RR..R............R......RRR..R..","rows":[1,2,1,1,1,2],"cols":[1,1,1,2,1,2]}'::jsonb, '...T...T...T...T.......TT.......T.T.'),
('tt-ea-21', 'tt', 'easy', 6, '{"trees":".RR.R...............RRR.R......R....","rows":[2,1,1,1,1,2],"cols":[1,2,1,2,1,1]}'::jsonb, '...T.T.T.......T...T........T.T.T...'),
('tt-ea-22', 'tt', 'easy', 6, '{"trees":"..R....RR.R....R..R..............RR.","rows":[1,2,1,1,1,2],"cols":[1,2,1,2,0,2]}'::jsonb, '.T.......T.T.T.......T..T.......T..T'),
('tt-ea-23', 'tt', 'easy', 6, '{"trees":"....R...R..R...........RR....R.RR...","rows":[2,1,0,2,1,2],"cols":[2,1,1,1,1,2]}'::jsonb, '...T.T.T..........T...T...T...T....T'),
('tt-ea-24', 'tt', 'easy', 6, '{"trees":"..R..R....R.R............RRR.R......","rows":[2,0,1,2,0,3],"cols":[1,2,1,1,2,1]}'::jsonb, '.T..T...........T.T.T..........T.T.T'),
('tt-me-01', 'tt', 'medium', 8, '{"trees":".R..R.R...R.............R.R..R........R...R..RR..R.R..........R.","rows":[4,0,2,2,0,2,1,3],"cols":[2,2,2,1,1,2,1,3]}'::jsonb, 'T.T..T.T........T.T.........T.T..........T.....T.....T...T.T...T'),
('tt-me-02', 'tt', 'medium', 8, '{"trees":"........R..R.R.R.R........R.RR.R........R..R.....R...........RR.","rows":[4,0,3,0,3,0,2,2],"cols":[3,0,2,2,2,2,0,3]}'::jsonb, 'T..T.T.T........T.T.T..............T.T.T........T.T.........T..T'),
('tt-me-03', 'tt', 'medium', 8, '{"trees":"..R...R.R......R......RR.R.R.......R...RR...R.......R.R.........","rows":[3,1,2,2,0,3,1,2],"cols":[2,1,0,3,1,3,1,3]}'::jsonb, '...T.T.T.T.........T.T..T......T...........T.T.TT...........T.T.'),
('tt-me-04', 'tt', 'medium', 8, '{"trees":"......R..RR...R......R....R.....R...........R.R.R.....R...RR....","rows":[2,1,2,1,0,3,1,3],"cols":[3,1,2,0,2,1,2,2]}'::jsonb, '..T....TT...........T.T..T..............T....T.T..T.....T...T.T.'),
('tt-me-05', 'tt', 'medium', 8, '{"trees":".R.R.R...R..R.....R...R...............R.....R...RR....R..R...R..","rows":[4,0,2,1,1,2,0,4],"cols":[2,2,2,1,3,0,4,0]}'::jsonb, 'T.T.T.T..........T.T..........T.....T....T....T.........T.T.T.T.'),
('tt-me-06', 'tt', 'medium', 8, '{"trees":"..R.R......R.R...R....RR........R...R.R...R.....R..........R.R..","rows":[3,1,3,0,3,1,1,2],"cols":[1,3,0,3,1,3,1,2]}'::jsonb, '.T.T.T.........TT..T.T...........T...T.T...T.....T..........T.T.'),
('tt-me-07', 'tt', 'medium', 8, '{"trees":".RR...R.R......R...RR..R..............R.R........RRR...........R","rows":[4,0,2,2,2,1,1,2],"cols":[3,1,1,2,1,3,1,2]}'::jsonb, 'T..T.T.T........T....T.....T...TT....T....T.........T....T....T.'),
('tt-me-08', 'tt', 'medium', 8, '{"trees":"...R...R.........R.R....R....R.R.R...R...........R.....R...R..R.","rows":[2,0,2,2,2,2,2,1],"cols":[3,0,2,1,2,2,2,1]}'::jsonb, '....T.T.........T.T.........T.T.T.T..........T.TT..T.........T..'),
('tt-me-09', 'tt', 'medium', 8, '{"trees":".......R..RR....R....R....R.....R....R.R....R..........R.RR.R...","rows":[2,2,1,2,0,3,1,3],"cols":[2,1,1,3,1,2,2,2]}'::jsonb, '..T...T.T...T.........T.T..T...............T.T.T.T.........T.T.T'),
('tt-me-10', 'tt', 'medium', 8, '{"trees":".R.....R.....R.............RR.R..R......R..R...R..R....R...RR...","rows":[1,2,0,3,1,3,1,3],"cols":[3,0,3,0,2,2,1,3]}'::jsonb, 'T...........T..T..........T..T.TT.........T.T.T.T.........T..T.T'),
('tt-me-11', 'tt', 'medium', 8, '{"trees":"......R..R.R.........R....R....R.....R..R...R.....R..R.R......R.","rows":[1,2,1,2,0,3,1,3],"cols":[2,1,1,2,1,2,2,2]}'::jsonb, '...T....T.....T.....T....T....T............T.T.TT.........T..T.T'),
('tt-me-12', 'tt', 'medium', 8, '{"trees":"R......R....R..R..RR..R...........R.........R..R.....R....R..RR.","rows":[3,0,3,1,2,2,0,3],"cols":[0,4,0,2,2,2,1,3]}'::jsonb, '.T..T.T..........T...T.T...T.....T.....T...T.T...........T..T..T'),
('tt-me-13', 'tt', 'medium', 8, '{"trees":".....R..RR.................R...R.R.R.R....R..R.........R.R...R..","rows":[2,1,1,1,3,1,1,3],"cols":[3,0,3,0,4,0,1,2]}'::jsonb, 'T...T.....T............T....T...T.T...T.....T.....T.....T...T..T'),
('tt-me-14', 'tt', 'medium', 8, '{"trees":"......R...R.R...R...RR...............R...R..R....RR....R.....RR.","rows":[3,1,2,0,1,3,1,3],"cols":[2,1,2,2,2,1,1,3]}'::jsonb, '..T.T..TT..........T..T..........T.........T.T.TT.........T.T..T'),
('tt-me-15', 'tt', 'medium', 8, '{"trees":"R..........R.R.R...R...RR.....R.....................RRR..RR.....","rows":[1,3,0,4,0,1,1,3],"cols":[2,1,1,2,2,2,0,3]}'::jsonb, '.......TT.T.T............T.T.T.T............T..........TT..T.T..'),
('tt-me-16', 'tt', 'medium', 8, '{"trees":".....R.R.R......R............R..RR....R..R.R....RR.....R.....R..","rows":[0,4,0,2,1,3,1,3],"cols":[4,0,3,0,2,1,2,2]}'::jsonb, '........T.T..T.T........T.....T...T.....T...T.T...T.....T...T..T'),
('tt-me-17', 'tt', 'medium', 8, '{"trees":".R..R......R..........R.RR...........R..RR....R.....R...R....R..","rows":[1,3,1,2,1,3,1,1],"cols":[4,0,3,0,2,1,2,1]}'::jsonb, 'T.........T.T.T.T.........T..T..T.........T.T..TT.............T.'),
('tt-me-18', 'tt', 'medium', 8, '{"trees":"..R.RR..........R......R...R.......R....R..RRRR.........R.......","rows":[2,1,2,1,3,1,2,1],"cols":[1,3,1,3,1,2,0,2]}'::jsonb, '.T.T.........T...T.T...........TT.T.T..........T...T.T...T......'),
('tt-me-19', 'tt', 'medium', 8, '{"trees":"......R.R.....R..RR.R.............R..R...RR.....R......R..R....R","rows":[2,1,2,2,0,4,0,3],"cols":[4,0,2,2,1,2,2,1]}'::jsonb, 'T....T....T.....T.....T...T.T...........T..T.T.T........T..T..T.'),
('tt-me-20', 'tt', 'medium', 8, '{"trees":"....R..RR............R..R..R...R....R.R.......R..R........R.R...","rows":[3,0,2,1,3,0,4,0],"cols":[2,1,1,3,1,1,3,1]}'::jsonb, 'T..T..T............T..T..T.........T.T.T........T.T.T.T.........'),
('tt-me-21', 'tt', 'medium', 8, '{"trees":"........R.....R..R.R..R........R....R...R....R.R...........RR.R.","rows":[2,1,2,1,3,0,2,2],"cols":[2,1,0,3,0,3,1,3]}'::jsonb, 'T.....T....T.........T.T.T.........T.T.T........T..T.........T.T'),
('tt-me-22', 'tt', 'medium', 8, '{"trees":".R..R...R......R.........R.RR.R..R...........R.........R..R..R..","rows":[4,0,2,2,1,1,1,2],"cols":[2,1,2,1,2,2,0,3]}'::jsonb, 'T.T..T.T.........T.T.........T.TT...........T.....T.........T..T'),
('tt-me-23', 'tt', 'medium', 8, '{"trees":"..RR.............R....R.....R.R.R....R...R....R..R...RR....R....","rows":[1,2,1,3,0,4,0,3],"cols":[2,2,1,2,1,2,2,2]}'::jsonb, '.T.........T..T.T..........T.T.T........T.T..T.T.........T..T.T.'),
('tt-me-24', 'tt', 'medium', 8, '{"trees":".....R...RR.........R....R..R.R...R..R.R.R.............R...R....","rows":[2,1,1,3,1,2,2,1],"cols":[2,1,1,3,1,2,0,3]}'::jsonb, '..T.T...T..........T....T....T.T...T.........T.T.T.T...........T'),
('tt-ha-01', 'tt', 'hard', 10, '{"trees":"...R.....R.R...R.R.............R.RR....R......R....R....R......R.......R......R....RRRR....R......R.","rows":[3,2,1,4,0,2,2,2,2,3],"cols":[5,0,3,1,2,2,2,2,2,2]}'::jsonb, '..T..T.T..T........T....T.....T.T...T.T...........T..T............T.T.T...T.......T....T..T....T...T'),
('tt-ha-02', 'tt', 'hard', 10, '{"trees":"..R.RR...R............R........R..RR.............R.R..RR.......R....RR........R..R.R..........R...R.","rows":[4,0,2,2,1,2,2,3,1,3],"cols":[1,4,0,4,1,2,2,1,2,3]}'::jsonb, '.T.T..T.T............T..T...........T..T.T...........T....T..T...T.......T...T.TT............T.T...T'),
('tt-ha-03', 'tt', 'hard', 10, '{"trees":".....R..R.R............RR..RR.R....................R..R.R..R..R....R................RR..R.R...R.R...","rows":[3,1,3,1,2,3,0,2,3,2],"cols":[4,0,2,1,2,3,1,3,2,2]}'::jsonb, 'T...T....T.......T..T.T..T............T.....T.T...T.T.....T................T.T..T..T.....T.....T.T..'),
('tt-ha-04', 'tt', 'hard', 10, '{"trees":".R.R.R....R...R.RR.............R...R.R...........R...R.R...R..R....R...R.......R.RR.R...............","rows":[4,1,3,1,3,0,4,1,3,1],"cols":[1,3,1,3,2,3,2,2,1,3]}'::jsonb, 'T.T.T.T...........T..T..T.T............T...T.T.T.............T.T.T...T.......T.....T.T...T.T........'),
('tt-ha-05', 'tt', 'hard', 10, '{"trees":".R.R...R.........RRR....R......R..R.R.........R.R.R..R..............R.R.RR...........R.........R.R..","rows":[4,1,3,2,2,2,1,2,2,2],"cols":[3,1,2,2,2,2,3,1,3,2]}'::jsonb, 'T.T...T.T.....T......T.....T.T...T.T....T........T....T.T.....T............T..T.T..T............T.T.'),
('tt-ha-06', 'tt', 'hard', 10, '{"trees":"....R.R.R......R.R..R...R........R......R........R.....R...........RR.R.R....R...R...R..R........R..","rows":[4,0,2,2,2,2,1,2,3,2],"cols":[3,0,2,3,1,3,2,2,2,2]}'::jsonb, '...T.T.T.T.............T.T....T........T...T.T....T......T....T.............T.T.T.T.T...........T.T.'),
('tt-ha-07', 'tt', 'hard', 10, '{"trees":".R.R...R...........R....R....R.R.R...........RR...R..R..............R..R.....R...RR..R.R.R..........","rows":[4,1,2,2,1,3,0,2,2,3],"cols":[3,1,4,0,3,1,2,1,3,2]}'::jsonb, 'T.T...T..T....T......T......T.....T.T...T...........T..T..T.............T.....T.T...T.......T....T.T'),
('tt-ha-08', 'tt', 'hard', 10, '{"trees":"..R..R.R..........R.....R.....R..R..........R.R.R.R...........R.....R...R.R......R..R.RRR...........","rows":[4,0,3,0,3,2,1,2,3,2],"cols":[3,1,2,1,3,2,2,2,1,3]}'::jsonb, '.T..T.T.T...........T..T.T..............T......T.T..T.T..............T.....T.T..T.T......T....T.T...'),
('tt-ha-09', 'tt', 'hard', 10, '{"trees":"..RR..........RR..R...........RR......R.......R.....R.R........R.......R.....R.R...........R.R.RR.R.","rows":[1,3,2,1,2,2,3,1,1,4],"cols":[2,2,2,2,3,1,2,2,0,4]}'::jsonb, '....T.......T...T..TT...T..............T.T.....T.....T.T.....T.....T.T...T............T...T.T.T....T'),
('tt-ha-10', 'tt', 'hard', 10, '{"trees":".....R.R..R...........RR..R......R.....R.R..........R..RRRR...R.....R....................RR..R...R..","rows":[3,1,3,1,2,2,3,1,2,2],"cols":[2,2,1,2,2,1,3,2,3,2]}'::jsonb, 'T.....T.T....T.......T.....T.T....T...........T.T..T.T...........T.T.T..T.......T.......T.....T.T...'),
('tt-ha-11', 'tt', 'hard', 10, '{"trees":"......R....RR.R...R..R.......R..R.R.R...R........R........R...R.R..........R.R...R..R...........RR..","rows":[2,3,1,4,1,3,1,2,2,2],"cols":[3,1,3,1,1,3,1,3,2,3]}'::jsonb, '..T....T..T....T...T..T.......T....T.T.T..T...........T..T.T.T..............T.T.T..T...........T..T.'),
('tt-ha-12', 'tt', 'hard', 10, '{"trees":"..R..R..R..........RR....RR...........RR.R..........R..............R..RR..R...R...R............R.R.R","rows":[2,3,2,1,3,0,3,1,1,4],"cols":[3,0,4,0,2,2,2,2,3,2]}'::jsonb, '.......T.TT.T..T...........T.T.....T....T.T.....T...............T.T.T...T.......T...........T.T.T.T.'),
('tt-ha-13', 'tt', 'hard', 10, '{"trees":"..R..R.RR.............R...R.R.R............RR........R.....R......RR.....R......R.R..R.R...R.......R","rows":[4,0,3,1,3,2,0,3,1,4],"cols":[3,2,2,1,2,2,2,3,0,4]}'::jsonb, '.T..T.T..T...........T.....T.T...T......T....T...T..T....T............T...T.T............TT.T..T.T..'),
('tt-ha-14', 'tt', 'hard', 10, '{"trees":".R............R...R.R.R...R...........R.RR..RRR............R............R..R.R............R...R.RRR.","rows":[1,3,1,3,2,2,3,1,2,3],"cols":[3,1,2,2,3,2,1,3,0,4]}'::jsonb, '....T......T....T..T...T......T....T...T..T....T..T...T.......T....T.T....T.....T......T.....T.T...T'),
('tt-ha-15', 'tt', 'hard', 10, '{"trees":".R.R...R..R....R....R...R..........RR..R.R.....R....R.........R.....R..RR.....R........R.......R....","rows":[4,1,3,1,2,2,2,1,3,1],"cols":[2,3,1,3,2,1,2,2,2,2]}'::jsonb, 'T.T.T...T.......T....T.T.....T.......T..T....T.......T...T...T.......T...T.......T....T.T.....T.....'),
('tt-ha-16', 'tt', 'hard', 10, '{"trees":".RRR..RR.............RR...R...R.............R.R.R.........R......R.......R.R....RR.R..R............R","rows":[3,2,1,4,1,1,2,3,0,4],"cols":[4,1,3,1,3,0,5,0,4,0]}'::jsonb, 'T...T...T...T...T...T...........T.T.T.T.T...............T.......T...T.T.T...T..............T.T..T.T.'),
('sd-mi-01', 'sd', 'mini', 6, '{"givens":"......6....2..215.1.4.265.12..2..541"}'::jsonb, '423615615432362154154326541263236541'),
('sd-mi-02', 'sd', 'mini', 6, '{"givens":"1..2...6..1...6.32..1654....21..3.46"}'::jsonb, '134265562413456132321654645321213546'),
('sd-mi-03', 'sd', 'mini', 6, '{"givens":"...51..5.463.146..5.6.....12.6.6...4"}'::jsonb, '643512152463314625526341431256265134'),
('sd-mi-04', 'sd', 'mini', 6, '{"givens":"1463...5.6...13..66.4....31....6.2.3"}'::jsonb, '146352352641513426624135231564465213'),
('sd-mi-05', 'sd', 'mini', 6, '{"givens":"5..231.3.6.4..3....62...6..3.232.1.."}'::jsonb, '546231231654153426462513615342324165'),
('sd-mi-06', 'sd', 'mini', 6, '{"givens":"...346..6..2.....3.2.41..625...45.21"}'::jsonb, '251346436152514263623415162534345621'),
('sd-mi-07', 'sd', 'mini', 6, '{"givens":".2...5.46..2..245..5..611.5.....451."}'::jsonb, '321645546132612453453261165324234516'),
('sd-mi-08', 'sd', 'mini', 6, '{"givens":"1342.6..2.....1.42....3561...4.25..."}'::jsonb, '134256562413351642246135613524425361'),
('sd-mi-09', 'sd', 'mini', 6, '{"givens":"..3.644...5.2.4..6.15.2...21..541..."}'::jsonb, '153264426351234516615423362145541632'),
('sd-mi-10', 'sd', 'mini', 6, '{"givens":".21..3.4.1.2.32.......34.143.6..5..1"}'::jsonb, '621543543162432615156234214356365421'),
('sd-mi-11', 'sd', 'mini', 6, '{"givens":"1.3....46........2..1.353.45.65.241."}'::jsonb, '153264246351635142421635314526562413'),
('sd-mi-12', 'sd', 'mini', 6, '{"givens":"..613..3...626..4..43.623....56....3"}'::jsonb, '526134431256265341143562314625652413'),
('sd-mi-13', 'sd', 'mini', 6, '{"givens":".4213.13.26..2......3642..4..13....."}'::jsonb, '642135135264426513513642264351351426'),
('sd-mi-14', 'sd', 'mini', 6, '{"givens":".5.2.4...5.1....12216...53.1.6..1.5."}'::jsonb, '153264462531345612216345534126621453'),
('sd-mi-15', 'sd', 'mini', 6, '{"givens":"123..6.65..12...45....32...513.5...."}'::jsonb, '123456465321236145514632642513351264'),
('sd-mi-16', 'sd', 'mini', 6, '{"givens":"4256..6..4..1..5..3.....2.4..556.24."}'::jsonb, '425613631452142536356124214365563241'),
('sd-ea-01', 'sd', 'easy', 9, '{"givens":"..29..48.9.437.1.2...824.9..29..586.8..64...9.561..27.6....7..83.749.6.....56.7.1"}'::jsonb, '732951486984376152561824397129735864873642519456189273645217938317498625298563741'),
('sd-ea-02', 'sd', 'easy', 9, '{"givens":"3728.641.94...16....1.45...4.7..936.8...62754.16..7..92...7...6739....8.1..2..93."}'::jsonb, '372896415945321678681745293427589361893162754516437829258973146739614582164258937'),
('sd-ea-03', 'sd', 'easy', 9, '{"givens":"236...17818..2.....9.1.8.4.5..3.9...8.75..9....3247.51....5...63..612.84612..45.9"}'::jsonb, '236495178184726395795138642521389467847561923963247851478953216359612784612874539'),
('sd-ea-04', 'sd', 'easy', 9, '{"givens":"..7.6.8212317.8..55.6..97.4.9..7.483.6......94...9.2..6..83.1.28...5136...5..7.48"}'::jsonb, '947365821231748695586219734192576483763482519458193276679834152824951367315627948'),
('sd-ea-05', 'sd', 'easy', 9, '{"givens":".8.745....7.8.65434.623917.8...5...73974........9.7.16.3..287.47......3..4.5..961"}'::jsonb, '183745629972816543456239178861352497397461285524987316639128754715694832248573961'),
('sd-ea-06', 'sd', 'easy', 9, '{"givens":".162...398475.........81.577...946....4156..2.....234..2.76..9.4.3.1526..9.4.8.13"}'::jsonb, '516247839847539126239681457752394681384156972961872345128763594473915268695428713'),
('sd-ea-07', 'sd', 'easy', 9, '{"givens":"57..62...49.58..7.6.2..1..834..76.212..93.784..9.2.6..923...4...5..4....864.1.39."}'::jsonb, '578462139491583276632791548345876921216935784789124653923658417157349862864217395'),
('sd-ea-08', 'sd', 'easy', 9, '{"givens":".6897..4..9.4.61.3.4....9...1.73.429.7.2..5...528.9.3.5241....7.8954.31.7.1.....4"}'::jsonb, '368971245297456183145328976816735429973214568452869731524183697689547312731692854'),
('sd-ea-09', 'sd', 'easy', 9, '{"givens":".7.192..4.43687.2.....43.6.3...6.945.983.4712154...63...54...7..3.........1.26.93"}'::jsonb, '876192354543687129219543867327861945698354712154279638965438271732915486481726593'),
('sd-ea-10', 'sd', 'easy', 9, '{"givens":"21.95..733572.4.6...9.....5643589217728.....4....7.......625.8..3.7..6.95..89...2"}'::jsonb, '216958473357214968489367125643589217728136594195472836974625381832741659561893742'),
('sd-ea-11', 'sd', 'easy', 9, '{"givens":"79483.125....916..6.1..497....3.5..15.39..28.9.7.2...6..9.8..674.....31.1.264...9"}'::jsonb, '794836125825791643631254978248365791563917284917428536359182467486579312172643859'),
('sd-ea-12', 'sd', 'easy', 9, '{"givens":"5.3.......493.51..72..946....2.6....475..89.6...457328.1....2.52.751...495..8.731"}'::jsonb, '583126479649375182721894653832961547475238916196457328318749265267513894954682731'),
('sd-ea-13', 'sd', 'easy', 9, '{"givens":"6..9..18..9..8246...1.3679.91..5..2.23.7.....84..6...91.9...64..2.647..1564.1.2.7"}'::jsonb, '652974183793182465481536792917453826236798514845261379179325648328647951564819237'),
('sd-ea-14', 'sd', 'easy', 9, '{"givens":".6.48.5..7249.5.188..71..2645.....8..7815..34...84.165.....174.2.96..8....73..6.."}'::jsonb, '163482579724965318895713426451236987678159234932847165386591742219674853547328691'),
('sd-ea-15', 'sd', 'easy', 9, '{"givens":".5..63.4..4.5813..3.6.9...8..7.3.9.26.8..54...248.....1956.87.34.317.5.6...35...4"}'::jsonb, '851763249249581367376294158517436982638925471924817635195648723483172596762359814'),
('sd-ea-16', 'sd', 'easy', 9, '{"givens":"415.82..3768.93....931..87..4.93...7.3....45.6874.5.1......7.9.3.4...72...92485.."}'::jsonb, '415782963768593241293164875542931687931876452687425319826357194354619728179248536'),
('sd-ea-17', 'sd', 'easy', 9, '{"givens":"41..23..928.9...177..86.....6...7.28...23..4.5....9.769.56724..148..57.....148.93"}'::jsonb, '416723859283954617759861234364517928897236145521489376935672481148395762672148593'),
('sd-ea-18', 'sd', 'easy', 9, '{"givens":"..58613.73..7...95741.9..865....976...6.....919..75.2...945761..5.9.687.6...8...."}'::jsonb, '925861347368724195741593286584239761276148539193675428839457612452916873617382954'),
('sd-me-01', 'sd', 'medium', 9, '{"givens":"......89...7.143..........1..97.6..87...98136..51.3.2....45.....3496.2.5....8.4.7"}'::jsonb, '123675894967814352458239671319726548742598136685143729276451983834967215591382467'),
('sd-me-02', 'sd', 'medium', 9, '{"givens":"6.32....8...4536.2...6..1.31..79..8......2.14...13..2.4.6......9...48...7.2..69.5"}'::jsonb, '693271458817453692245689173124795386379862514568134729456927831931548267782316945'),
('sd-me-03', 'sd', 'medium', 9, '{"givens":"2...3.8455....27.3..7..5.9.1..9.7...8..4.....6.3...2.9.5..8.93138......791.....6."}'::jsonb, '261739845598642713437815692125967384879423156643158279754286931386591427912374568'),
('sd-me-04', 'sd', 'medium', 9, '{"givens":"..13....9.4..6...8..7...4.2.1..9.64.3.8.56.71..2..3.85....37...8...4..57....28..6"}'::jsonb, '281374569549261738637985412715892643398456271462713985956137824823649157174528396'),
('sd-me-05', 'sd', 'medium', 9, '{"givens":"21...4...69..75.3.74.3..2.9.......985.1...4.2.3....7...52.8.....6..5...3.8.64.52."}'::jsonb, '213894657698275134745361289426517398571938462839426715152783946964152873387649521'),
('sd-me-06', 'sd', 'medium', 9, '{"givens":"27..3.1....6..97.4.3......98...6.52.....1......3852..13...4.917..5.9.6...4.72..5."}'::jsonb, '279634185156289734438175269814967523527413896693852471362548917785391642941726358'),
('sd-me-07', 'sd', 'medium', 9, '{"givens":"...9.45....6..3..7...8..6...3.....79.62.9.1...1758....69...8723.5.73....1.3.2..6."}'::jsonb, '781964532546213987329875614835641279462397158917582346694158723258736491173429865'),
('sd-me-08', 'sd', 'medium', 9, '{"givens":"6.....1.7..2.....6793....525.1..6.2..6.148..3.87.2......4.527..1..9....5.7...1..9"}'::jsonb, '658293147412785396793614852541376928269148573387529614934852761126937485875461239'),
('sd-me-09', 'sd', 'medium', 9, '{"givens":"14.....877.6..8..2....176..8...93.76.91....4.37....19.963...8..4.8.......1..6...9"}'::jsonb, '145326987736958412289417635854193276691782543372645198963271854428539761517864329'),
('sd-me-10', 'sd', 'medium', 9, '{"givens":"86..5..139......4......4..2.3.86..7....47536.7...9.2...217..8..35.12.7...9..3...."}'::jsonb, '864257913912683547573914682135862479289475361746391258621749835358126794497538126'),
('sd-me-11', 'sd', 'medium', 9, '{"givens":"...284..5............95.7..74.6...2.2.14..6.9.5.82.4....85..39..9.342..731....5.."}'::jsonb, '167284935935176248824953716749615823281437659653829471478561392596342187312798564'),
('sd-me-12', 'sd', 'medium', 9, '{"givens":".73.219...5.974..6....35....38.5....9..4.653.....8..74..6...1..3152....97....3..."}'::jsonb, '673821945852974316194635827438752691927416538561389274246597183315248769789163452'),
('sd-me-13', 'sd', 'medium', 9, '{"givens":".49.2...71....4......9.83..5.1.8...9.9.45...8..8...57.83.6...5....1327......45.63"}'::jsonb, '649523817183764295275918346561287439397451628428396571834679152956132784712845963'),
('sd-me-14', 'sd', 'medium', 9, '{"givens":"...5..2.9..7......5..6...4.27.8..3158..2176.46...5.7.8..2.......687.....9.542..3."}'::jsonb, '186543279347192586529678143274869315853217694691354728732985461468731952915426837'),
('sd-me-15', 'sd', 'medium', 9, '{"givens":"4.7..61.9.....4.2......5...2..4.7.36..5...2.1...3.1.5..16.7..92...1..5...9.5.2817"}'::jsonb, '457236189968714325123985674281457936735698241649321758516873492872149563394562817'),
('sd-me-16', 'sd', 'medium', 9, '{"givens":"2.46......71...24.839..2.....2.53...4..19.5.7.6....831...5.....39.27...4.27...3.."}'::jsonb, '254619783671385249839742165712853496483196527965427831146538972398271654527964318'),
('sd-me-17', 'sd', 'medium', 9, '{"givens":"....17..9........7.9..342...293.6.753461...9.751.9.6.313.....6.9.87.............1"}'::jsonb, '682517439413962587597834216829346175346175892751298643135429768968751324274683951'),
('sd-me-18', 'sd', 'medium', 9, '{"givens":"1.7..83.928.3.1......47.....14...8..95....6476.....912.759....6...5...9.32....4.."}'::jsonb, '147258369286391574593476281714629835952813647638745912875934126461582793329167458'),
('sd-ha-01', 'sd', 'hard', 9, '{"givens":"....4.35..5....1.66....9..7.2...5.......3.5....6.2....8.541.6...1..7.8.....3.84.."}'::jsonb, '192647358754283196683159247321965784948731562576824931835412679419576823267398415'),
('sd-ha-02', 'sd', 'hard', 9, '{"givens":"..6..3.1..8....2.3...24......8.....61..4.....96.5...4...4.6.752.....5.9.....7.86."}'::jsonb, '726983415489651273351247689548712936173496528962538147834169752617825394295374861'),
('sd-ha-03', 'sd', 'hard', 9, '{"givens":".3...5..69...6.1......1.5...5.2.9..36.....7......3.4..5.1....4..8.14.9..4...28..."}'::jsonb, '137485296945762138268913574854279613613854729792631485521396847386147952479528361'),
('sd-ha-04', 'sd', 'hard', 9, '{"givens":"2......3.4...1.7.....3.8..1...92.4..7.....2......6..5..3..9264..7...63...92.5...."}'::jsonb, '215679834483215769967348521856927413749531286321864957138792645574186392692453178'),
('sd-ha-05', 'sd', 'hard', 9, '{"givens":"...15......1.478.3..6....1.9735...........5..5...3...416..7.......3.647.....9...5"}'::jsonb, '738152946291647853456983712973564281614829537582731694169475328825316479347298165'),
('sd-ha-06', 'sd', 'hard', 9, '{"givens":"...4...7.....2.1.4..5.6.2..7.9........45..7...3.2.9....8.743.2..4.8...1.6......8."}'::jsonb, '912485673368927154475361298759614832124538769836279541581743926247896315693152487'),
('sd-ha-07', 'sd', 'hard', 9, '{"givens":".1....4....96....85.64.3....35....9.....89.2....5.......27....6..7.6..3..4.2.5..7"}'::jsonb, '213857469479621358586493271835172694764389125921546783392718546157964832648235917'),
('sd-ha-08', 'sd', 'hard', 9, '{"givens":"..43....5....1.4.3..849.6.79....6..2.4........7..3...68.5.6.7......5....729.4...."}'::jsonb, '614387925297615483358492617983576142546128379172934856835261794461759238729843561'),
('sd-ha-09', 'sd', 'hard', 9, '{"givens":"..2.7.4.1...9....28...1..3....6.8..52...9..8....1..67......49.8...2.1...3.5....2."}'::jsonb, '532876491714935862896412537973648215261597384458123679127364958689251743345789126'),
('sd-ha-10', 'sd', 'hard', 9, '{"givens":"41.76...2.23....8......1.5.7......9...16..3..23.14...5.5..9...3....16.....8......"}'::jsonb, '415768932623954781897231456786523194541689327239147865154892673972316548368475219'),
('sd-ha-11', 'sd', 'hard', 9, '{"givens":"..37...4..4......6..56..3..4....2........51..9..178.........71....8.1..21.9.2.6.5"}'::jsonb, '623759841741283956895614327418362579372945168956178234284596713567831492139427685'),
('sd-ha-12', 'sd', 'hard', 9, '{"givens":".5..4.6.12..9.......85......371....65......8.1.4.65.....5693......4..2.9......7.."}'::jsonb, '953748621271936845648512937837124596562379184194865372725693418316487259489251763'),
('sd-ha-13', 'sd', 'hard', 9, '{"givens":"...57.....91.2....72..86..........18.......3.369........49...6.1..35...7..5..2.41"}'::jsonb, '648579123591423786723186459452637918817295634369841572274918365186354297935762841'),
('sd-ha-14', 'sd', 'hard', 9, '{"givens":".5.9....1.3..5..629....6.3....7....4..4...2...8..9.7....71.........471....93..84."}'::jsonb, '256938471738451962941276538195723684674815293382694715427189356863547129519362847'),
('sd-ha-15', 'sd', 'hard', 9, '{"givens":".....5.......49.6..13.8..2...1.968.77..41.9..68....1........589..6..1....2......."}'::jsonb, '468325791275149368913687425341296857752418936689573142134762589596831274827954613'),
('sd-ha-16', 'sd', 'hard', 9, '{"givens":"2...8...6.....9...3.6..2..7...8.7...7.....91...2.1.......9..2..6.4.58..9..3621..."}'::jsonb, '219783546847569321356142897431897652768235914592416738185974263624358179973621485'),
('sd-ha-17', 'sd', 'hard', 9, '{"givens":".....2.1.416......5....78.9...78.....71..9..8.......42..4.3.....87.6.1..36...1..."}'::jsonb, '798652413416893527532147869243785691671429358859316742124538976987264135365971284'),
('sd-ha-18', 'sd', 'hard', 9, '{"givens":"93..6..2.8.51.93.....35.9..4..5.......8.....4.7...2....6....1.......15.2...4.3..9"}'::jsonb, '931768425845129376627354918496517283218936754573842691369285147784691532152473869')
on conflict (id) do nothing;
-- @packs-end

-- Pick a puzzle (one this room has not met yet when there is one) and build the starting state.
create or replace function public.pz_fill(p_game text, p_mode text, p_diff text, p_room uuid, p_a uuid, p_b uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mode text := case when p_mode = 'race' then 'race' else 'split' end;
  v_diff text := case when p_game = 'sd' and p_diff in ('mini', 'easy', 'medium', 'hard') then p_diff
                      when p_game = 'tt' and p_diff in ('easy', 'medium', 'hard') then p_diff
                      else 'easy' end;
  pz     public.pz_puzzles;
  s      jsonb;
  g0     text;
begin
  select * into pz from public.pz_puzzles p
   where p.kind = p_game and p.diff = v_diff
   order by exists (select 1 from public.pz_seen z where z.room_id = p_room and z.puzzle_id = p.id), random()
   limit 1;
  if pz.id is null then raise exception 'no_puzzles' using errcode = 'P0001'; end if;
  insert into public.pz_seen (room_id, puzzle_id) values (p_room, pz.id) on conflict do nothing;
  g0 := case when p_game = 'sd' then pz.data ->> 'givens' else pz.data ->> 'trees' end;
  s := jsonb_build_object('phase', 'play', 'kind', p_game, 'mode', v_mode, 'diff', v_diff, 'n', pz.n, 'puzzle', pz.id,
                          'start', g0, 'moves', 0, 'hints', case when v_mode = 'race' then 0 else 3 end,
                          'started_at', (extract(epoch from clock_timestamp()) * 1000)::bigint,
                          'grids', case when v_mode = 'race' then jsonb_build_object(p_a::text, g0, p_b::text, g0) else jsonb_build_object('shared', g0) end,
                          'full', false);
  if p_game = 'tt' and v_mode = 'race' then
    s := s || jsonb_build_object('rows', pz.data -> 'rows', 'cols', pz.data -> 'cols');
  end if;
  if p_game = 'sd' and v_mode = 'split' then
    s := s || jsonb_build_object('parity', jsonb_build_object(p_a::text, 'odd', p_b::text, 'even'));
  end if;
  return s;
end;
$$;

create or replace function public.pz_create(p_room uuid, p_a uuid, p_b uuid, p_game text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  update public.game_matches set status = 'abandoned', updated_at = now() where room_id = p_room and status = 'active';
  insert into public.game_matches (room_id, game, player_a, player_b, turn, state)
  values (p_room, p_game, p_a, p_b, null, public.pz_fill(p_game, 'split', 'easy', p_room, p_a, p_b))
  returning id into v_id;
  return v_id;
end;
$$;

-- The lounge card's choices (mode and difficulty), applied right after the invite is accepted.
create or replace function public.pz_setup(p_match uuid, p_mode text, p_diff text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare m public.game_matches;
begin
  select * into m from public.game_matches where id = p_match and game in ('tt', 'sd') and status = 'active' for update;
  if not found or (m.state ->> 'moves')::int <> 0 then return; end if;
  update public.game_matches
     set state = public.pz_fill(m.game, p_mode, p_diff, m.room_id, m.player_a, m.player_b), seq = seq + 1, updated_at = now()
   where id = p_match;
end;
$$;

create or replace function public.pz_open(p_match uuid)
returns public.game_matches
language plpgsql
security definer
set search_path = ''
as $$
declare g text;
begin
  select game into g from public.game_matches where id = p_match;
  if g not in ('tt', 'sd') then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  return public.game_open(p_match, g);
end;
$$;

-- Did this grid solve the puzzle? Tents: the tents match the answer (grass marks do not count). Sudoku: every cell matches.
create or replace function public.pz_solved(p_game text, p_grid text, p_sol text)
returns boolean
language sql
immutable
set search_path = ''
as $$ select case when p_game = 'tt' then translate(p_grid, 'Rg', '..') = p_sol else p_grid = p_sol end $$;

create or replace function public.pz_finish(p_match uuid, m public.game_matches, s jsonb, p_me uuid, p_puzzle text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_secs integer := greatest(1, ((extract(epoch from clock_timestamp()) * 1000)::bigint - (s ->> 'started_at')::bigint) / 1000);
begin
  s := s || jsonb_build_object('phase', 'done', 'secs', v_secs, 'solved_by', p_me);
  insert into public.pz_done (room_id, kind, diff, mode, secs, puzzle_id, solved_by)
  values (m.room_id, m.game, s ->> 'diff', s ->> 'mode', v_secs, p_puzzle, p_me);
  if s ->> 'mode' = 'race' then
    perform public.game_finish(p_match, p_me, s);
  else
    perform public.coop_finish(p_match, s, true);
  end if;
end;
$$;

-- Put a mark in a cell. Tents: 'T' tent, 'g' grass, '.' clear. Sudoku: a digit, or '.' to clear.
create or replace function public.pz_set(p_match uuid, p_cell integer, p_val text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m  public.game_matches := public.pz_open(p_match);
  v_me uuid := (select auth.uid());
  s  jsonb := m.state;
  n  integer := (s ->> 'n')::int;
  k  text := case when s ->> 'mode' = 'race' then v_me::text else 'shared' end;
  g  text := s -> 'grids' ->> k;
  cur text;
  pz public.pz_puzzles;
  ng text;
  par text;
begin
  if s ->> 'phase' <> 'play' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if p_cell is null or p_cell < 0 or p_cell >= n * n then raise exception 'bad_cell' using errcode = 'P0001'; end if;
  cur := substr(g, p_cell + 1, 1);
  select * into pz from public.pz_puzzles where id = s ->> 'puzzle';
  if m.game = 'tt' then
    if p_val not in ('T', 'g', '.') then raise exception 'bad_value' using errcode = 'P0001'; end if;
    if substr(s ->> 'start', p_cell + 1, 1) = 'R' then raise exception 'locked_cell' using errcode = 'P0001'; end if;
  else
    if p_val <> '.' and (p_val !~ '^[1-9]$' or p_val::int > n) then raise exception 'bad_value' using errcode = 'P0001'; end if;
    if substr(s ->> 'start', p_cell + 1, 1) <> '.' then raise exception 'locked_cell' using errcode = 'P0001'; end if;
    par := (s -> 'parity') ->> v_me::text;
    if par is not null then
      if p_val <> '.' and ((p_val::int % 2 = 1) <> (par = 'odd')) then raise exception 'wrong_parity' using errcode = 'P0001'; end if;
      if cur <> '.' and ((cur::int % 2 = 1) <> (par = 'odd')) then raise exception 'wrong_parity' using errcode = 'P0001'; end if;
    end if;
  end if;
  ng := overlay(g placing p_val from p_cell + 1 for 1);
  s := jsonb_set(s, '{grids}', (s -> 'grids') || jsonb_build_object(k, ng));
  s := jsonb_set(s, '{moves}', to_jsonb((s ->> 'moves')::int + 1));
  if public.pz_solved(m.game, ng, pz.sol) then
    perform public.pz_finish(p_match, m, s, v_me, pz.id);
  else
    s := jsonb_set(s, '{full}', to_jsonb(m.game = 'sd' and position('.' in ng) = 0));
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

-- A shared hint (three per puzzle in split mode): fix or fill one cell with the right answer.
create or replace function public.pz_hint(p_match uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  m  public.game_matches := public.pz_open(p_match);
  v_me uuid := (select auth.uid());
  s  jsonb := m.state;
  g  text := s -> 'grids' ->> 'shared';
  n  integer := (s ->> 'n')::int;
  pz public.pz_puzzles;
  v_cell integer;
  ng text;
begin
  if s ->> 'phase' <> 'play' or s ->> 'mode' = 'race' then raise exception 'bad_phase' using errcode = 'P0001'; end if;
  if (s ->> 'hints')::int <= 0 then raise exception 'no_hints' using errcode = 'P0001'; end if;
  select * into pz from public.pz_puzzles where id = s ->> 'puzzle';
  if m.game = 'sd' then
    select i - 1 into v_cell from generate_series(1, n * n) i
     where substr(g, i, 1) <> substr(pz.sol, i, 1) order by (substr(g, i, 1) <> '.') desc, random() limit 1;
    if v_cell is null then raise exception 'nothing_to_hint' using errcode = 'P0001'; end if;
    ng := overlay(g placing substr(pz.sol, v_cell + 1, 1) from v_cell + 1 for 1);
  else
    -- first take back a wrong tent, otherwise place a right one
    select i - 1 into v_cell from generate_series(1, n * n) i
     where substr(g, i, 1) = 'T' and substr(pz.sol, i, 1) <> 'T' order by random() limit 1;
    if v_cell is not null then
      ng := overlay(g placing '.' from v_cell + 1 for 1);
    else
      select i - 1 into v_cell from generate_series(1, n * n) i
       where substr(pz.sol, i, 1) = 'T' and substr(g, i, 1) <> 'T' order by random() limit 1;
      if v_cell is null then raise exception 'nothing_to_hint' using errcode = 'P0001'; end if;
      ng := overlay(g placing 'T' from v_cell + 1 for 1);
    end if;
  end if;
  s := jsonb_set(s, '{grids}', (s -> 'grids') || jsonb_build_object('shared', ng));
  s := jsonb_set(s, '{hints}', to_jsonb((s ->> 'hints')::int - 1));
  s := jsonb_set(s, '{moves}', to_jsonb((s ->> 'moves')::int + 1));
  if public.pz_solved(m.game, ng, pz.sol) then
    perform public.pz_finish(p_match, m, s, v_me, pz.id);
  else
    s := jsonb_set(s, '{full}', to_jsonb(m.game = 'sd' and position('.' in ng) = 0));
    perform public.gm_set(p_match, s);
  end if;
end;
$$;

-- Your clues. In Tents split mode the first player gets the row numbers and the second the column numbers; both get both
-- in a race, and once the puzzle is done.
create or replace function public.pz_mine(p_match uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  m public.game_matches;
  v_me uuid := (select auth.uid());
  d jsonb;
begin
  select * into m from public.game_matches where id = p_match and game = 'tt';
  if not found or v_me not in (m.player_a, m.player_b) then raise exception 'no_such_match' using errcode = 'P0001'; end if;
  select data into d from public.pz_puzzles where id = m.state ->> 'puzzle';
  if m.state ->> 'mode' = 'race' or m.state ->> 'phase' = 'done' then
    return jsonb_build_object('rows', d -> 'rows', 'cols', d -> 'cols');
  end if;
  if v_me = m.player_a then return jsonb_build_object('rows', d -> 'rows'); end if;
  return jsonb_build_object('cols', d -> 'cols');
end;
$$;

do $do$
declare
  v_def text := pg_get_functiondef('public.game_accept_invite_base(uuid)'::regprocedure);
begin
  v_def := replace(v_def, '''hu'', ''dg'')', '''hu'', ''dg'', ''tt'', ''sd'')');
  v_def := replace(v_def, 'if v_game = ''dg'' then return public.dg_create(r.room_id, r.from_user, v_uid); end if;',
    'if v_game = ''dg'' then return public.dg_create(r.room_id, r.from_user, v_uid); end if;' || chr(10) ||
    '  if v_game in (''tt'', ''sd'') then return public.pz_create(r.room_id, r.from_user, v_uid, v_game); end if;');
  if position('pz_create' in v_def) = 0 or position('''sd'')' in v_def) = 0 then raise exception 'game_accept_invite_base patch did not apply'; end if;
  execute v_def;
end
$do$;

create or replace function public.game_accept_invite(p_request uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_game  text;
  v_mode  text;
  v_story text;
  v_diff  text;
  v_id    uuid;
begin
  select payload ->> 'game', payload ->> 'mode', payload ->> 'story', payload ->> 'diff' into v_game, v_mode, v_story, v_diff
    from public.requests where id = p_request;
  v_id := public.game_accept_invite_base(p_request);
  if v_game = 'pl' and v_mode = 'april' then
    perform public.pl_set_mode(v_id, 'april');
  elsif v_game = 'os' and v_mode = 'rival' then
    perform public.os_set_mode(v_id, 'rival');
  elsif v_game = 'dg' and v_story is not null then
    perform public.dg_set_story(v_id, v_story);
  elsif v_game in ('tt', 'sd') then
    perform public.pz_setup(v_id, v_mode, v_diff);
  end if;
  return v_id;
end;
$$;

revoke all on function public.pz_fill(text, text, text, uuid, uuid, uuid), public.pz_create(uuid, uuid, uuid, text), public.pz_setup(uuid, text, text),
  public.pz_open(uuid), public.pz_solved(text, text, text), public.pz_finish(uuid, public.game_matches, jsonb, uuid, text),
  public.game_accept_invite_base(uuid) from public, anon, authenticated;
revoke all on function public.pz_set(uuid, integer, text), public.pz_hint(uuid), public.pz_mine(uuid), public.game_accept_invite(uuid)
  from public, anon, authenticated;
grant execute on function public.pz_set(uuid, integer, text), public.pz_hint(uuid), public.pz_mine(uuid), public.game_accept_invite(uuid) to authenticated;
