export type ClassicGame = "rps" | "c4" | "dab" | "sb" | "gp" | "dom" | "bb" | "lf" | "dt" | "ff" | "lm" | "sl" | "ld" | "bg" | "fs" | "sn" | "uc" | "rn" | "du" | "pl" | "ms" | "hl" | "os" | "lt" | "ib" | "mp" | "hu" | "dg" | "tt" | "sd" | "lr" | "od" | "kp" | "st" | "bw" | "cb" | "mm" | "em";

type Xp = Record<string, { got: number; night: number; cap: number }>;

export interface RpsState {
  round: number;
  score: Record<string, number>;
  /** Who has picked this round (the picks themselves stay secret until both are in). */
  locked: Record<string, boolean>;
  rounds: { picks: Record<string, "r" | "p" | "s">; winner: string | null }[];
  xp?: Xp;
}
export interface C4State {
  /** 42 cells, top row first, left to right: '.', 'r' or 'y'. */
  board: string;
  marks: Record<string, "r" | "y">;
  lines?: number[];
  last: { kind?: string; by?: string; cell?: number };
  xp?: Xp;
}
export interface DabState {
  /** Boxes per side (6 now; a match opened before the bigger grid is 4). */
  n?: number;
  /** n(n+1) horizontal lines (n per row), then n(n+1) vertical ones (n+1 per row), holding the mark of who drew them. */
  edges: string;
  /** n*n boxes, row by row: '.' or the mark of whoever closed it. */
  boxes: string;
  marks: Record<string, "a" | "b">;
  score: Record<string, number>;
  last: { kind?: string; by?: string; edge?: number; boxes?: number };
  xp?: Xp;
}

export interface Ship {
  cells: number[];
}
export interface SbState {
  phase: "place" | "battle";
  ready: Record<string, boolean>;
  /** Per shooter: 100 characters, '.' not shot, 'm' miss, 'h' hit. */
  shots: Record<string, string>;
  /** Per shooter: the opponent ships they have sunk (each a list of cells). */
  sunk: Record<string, number[][]>;
  last: { by?: string; cell?: number; res?: "miss" | "hit" | "sunk"; kind?: string };
  /** Only once the game is over. */
  fleets?: Record<string, number[][]>;
  xp?: Xp;
}
export type GpLog =
  | { by: string; kind: "trait"; trait: string; yes: boolean }
  | { by: string; kind: "custom"; text: string; yes: boolean | null }
  | { by: string; kind: "guess"; person: number; right: boolean };
export interface GpState {
  phase: "pick" | "play";
  picked: Record<string, boolean>;
  pending: boolean;
  log: GpLog[];
  /** Only once the game is over: who each player secretly was. */
  reveal?: Record<string, number>;
  xp?: Xp;
}

export interface DomState {
  /** Tiles in order along the chain, each 'ab' read left to right. */
  chain: string[];
  left: number | null;
  right: number | null;
  counts: Record<string, number>;
  yard: number;
  passes: number;
  last: { by?: string; kind?: string; tile?: string };
  blocked?: boolean;
  /** Only once the game is over: both hands. */
  reveal?: Record<string, string[]>;
  xp?: Xp;
}
export interface BbPiece {
  id: number;
  cells: [number, number][];
  color: number;
}
export interface BbState {
  /** Epoch seconds when the clock runs out. */
  ends_at: number;
  /** 8x8 per player, row by row: '.', a colour '1'..'6', or 'x' for junk. */
  boards: Record<string, string>;
  pieces: Record<string, (BbPiece | null)[]>;
  score: Record<string, number>;
  lines: Record<string, number>;
  stuck: Record<string, boolean>;
  last: { by?: string; lines?: number; junk?: number; seq?: number; kind?: string };
  xp?: Xp;
}
export interface LfState {
  round: number;
  phase: "wait" | "result";
  score: Record<string, number>;
  /** Epoch ms (server clock) when the lid lifts. */
  lift_at: number;
  next_at: number | null;
  last: { by?: string; kind?: "start" | "grab" | "false" | "void"; ms?: number | null; round?: number; grabber?: string };
  xp?: Xp;
}

