/** Geometry and rules for the board games (Snakes and Ladders, Ludo). Mirrors the SQL in migration 0025. */

// ---- Snakes and Ladders ------------------------------------------------------------------------
export interface SlMap {
  name: string;
  ladders: Record<number, number>;
  snakes: Record<number, number>;
}
/** Three boards; the server picks one per match (state.map). Mirrors sl_map() in migration 0027. */
export const SL_MAPS: SlMap[] = [
  {
    name: "Garden",
    ladders: { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 },
    snakes: { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 },
  },
  {
    name: "Jungle",
    ladders: { 3: 22, 8: 30, 15: 47, 27: 53, 40: 59, 58: 77, 68: 88, 75: 96 },
    snakes: { 32: 10, 41: 20, 55: 34, 63: 44, 74: 52, 82: 61, 91: 70, 97: 79 },
  },
  {
    name: "Storm",
    ladders: { 2: 23, 6: 45, 20: 39, 30: 69, 52: 72, 57: 96, 71: 92 },
    snakes: { 24: 5, 35: 7, 48: 26, 61: 18, 75: 37, 84: 58, 93: 54, 99: 41 },
  },
];
export const slMap = (i: number | undefined): SlMap => SL_MAPS[i ?? 0] ?? SL_MAPS[0];
export const slJump = (map: number | undefined, sq: number) => {
  const m = slMap(map);
  return m.ladders[sq] ?? m.snakes[sq] ?? sq;
};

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
    if ((t === -1 && (roll === 6 || roll === 1)) || (t >= 0 && t < LUDO_HOME && t + roll <= LUDO_HOME)) out.push(i);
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


// ---- Snakes and Ladders walking ----------------------------------------------------------------
/** Centre of a square in the 100x100 board drawing. */
export function slCentre(sq: number): Pt {
  const { x, y } = slCell(sq);
  return { x: x * 10 + 5, y: y * 10 + 5 };
}

/** The snake's body: two quadratic curves from the head to the tail. Used for drawing and for walking alongside it. */
export function slSnake(head: number, tail: number) {
  const a = slCentre(head);
  const b = slCentre(tail);
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const n = { x: (-(b.y - a.y) / len) * 5, y: ((b.x - a.x) / len) * 5 };
  const c1 = { x: m.x + n.x, y: m.y + n.y };
  const c2 = { x: m.x - n.x, y: m.y - n.y };
  const d = `M ${a.x} ${a.y} Q ${c1.x} ${c1.y} ${m.x} ${m.y} T ${b.x} ${b.y}`;
  const quad = (p0: Pt, c: Pt, p1: Pt, t: number): Pt => ({
    x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * c.x + t * t * p1.x,
    y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * c.y + t * t * p1.y,
  });
  const points = (per: number): Pt[] => {
    const out: Pt[] = [];
    for (let i = 1; i <= per; i++) out.push(quad(a, c1, m, i / per));
    for (let i = 1; i <= per; i++) out.push(quad(m, c2, b, i / per));
    return out;
  };
  return { a, b, d, points };
}

export interface Step extends Pt {
  t: "step" | "climb" | "slide";
}

/** Every stop a token makes for one move: square by square, then up the ladder or down the snake. */
export function slWalk(map: number | undefined, from: number, roll: number, kind: string): Step[] {
  if (kind === "bounce") return [];
  const out: Step[] = [];
  const land = Math.min(100, from + roll);
  for (let sq = from + 1; sq <= land; sq++) out.push({ ...slCentre(sq), t: "step" });
  const m = slMap(map);
  if (kind === "ladder" && m.ladders[land]) {
    const a = slCentre(land);
    const b = slCentre(m.ladders[land]);
    const n = 7;
    for (let i = 1; i <= n; i++) out.push({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n, t: "climb" });
  } else if (kind === "snake" && m.snakes[land]) {
    for (const p of slSnake(land, m.snakes[land]).points(7)) out.push({ ...p, t: "slide" });
  }
  return out;
}

/** The squares a Ludo token crosses going from progress `from` to `to` (a token leaving the yard just appears). */
export function ludoSteps(from: number, to: number): number[] {
  if (to <= from) return [];
  if (from < 0) return [to];
  const out: number[] = [];
  for (let p = from + 1; p <= to; p++) out.push(p);
  return out;
}
