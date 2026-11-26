import type { Scoreboard } from "@/features/arcade/uno";

export interface XoState {
  /** Nine cells, left to right, top to bottom: '.', 'x' or 'o'. */
  board: string;
  marks: Record<string, "x" | "o">;
  lines?: number[];
  last: { kind?: string; by?: string; cell?: number };
  xp?: Record<string, { got: number; night: number; cap: number }>;
}

export interface XoMatchRow {
  id: string;
  game: "xo";
  player_a: string;
  player_b: string;
  status: "active" | "finished" | "abandoned";
  turn: string | null;
  winner: string | null;
  seq: number;
  state: XoState;
  created_at: string;
  finished_at: string | null;
}

export type { Scoreboard };

export const XO_ERRORS: Record<string, string> = {
  not_your_turn: "It isn't your turn.",
  cell_taken: "That square is taken.",
  game_over: "That game is over.",
  bad_cell: "Pick a square.",
};

export function xoErrorText(message: string): string {
  for (const [code, text] of Object.entries(XO_ERRORS)) if (message.includes(code)) return text;
  return "Couldn't do that. Try again.";
}