export interface DtStroke {
  c: number;
  s: number;
  p: string;
}
export interface DtState {
  round: number;
  rounds: number;
  phase: "draw" | "result";
  drawer: string;
  strokes: DtStroke[];
  guesses: { by: string; text: string }[];
  hint: string;
  /** Epoch seconds (server clock) when the round runs out. */
  ends_at: number;
  score: Record<string, number>;
  last: { kind?: "start" | "guess" | "guessed" | "timeout" | "round"; by?: string; word?: string };
  xp?: Xp;
}

export interface SlState {
  /** Which of the three boards this match uses. */
  map?: number;
  pos: Record<string, number>;
  last: { kind?: "start" | "move" | "ladder" | "snake" | "bounce"; by?: string; roll?: number; from?: number; land?: number; to?: number };
  xp?: Xp;
}
export interface LdState {
  phase: "roll" | "move";
  roll: number | null;
  sides: Record<string, number>;
  tokens: Record<string, number[]>;
  last: { kind?: "start" | "rolled" | "nomove" | "moved"; by?: string; roll?: number; token?: number; from?: number; to?: number; captured?: number };
  xp?: Xp;
}
export interface BgState {
  called: number[];
  /** Epoch seconds (server clock) when the next ball is called. */
  next_at: number;
  last: { kind?: "start" | "ball" | "bingo"; n?: number; by?: string };
  card?: number[];
  xp?: Xp;
}

export type Weather = "clear" | "cloudy" | "rain" | "storm" | "snow" | "fog" | "breeze" | "heat" | "frost" | "rainbow";
export type ClueKind = "scene" | "sense" | "critter" | "emoji" | "riddle" | "cipher" | "math";
export interface FsClueFull {
  kind: ClueKind;
  text: string;
  answer: string | null;
  fits: Weather[];
}
export interface FsDay {
  weather: Weather;
  stars: number;
  attempt: number;
  picks: Record<string, Weather>;
  /** [player_a's clue, player_b's clue] */
  clues: FsClueFull[];
  bonus: FsClueFull | null;
}
export interface FsState {
  round: number;
  rounds: number;
  phase: "pick" | "reveal";
  attempt: number;
  umbrellas: number;
  stars: number;
  streak: number;
  picked: Record<string, boolean>;
  leans: Record<string, Weather>;
  clashes: number;
  days: FsDay[];
  out?: boolean;
  last: { kind?: "start" | "locked" | "clash" | "miss" | "solved" | "failed" | "day" | "end"; by?: string; picks?: Record<string, Weather>; stars?: number; streak?: number; rainbow?: boolean; weather?: Weather };
  ok?: boolean;
  xp?: Xp;
}
/** What the server shows one player about the current case. */
export interface FsClueView {
  mine: { kind: ClueKind; text: string };
  bonus: { kind: ClueKind; text: string } | null;
}

export interface SnState {
  board: string;
  ply: number;
  plies: number;
  first: string;
  marks: Record<string, "a" | "b">;
  last: { kind?: "start" | "plant" | "grow" | "harvest" | "shelter"; by?: string; cell?: number; frozen?: number; passed?: number };
  xp?: Xp;
}

export type Heat = "found" | "hot" | "warm" | "cool" | "cold";
export interface UcState {
  round: number;
  rounds: number;
  phase: "hide" | "seek" | "found" | "missed";
  hider: string;
  guesses: { spot: number; heat: Heat }[];
  tries: number;
  found: number;
  spot?: number;
  note?: string;
  hint?: string | null;
  last: { kind?: "start" | "hidden" | "guess" | "round" | "end"; heat?: Heat };
  ok?: boolean;
  xp?: Xp;
}

