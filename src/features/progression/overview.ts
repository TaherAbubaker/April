import { levelForXp, xpForLevel } from "./room-level.ts";

export interface PlayerStats {
  id: string;
  name: string;
  gameXp: number;
  played: number;
  wins: number;
  bestStreak: number;
}
export interface GameStats {
  game: string;
  played: number;
  draws: number;
  wins: Record<string, number>;
}
export interface HistoryRow {
  id: string;
  game: string;
  winner: string | null;
  at: string;
}
export interface Overview {
  players: PlayerStats[];
  games: GameStats[];
  history: HistoryRow[];
  lamplight: { nights: number; cards: number };
}

export const EMPTY_OVERVIEW: Overview = { players: [], games: [], history: [], lamplight: { nights: 0, cards: 0 } };

export const GAME_NAMES: Record<string, string> = {
  uno: "UNO",
  xo: "XO",
  rps: "Rock Paper Scissors",
  c4: "4 in a Row",
  dab: "Dots and Boxes",
  sb: "Sea Battle",
  gp: "Guess the Person",
  dom: "Dominoes",
  bb: "Block Blast Battle",
  lf: "Light Fingers",
  dt: "Draw Together",
  ff: "Folded Friends",
  lm: "Lantern and Map",
  sl: "Snakes and Ladders",
  ld: "Ludo",
  bg: "Bingo",
  fs: "Forecast",
  sn: "Four Seasons",
  uc: "Under the Cushion",
  rn: "Runner",
  du: "Duet",
  pl: "Pool",
  ms: "Minefield",
  hl: "Harbor Lights",
  os: "The Other Side of the Story",
  lt: "Little Things",
  ib: "Ice Break",
  mp: "Mirror Pond",
  hu: "Hush",
  dg: "Dungeon Tales",
  tt: "Tents and Trees",
  sd: "Sudoku",
  lr: "The Long Road",
  od: "The Land of Oddments",
  kp: "Know Your Person",
  st: "Starlight",
  bw: "Bakery Wars",
  cb: "Cat Burglar",
  mm: "Moonlit Market",
  em: "Emoji Riddles",
};
export const gameName = (g: string) => GAME_NAMES[g] ?? g;

export interface LevelInfo {
  level: number;
  into: number;
  span: number;
}

/** A player's own level, from the XP they've earned in games. Same curve as the room. */
export function playerLevel(xp: number): LevelInfo {
  const level = levelForXp(xp);
  const base = xpForLevel(level);
  return { level, into: xp - base, span: xpForLevel(level + 1) - base };
}

export interface Rivalry {
  total: number;
  draws: number;
  leaderId: string | null;
  lead: number;
  favourite: { game: string; played: number } | null;
}

export function rivalry(o: Overview): Rivalry {
  const total = o.games.reduce((n, g) => n + g.played, 0);
  const draws = o.games.reduce((n, g) => n + g.draws, 0);
  const [a, b] = o.players;
  let leaderId: string | null = null;
  let lead = 0;
  if (a && b) {
    lead = Math.abs(a.wins - b.wins);
    leaderId = a.wins === b.wins ? null : a.wins > b.wins ? a.id : b.id;
  }
  const fav = [...o.games].sort((x, y) => y.played - x.played)[0];
  return { total, draws, leaderId, lead, favourite: fav ? { game: fav.game, played: fav.played } : null };
}

export interface Achievement {
  key: string;
  title: string;
  hint: string;
  done: boolean;
  /** 0..1 progress toward it, for the bar. */
  progress: number;
}

const ratio = (n: number, of: number) => Math.max(0, Math.min(1, n / of));

/** Every achievement is earned together or by one of you, from real matches only. */
export function achievements(o: Overview): Achievement[] {
  const r = rivalry(o);
  const kinds = o.games.length;
  const mostWins = Math.max(0, ...o.players.map((p) => p.wins));
  const bestStreak = Math.max(0, ...o.players.map((p) => p.bestStreak));
  const topLevel = Math.max(1, ...o.players.map((p) => playerLevel(p.gameXp).level));
  const both = (n: number) => o.players.length === 2 && o.players.every((p) => p.wins >= n);
  const def = (key: string, title: string, hint: string, value: number, goal: number): Achievement => ({
    key,
    title,
    hint,
    done: value >= goal,
    progress: ratio(value, goal),
  });
  return [
    def("first-game", "First game", "Finish a game together.", r.total, 1),
    def("ten-games", "Regulars", "Finish 10 games together.", r.total, 10),
    def("fifty-games", "Arcade rats", "Finish 50 games together.", r.total, 50),
    def("first-win", "First blood", "Win a game.", mostWins, 1),
    { key: "both-win", title: "Fair is fair", hint: "Both of you win at least 3 games.", done: both(3), progress: o.players.length === 2 ? ratio(Math.min(...o.players.map((p) => p.wins)), 3) : 0 },
    def("streak-3", "On a roll", "Win 3 games in a row.", bestStreak, 3),
    def("streak-5", "Untouchable", "Win 5 games in a row.", bestStreak, 5),
    def("variety-4", "A little of everything", "Play 4 different games.", kinds, 4),
    def("variety-all", "The full arcade", "Play every game at least once.", kinds, Object.keys(GAME_NAMES).length),
    def("draw", "Great minds", "Finish a game in a draw.", r.draws, 1),
    def("lamp-1", "Lamplight", "Finish a Lamplight night (3 cards or more).", o.lamplight.nights, 1),
    def("lamp-5", "Night owls", "Finish 5 Lamplight nights.", o.lamplight.nights, 5),
    def("level-5", "Getting good", "Reach player level 5.", topLevel - 1, 4),
    def("level-10", "Veterans", "Reach player level 10.", topLevel - 1, 9),
  ];
}
