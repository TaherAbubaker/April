/** Geometry and rules for the board games (Snakes and Ladders, Ludo). Mirrors the SQL in migration 0025. */

// ---- Snakes and Ladders ------------------------------------------------------------------------
export const SL_LADDERS: Record<number, number> = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
export const SL_SNAKES: Record<number, number> = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
export const slJump = (sq: number) => SL_LADDERS[sq] ?? SL_SNAKES[sq] ?? sq;

/** Column and row (0 = top) of a square, the board running left to right then right to left from the bottom. */
export function slCell(sq: number): { x: number; y: number } {
  const i = Math.max(1, Math.min(100, sq)) - 1;
  const rowFromBottom = Math.floor(i / 10);
  const inRow = i % 10;
  return { x: rowFromBottom % 2 === 0 ? inRow : 9 - inRow, y: 9 - rowFromBottom };
}

// ---- Ludo --------------------------------------------------------------------------------------
export interface Pt {
  x: number;
  y: number;
}
const p = (x: number, y: number): Pt => ({ x, y });

/** The 52 squares of the shared track, clockwise, starting at the first player's start square. */
export const LUDO_TRACK: Pt[] = [
  p(6, 14), p(6, 13), p(6, 12), p(6, 11), p(6, 10), p(6, 9),
  p(5, 8), p(4, 8), p(3, 8), p(2, 8), p(1, 8), p(0, 8),
  p(0, 7),
  p(0, 6), p(1, 6), p(2, 6), p(3, 6), p(4, 6), p(5, 6),
  p(6, 5), p(6, 4), p(6, 3), p(6, 2), p(6, 1), p(6, 0),
  p(7, 0),
  p(8, 0), p(8, 1), p(8, 2), p(8, 3), p(8, 4), p(8, 5),
  p(9, 6), p(10, 6), p(11, 6), p(12, 6), p(13, 6), p(14, 6),
  p(14, 7),
  p(14, 8), p(13, 8), p(12, 8), p(11, 8), p(10, 8), p(9, 8),
  p(8, 9), p(8, 10), p(8, 11), p(8, 12), p(8, 13), p(8, 14),
  p(7, 14),
];
export const LUDO_SAFE = [0, 8, 13, 21, 26, 34, 39, 47];
export const LUDO_HOME = 57;

/** Where a token with progress `prog` (-1 yard, 0-51 track, 52-56 home column, 57 home) stands for a side (0 or 1). */
export function ludoPoint(side: number, prog: number, slot: number): Pt {
  if (prog < 0) {
    const base = side === 0 ? { x: 1.6, y: 10.6 } : { x: 10.4, y: 1.6 };
    return { x: base.x + (slot % 2) * 2, y: base.y + Math.floor(slot / 2) * 2 };
  }
  if (prog <= 51) return LUDO_TRACK[(side * 26 + prog) % 52];
  const k = prog - 52; // 0..5
  return side === 0 ? p(7, 13 - k) : p(7, 1 + k);
}

/** The token numbers that can move with this roll. */
export function ludoLegal(tokens: number[], roll: number): number[] {
  const out: number[] = [];
  tokens.forEach((t, i) => {
    if ((t === -1 && roll === 6) || (t >= 0 && t < LUDO_HOME && t + roll <= LUDO_HOME)) out.push(i);
  });
  return out;
}

/** Four Seasons: a 7x7 garden. Which cells may the player with this mark pick on this ply? (Mirrors the server.) */
const SN = 7;
const snAdj = (board: string, i: number, ch: string) =>
  (i >= SN && board[i - SN] === ch) || (i < SN * (SN - 1) && board[i + SN] === ch) || (i % SN > 0 && board[i - 1] === ch) || (i % SN < SN - 1 && board[i + 1] === ch);

export const snLegal = (board: string, ply: number, mark: "a" | "b"): number[] => {
  const sea = Math.floor(ply / 2) % 4;
  const cells = Array.from({ length: SN * SN }, (_, i) => i);
  if (sea === 2) return cells.filter((i) => board[i] !== "." && board[i] !== mark);
  const empty = cells.filter((i) => board[i] === ".");
  if (sea !== 1) return empty;
  const near = empty.filter((i) => snAdj(board, i, mark));
  return near.length ? near : empty;
};