export interface FfCreature {
  top: string;
  bottom: string;
  topBy: string;
  names: Record<string, string>;
}
export interface FfState {
  round: number;
  rounds: number;
  phase: "top" | "bottom" | "name" | "named";
  top: string;
  names: Record<string, string>;
  creatures: FfCreature[];
  ok?: boolean;
  xp?: Xp;
}

export interface LmState {
  level: number;
  levels: number;
  w: number;
  walker: string;
  pos: number;
  hearts: number;
  has_key: boolean;
  moves: number;
  last: { kind?: "start" | "step" | "trap" | "key" | "door" | "level" | "lost" | "won"; level?: number };
  ok?: boolean;
  xp?: Xp;
}
export type LmView =
  | { role: "walk"; w: number; seen: string; burnt: number[] }
  | { role: "nav"; w: number; grid: string; key: number | null; exit: number; traps: number[]; burnt: number[]; seen: string };

export interface RnLive { d: number; l: number; h: number; c: number; at: number }
export interface RnState {
  seed: number;
  phase: "ready" | "run" | "done";
  ready: Record<string, boolean>;
  start_at: number | null;
  limit: number;
  live: Record<string, RnLive>;
  done: Record<string, { dist: number; coins: number; score: number }>;
  xp?: Xp;
}
export interface DuLive { s: number; c: number; h: number; m: number; at: number }
export interface DuState {
  song: number;
  parts: Record<string, 0 | 1>;
  phase: "ready" | "run" | "done";
  ready: Record<string, boolean>;
  start_at: number | null;
  live: Record<string, DuLive>;
  done: Record<string, { score: number; hits: number; miss: number; perfect: number; maxc: number; total: number }>;
  /** The room's progress when the round was made: which songs are open and the best marks. */
  unlocked?: number[];
  best?: Record<string, { pct: number; stars: number; plays: number }>;
  /** After the round: the share landed, whether it beat the best, and a song it just opened. */
  pct?: number;
  new_best?: boolean;
  unlock?: number | null;
  ok?: boolean;
  xp?: Xp;
}
export interface PlState {
  balls: Record<string, [number, number]>;
  groups: Record<string, "solid" | "stripe">;
  inhand: boolean;
  shots: number;
  first: string;
  potted: Record<string, number[]>;
  last: {
    kind?: string; by?: string; vx?: number; vy?: number; first?: number; pocketed?: number[]; foul?: boolean; reason?: string | null;
    from?: Record<string, [number, number]>; seq?: number;
    /** April's mode: what was switched on for the shot, so the partner's replay matches. */
    fx?: PlFx;
    gain?: string[]; streak?: number;
  };
  /** "normal" (older matches have none) or "april". The rest is only there in April's mode. */
  mode?: "normal" | "april";
  orbs?: { id: number; x: number; y: number }[];
  held?: Record<string, string[]>;
  streak?: Record<string, number>;
  bomb?: number;
  slow?: string | null;
  perks?: string[];
  xp?: Xp;
}

export interface PlFx {
  use: string | null; sx: number; sy: number; pb: number; bomb: number;
  orbs: { id: number; x: number; y: number }[]; got: number[]; burst: number;
}

export interface MsState {
  mode: "duel" | "coop";
  w: number;
  h: number;
  mines: number;
  /** One character per square: "." hidden, "0".."8" open, "*" a mine that went off, "x" a mine shown at the end. */
  cells: string;
  /** "F" where a flag stands. */
  flags: string;
  lives: number | null;
  last: { kind?: string; by?: string; cell?: number; opened?: number };
  ok?: boolean;
  xp?: Xp;
}

