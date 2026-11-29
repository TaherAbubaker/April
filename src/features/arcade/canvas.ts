/** Shared by the drawing games: the palette and pixel-line maths. */

export const PALETTE = ["#2b2233", "#fff7e8", "#e0524d", "#f2994a", "#f2c94c", "#6fcf97", "#56ccf2", "#9b6bd6", "#f08dbb", "#8d5a3b", "#9aa0a6", "#bde8f5"] as const;
export const PAPER = "#fff7e8";
/** Palette index <-> the single character Folded Friends stores. */
export const PIXEL_CHARS = "0123456789ab";
export const charOf = (i: number) => PIXEL_CHARS[i] ?? "0";
export const colorOfChar = (ch: string) => {
  const i = PIXEL_CHARS.indexOf(ch);
  return i < 0 ? null : PALETTE[i];
};

export interface Cell {
  x: number;
  y: number;
}

/** Every cell on the straight line between two cells (Bresenham), both ends included. */
export function lineCells(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = [];
  let x = a.x;
  let y = a.y;
  const dx = Math.abs(b.x - a.x);
  const dy = -Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1;
  const sy = a.y < b.y ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    out.push({ x, y });
    if (x === b.x && y === b.y) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y += sy;
    }
  }
  return out;
}

/** "3.4;5.6" -> cells. Malformed pieces are skipped. */
export function parsePoints(p: string): Cell[] {
  const out: Cell[] = [];
  for (const piece of p.split(";")) {
    const [x, y] = piece.split(".").map(Number);
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y });
  }
  return out;
}

export const formatPoints = (cells: Cell[]) => cells.map((c) => `${c.x}.${c.y}`).join(";");

/** Cells a brush of size 1..3 covers when centred on a cell. */
export function brushCells(c: Cell, size: number, cols: number, rows: number): Cell[] {
  const r = size - 1;
  const out: Cell[] = [];
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (size === 3 && Math.abs(dx) + Math.abs(dy) > 2) continue;
      const x = c.x + dx;
      const y = c.y + dy;
      if (x >= 0 && y >= 0 && x < cols && y < rows) out.push({ x, y });
    }
  return out;
}
