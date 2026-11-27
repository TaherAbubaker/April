export type ClassicGame = "rps" | "c4" | "dab" | "sb" | "gp";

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

export interface ClassicMatchRow<S> {
  id: string;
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
  not_your_turn: "It isn't your turn.",
  game_over: "That game is over.",
  already_picked: "You already picked. Waiting for them…",
  column_full: "That column is full.",
  bad_column: "Pick a column.",
  edge_taken: "That line is already drawn.",
  bad_edge: "Pick a line.",
  bad_pick: "Pick rock, paper or scissors.",
  bad_fleet: "That fleet doesn't fit. Check the ships.",
  already_ready: "You are already ready.",
  cell_taken: "You already shot there.",
  bad_cell: "Pick a square.",
  wrong_phase: "Not right now.",
  already_asked: "You already asked that.",
  bad_question: "Write a short yes/no question.",
};

export function classicErrorText(message: string): string {
  for (const [code, text] of Object.entries(ERRORS)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}