export interface HlReveal {
  ship: number;
  kind: number;
  trouble: number;
  ghost: boolean;
  ok: boolean;
  timeout: boolean;
  signal: string | null;
  chosen: { kind: number; buoy: boolean; bell: boolean };
  passenger?: HlPassenger | null;
}
export interface HlPassenger {
  name: string;
  gift: string;
}
export interface HlDawn {
  home: number;
  ships: number;
  best_streak: number;
  saved: { signal: string; meaning: string; n: number } | null;
  confused: { signal: string; meaning: string } | null;
  hearts: number | null;
  passenger: (HlPassenger & { ok: boolean }) | null;
}
/** One page of the Logbook. */
export interface HlNight {
  night: number;
  ok: boolean;
  correct: number;
  ships: number;
  mod: HlMod;
  best_streak: number;
  dawn: HlDawn;
  finished_at: string;
}
export type HlMod = "none" | "beat" | "silent" | "trust";
export interface HlState {
  night: number;
  watcher: string;
  pilot: string;
  phase: "huddle" | "sea" | "done";
  ready: Record<string, boolean>;
  /** The ship now at sea (-1 before the first). */
  ship: number;
  ships: number;
  /** How many kinds of boat are in play tonight (the first N of the six). */
  kinds: number;
  trouble: boolean;
  ghosts: boolean;
  /** Lamp colours: "art" (amber, rose, teal) or "artw" (plus white). */
  palette: "art" | "artw";
  secs: number;
  /** The order the docks are laid out on the Pilot's board (kind numbers). */
  dock_order: number[];
  ship_at: number;
  deadline: number;
  signal: { seq: string; at: number; n: number } | null;
  lamp_until: number;
  again: number;
  again_used?: number;
  /** Tonight's one twist, and the story that goes with a "beat" night. */
  mod?: HlMod;
  beat?: number | null;
  /** Trust night: repeats left. */
  hearts?: number | null;
  dawn?: HlDawn;
  reveal: HlReveal | null;
  reveal_until: number;
  correct: number;
  len_sum: number;
  log: { i: number; signal: string | null; meaning: string; ok: boolean; passenger?: HlPassenger | null }[];
  last: { kind?: string };
  brevity?: boolean;
  ok?: boolean;
  xp?: Xp;
}
/** What the Watcher's telescope shows. The Pilot gets only the role. */
export interface HlView {
  role: "watcher" | "pilot";
  ship?: number;
  kind?: number;
  trouble?: number;
  ghost?: boolean;
  passenger?: HlPassenger | null;
}
/** Little Things: six rounds of "pick a little thing". Picks stay secret until both are in. */
export interface LtState {
  phase: "pick" | "reveal" | "done";
  round: number;
  rounds: number;
  themes: { k: string; text: string; opts: string[] }[];
  /** Who has locked in this round (never what they picked). */
  picked: Record<string, boolean>;
  ready: Record<string, boolean>;
  reveal: { round: number; text: string; same: boolean; picks: Record<string, { obj: string; why: string }> } | null;
  /** How many rounds so far you picked the same thing. */
  same: number;
  ok?: boolean;
  xp?: Record<string, { got: number; night: number; cap: number }>;
  last: { kind?: string };
}
/** One row of the Little Things shelf in the Museum. */
export interface LtShelfRow {
  id: string;
  round: number;
  theme: string;
  user_a: string;
  obj_a: string;
  why_a: string;
  user_b: string;
  obj_b: string;
  why_b: string;
  same: boolean;
  made_at: string;
}

/** The Other Side of the Story: the public scene. Your own slice comes from os_view. */
export interface OsSuspect {
  name: string;
  look: string;
  blurb: string;
  /** Recolours for the face (letter -> colour), so two kids can look different. */
  pal?: Record<string, string>;
}
export interface OsState {
  /** 2 for the nine-suspect cases (older cases have none). */
  v?: number;
  mode?: "coop" | "rival";
  /** Rival: how many accusations each player has used. */
  tries?: Record<string, number>;
  story: number;
  title: string;
  intro: string;
  suspects: OsSuspect[];
  motives: { name: string; text: string }[];
  evidence: string[];
  attempt: number;
  max: number;
  locked: Record<string, boolean>;
  history: { c: number; m: number; cok: boolean; mok: boolean }[];
  last: { kind: string; picks?: Record<string, { c: number; m: number }>; by?: string };
  phase?: "done";
  reveal?: { culprit: number; motive: number; text: string; first: number; second: number };
  ok?: boolean;
  xp?: Xp;
}
export interface OsView {
  where: string;
  seen: string;
  /** The three groups this player could tell apart, as suspect indexes. */
  groups: { label: string; idx: number[] }[];
  think: string;
  heard: { idx: number; line: string }[];
}
export interface HlCode {
  signal: string;
  meaning: string;
  hits: number;
  misses: number;
  name: string | null;
  first_at: string;
}

export interface ClassicMatchRow<S> {
  id: string;
  room_id?: string;
  game: ClassicGame;
  player_a: string;
  player_b: string;
  status: "active" | "finished" | "abandoned";
  turn: string | null;
  winner: string | null;
  seq: number;
  state: S;
  created_at: string;
  finished_at: string | null;
}

const ERRORS: Record<string, string> = {
  bad_options: "Give 2 to 4 different answers and mark the right one.",
  bad_photo: "That photo could not be attached.",
  too_many: "That is the most questions you can write.",
  no_light: "No lantern light left. Discard a star to get some back.",
  light_full: "The lanterns are already full.",
  empty_clue: "That clue would not point at any of their stars.",
  bad_slot: "Pick one of the cards on the table.",
  take_moths: "Moths cannot be taken one at a time. Use Take all moths.",
  no_moths: "There are no moths in the market.",
  bad_swap: "That swap is not allowed. Same number each way, at least two, no goods you are taking.",
  bad_sale: "You do not have those goods to sell.",
  sell_two: "Moonstone, pearls and amber must be sold at least two at a time.",
  not_burglar: "Only the Burglar can try the lock. Tell them what the Manual says.",
  bad_answer: "That answer does not work.",
  need_puzzles: "Each of you needs at least 3 puzzles written for Our puzzles.",
  not_started: "Wait for the countdown.",
  empty_guess: "Type a guess first.",
  not_guessing: "You are not guessing this one.",
  no_more_hints: "No more hints for this puzzle.",
  bad_emojis: "Use at least one emoji (up to 40 characters).",
  bad_hint: "Keep the hint under 60 characters.",
  duplicate: "You already wrote that one.",
  cant_afford: "You do not have enough coins for that.",
  bad_recipe: "Those cards are not exactly the recipe.",
  need_coins: "Baking that would use up coins you already spent.",
  bad_clue: "Pick a colour or a number.",
  class_taken: "Your partner already took that hero. Pick another.",
  need_gold: "Not enough gold for that.",
  hand_full: "That hand is full (7 cards max).",
  no_card: "You cannot use that card now.",
  wrong_parity: "That digit belongs to your partner. Odd and even are split between you.",
  locked_cell: "That square is fixed.",
  no_hints: "No hints left.",
  nothing_to_hint: "Nothing left to hint.",
  not_your_turn: "It isn't your turn.",
  game_over: "That game is over.",
  already_picked: "You already picked. Waiting for them…",
  column_full: "That column is full.",
  bad_column: "Pick a column.",
  edge_taken: "That line is already drawn.",
  bad_edge: "Pick a line.",
  bad_pick: "That pick does not work. Choose again.",
  not_in_hand: "That tile isn't in your hand.",
  no_fit: "That tile doesn't fit there.",
  must_play: "You can play a tile, so no drawing.",
  must_draw: "Draw from the yard first.",
  yard_empty: "The yard is empty.",
  cant_place: "That doesn't fit there.",
  stuck: "You have no moves left.",
  too_late: "Too slow! It's gone.",
  bad_fleet: "That fleet doesn't fit. Check the ships.",
  already_ready: "You are already ready.",
  cell_taken: "You already shot there.",
  bad_cell: "That square can't be picked right now.",
  not_watcher: "Only the Watcher works the lamp.",
  not_pilot: "Only the Pilot sends the ships in.",
  no_ship: "There's no ship to deal with right now.",
  not_yet: "Not yet. Hold on a moment.",
  lamp_busy: "Wait for the lamp to finish flashing.",
  bad_signal: "That can't be done now.",
  wrong_phase: "Not right now.",
  already_asked: "You already asked that.",
  bad_question: "Write a short yes/no question.",
  bad_stroke: "That line didn't go through.",
  bad_guess: "Type a short guess.",
  bad_pixels: "Something went wrong with the drawing. Try again.",
  bad_name: "Give it a name first.",
  wall: "A wall.",
  not_called: "That number has not been called yet.",
  not_on_card: "That number is not on your card.",
  too_far: "Summer plants grow next to your own.",
  bad_note: "Write a short note first.",
  not_running: "The run is over.",
  bad_shot: "That shot didn't go through. Try again.",
  place_cue: "Place the white ball first.",
  bad_cue: "The white ball can't go there.",
};

export function classicErrorText(message: string): string {
  for (const [code, text] of Object.entries(ERRORS)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}

/** Ice Break: a penguin on an ice platform. grid[0] is the bottom row; '2' fresh ice, '1' cracked, '.' empty. */
export interface IbState {
  grid: [string, string, string];
  hits: number;
  warm: boolean;
  /** How nervous the penguin is, 0..3. */
  shiver: number;
  fallen: boolean;
  xp?: Record<string, { got: number; night: number; cap: number }>;
  /** The blocks that were loose, shown once the game is over. Same shape as grid, 'L' for loose. */
  loose: string[] | null;
  last: {
    kind: "start" | "crack" | "break" | "chain" | "fall";
    by?: string;
    col?: number;
    row?: number;
    broke?: [number, number][];
    /** [column, fromRow, toRow] for every block that dropped. */
    drops?: [number, number, number][];
  };
}

/** Mirror Pond. Positions are whole numbers from 0 to 100 on both axes, five samples a second. */
export interface MpTrail {
  f1: [number, number][];
  f2: [number, number][];
  t: [number, number][];
  s: [number, number][];
}
export interface MpScores {
  follow_a: number;
  follow_b: number;
  together: number;
  strings: number;
  total: number;
}
export interface MpState {
  phase: "ready" | "play" | "done";
  ready: Record<string, boolean>;
  /** Server time (ms) at which the first act starts. */
  go_at: number | null;
  acts: number[];
  submitted: Record<string, boolean>;
  scores: MpScores | null;
  trails: { a: MpTrail; b: MpTrail } | null;
  xp?: Record<string, { got: number; night: number; cap: number }>;
}
export interface MpBraidRow {
  id: string;
  user_a: string;
  user_b: string;
  scores: MpScores;
  trails: { a: MpTrail; b: MpTrail };
  made_at: string;
}

/** Hush. The gardens are drawn from the seeds; `found` holds where you met in each round. */
export interface HuState {
  phase: "ready" | "play" | "between" | "done";
  round: number;
  rounds: number;
  types: ("meadow" | "fireflies" | "hedge" | "cave" | "rain" | "wind")[];
  seeds: number[];
  ready: Record<string, boolean>;
  /** Server time (ms) at which the current round starts. */
  go_at: number | null;
  found: { round: number; x: number; y: number; ms: number }[];
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

/** Dungeon Tales. The story itself is bundled with the app (features/arcade/dungeon); the state holds only where you are. */
export interface DgState {
  phase: "party" | "play" | "done";
  story: string;
  cls: Record<string, "knight" | "rogue" | "mage" | "bard">;
  scene: string | null;
  hp: number;
  max: number;
  items: string[];
  flags: string[];
  /** Who has chosen in a both-choose scene. What they chose stays on the server until you both have. */
  voted: Record<string, boolean>;
  lead: string;
  last:
    | null
    | {
        kind: "move" | "check";
        text: string;
        stat?: string;
        dc?: number;
        roll?: number;
        bonus?: number;
        total?: number;
        ok?: boolean;
        agreed?: boolean;
        tie?: { a: string; b: string; ca: string; cb: string; ra: number; rb: number; ta: string; tb: string };
      };
  path: string[];
  ending: string | null;
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

/** Puzzle Nook: Tents and Trees (tt) and Sudoku (sd). Grids are strings: tents 'R' tree, 'T' tent, 'g' grass, '.' empty; sudoku digits and '.'. */
export interface PzState {
  phase: "play" | "done";
  kind: "tt" | "sd";
  mode: "split" | "race";
  diff: "mini" | "easy" | "medium" | "hard";
  n: number;
  puzzle: string;
  start: string;
  moves: number;
  hints: number;
  started_at: number;
  /** One shared grid under "shared", or one per player in a race. */
  grids: Record<string, string>;
  /** Sudoku grid is full but not right. */
  full: boolean;
  /** Tents race only: all the numbers. In split mode you ask for your half. */
  rows?: number[];
  cols?: number[];
  /** Sudoku split mode: who places odd and who places even. */
  parity?: Record<string, "odd" | "even">;
  secs?: number;
  solved_by?: string;
  ok?: boolean;
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

/** The Long Road. Everything here is public: dice, cards and the road are made on the server. */
export interface LrPlayer {
  cls: "knight" | "ranger" | "mage" | "rogue" | null;
  hp: number; max: number; gold: number; pos: number; camp: number; gates: number;
  cards: string[]; sword: number; boots: number; shield: boolean; snare: boolean; gift: number; wyrm: number;
}
export interface LrState {
  phase: "class" | "roll" | "pend";
  mode: "coop" | "rival";
  turn_n: number;
  boss_hp: number;
  pending: null | { kind: "fight"; name: string; need: number; dmg: number; boss: boolean } | { kind: "event"; id: number };
  log: string[];
  last: null | { by: string; kind: "move" | "fight" | "flee" | "event"; roll: number; win?: boolean; reroll?: boolean; n: number };
  players: Record<string, LrPlayer>;
  xp?: Record<string, { got: number; night: number; cap: number }>;
  ok?: boolean;
}

/** The Land of Oddments. The story text is bundled; what each encounter loves stays on the server until it is revealed. */
export interface OdState {
  phase: "pick";
  mode: "coop" | "rival";
  round: number;
  order: string[];
  hearts: number;
  trinkets: number[];
  trinket_count: number;
  glee: Record<string, number>;
  tr: Record<string, number>;
  voted: Record<string, boolean>;
  last: null | {
    round: number; enc: string; loves: string; hates: string; lost: number;
    picks: Record<string, string>; rolls: Record<string, number>; tiers: Record<string, "great" | "ok" | "oops">;
  };
  ending?: string;
  score?: Record<string, number>;
  xp?: Record<string, { got: number; night: number; cap: number }>;
  ok?: boolean;
}

/** Know Your Person. Answers never appear here until a round is revealed. */
export interface KpState {
  phase: "write" | "play" | "done";
  round: number;
  total: number;
  score: number;
  ready: Record<string, boolean>;
  counts: Record<string, number>;
  cur: null | { round: number; subject: string; kind: "custom" | "deck"; prompt: string; options: string[]; photo: string | null; stage: "subject" | "guess" | "reveal" };
  last: null | { round: number; subject: string; guess: number; answer: number; right: boolean };
  xp?: Record<string, { got: number; night: number; cap: number }>;
  ok?: boolean;
}

/** Starlight. Hands and the deck never appear here; only clue knowledge, piles and counts do. */
export type StColor = "sun" | "moon" | "rose" | "sea" | "leaf";
export interface StCard { c: StColor; n: number }
export interface StKnown { c: StColor | null; n: number | null; nc: StColor[]; nn: number[] }
export interface StState {
  phase: "play";
  tokens: number;
  storms: number;
  score: number;
  deck_n: number;
  final: number | null;
  piles: Record<StColor, number>;
  discard: StCard[];
  known: Record<string, StKnown[]>;
  n: number;
  last: null | { by: string; kind: "clue" | "play" | "discard"; n: number; what?: string | number; slots?: number[]; card?: StCard; ok?: boolean };
  ending?: "perfect" | "storms" | "deck";
  xp?: Record<string, { got: number; night: number; cap: number }>;
  ok?: boolean;
}

/** Bakery Wars. Hands and decks never appear here; only counts, the market, the counter and the score do. */
export type BwIng = "flour" | "sugar" | "butter" | "egg" | "cocoa" | "berries" | "almond" | "cream" | "honey" | "vanilla";
export interface BwOrder { k: string; pts: number; need: BwIng[] }
export interface BwState {
  phase: "play" | "done";
  target: number;
  n: number;
  round: number;
  first: string;
  closing: boolean;
  spent: number;
  left: Record<string, number>;
  score: Record<string, number>;
  baked: Record<string, number>;
  market: (BwIng | null)[];
  market_n: number;
  orders: (BwOrder | null)[];
  orders_n: number;
  rush: number | null;
  ing: Record<BwIng, { coin: number; cost: number }>;
  deck_n: Record<string, number>;
  hand_n: Record<string, number>;
  disc_n: Record<string, number>;
  last: null | { by: string; kind: "buy" | "bake" | "end"; n: number; card?: BwIng; order?: string; pts?: number; rush?: boolean };
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

/** Cat Burglar. The vault and the manual never appear here; cb_view hands each player only their own page. */
export type CbKind = "symbols" | "wires" | "colors" | "switches" | "math";
export interface CbState {
  phase: "play" | "done";
  lock: number;
  cracked: number;
  alert: number;
  max: number;
  tick: number;
  kinds: CbKind[];
  names: string[];
  burglar: string;
  n: number;
  last: null | { kind: "ok" | "bad"; lock: number; by: string };
  ending?: "clean" | "caught";
  xp?: Record<string, { got: number; night: number; cap: number }>;
  ok?: boolean;
}
export type CbView =
  | { role: "burglar"; data: { symbols?: string[]; wires?: string[]; seq?: number[]; lamps?: number[]; n?: number; sym?: string } }
  | { role: "manual"; data: { table?: Record<string, number | string>; a?: string; b?: string; map?: number[]; masks?: number[] } };

/** Moonlit Market. The deck and both hands never appear here; mm_view returns only your own hand. */
export type MmGood = "moonstone" | "pearl" | "amber" | "silk" | "tea" | "herbs";
export type MmCard = MmGood | "moth";
export interface MmState {
  phase: "play" | "done";
  round: number;
  seals: Record<string, number>;
  results: { winner: string; pts: Record<string, number>; herd: Record<string, number> }[];
  market: (MmCard | null)[];
  deck_n: number;
  tokens: Record<MmGood, number[]>;
  herd: Record<string, number>;
  hand_n: Record<string, number>;
  bonus_n: Record<string, number>;
  n: number;
  first: string;
  last: null | { kind: "take" | "moths" | "swap" | "sell" | "night"; by: string; good?: MmGood; n?: number; bonus?: boolean };
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

/** Emoji Riddles. Answers never appear here; em_view gives you your own hints and guesses. */
export interface EmPlayer { st: "guess" | "watch" | "solved" | "failed"; tries: number; hints: number; pts: number }
export interface EmRound {
  i: number;
  emojis: string;
  category: string;
  kind: "built" | "own";
  author: string | null;
  words: number[];
  begins: number;
  limit: number;
  guessers: string[];
  players: Record<string, EmPlayer>;
}
export interface EmHistory { emojis: string; answer: string; author: string | null; kind: "built" | "own"; pts: Record<string, number>; got: Record<string, boolean> }
export interface EmState {
  phase: "play" | "done";
  mode: "race" | "turns";
  source: "built" | "own" | "mix";
  n: number;
  score: Record<string, number>;
  cur: EmRound;
  last: EmHistory | null;
  hist: EmHistory[];
  xp?: Record<string, { got: number; night: number; cap: number }>;
}
export interface EmView { hints: string[]; mine: string[]; theirs: string[]; answer: string | null }
