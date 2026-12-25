import { makeRng, shuffle } from "./rng.ts";

/** Sudoku on a 9x9 grid (3x3 boxes) or a 6x6 mini grid (2 rows x 3 columns boxes). A grid is a string of digits, '.' for empty. */
export type SudokuSize = 6 | 9;
export const boxDims = (n: SudokuSize) => (n === 9 ? { bh: 3, bw: 3 } : { bh: 2, bw: 3 });

export interface SudokuPuzzle { n: SudokuSize; givens: string; sol: string }

const peersOf = (n: SudokuSize): number[][] => {
  const { bh, bw } = boxDims(n);
  return Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n), c = i % n;
    const set = new Set<number>();
    for (let k = 0; k < n; k++) { set.add(r * n + k); set.add(k * n + c); }
    const br = r - (r % bh), bc = c - (c % bw);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) set.add((br + y) * n + bc + x);
    set.delete(i);
    return [...set];
  });
};
const PEERS: Record<number, number[][]> = { 6: peersOf(6), 9: peersOf(9) };

/** Count solutions, stopping at `limit`. Returns the first solution found too. */
export function solveSudoku(grid: string, n: SudokuSize, limit = 2, r?: () => number): { count: number; first: string | null } {
  const cells = grid.split("").map((ch) => (ch === "." ? 0 : Number(ch)));
  const peers = PEERS[n];
  let count = 0;
  let first: string | null = null;
  const cands = (i: number): number[] => {
    const used = new Set<number>();
    for (const p of peers[i]) if (cells[p]) used.add(cells[p]);
    const out: number[] = [];
    for (let d = 1; d <= n; d++) if (!used.has(d)) out.push(d);
    return out;
  };
  const go = () => {
    if (count >= limit) return;
    let best = -1, bestC: number[] | null = null;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i]) continue;
      const c = cands(i);
      if (c.length === 0) return;
      if (!bestC || c.length < bestC.length) { best = i; bestC = c; if (c.length === 1) break; }
    }
    if (best < 0) { count++; if (!first) first = cells.join(""); return; }
    for (const d of r ? shuffle(bestC!, r) : bestC!) {
      cells[best] = d;
      go();
      cells[best] = 0;
      if (count >= limit) return;
    }
  };
  go();
  return { count, first };
}

export function generateSudoku(seed: number, n: SudokuSize, clues: number): SudokuPuzzle {
  const r = makeRng(seed);
  const empty = ".".repeat(n * n);
  const sol = solveSudoku(empty, n, 1, r).first!;
  const cells = sol.split("");
  for (const i of shuffle([...Array(n * n).keys()], r)) {
    if (cells.filter((c) => c !== ".").length <= clues) break;
    const keep = cells[i];
    cells[i] = ".";
    if (solveSudoku(cells.join(""), n, 2).count !== 1) cells[i] = keep;
  }
  return { n, givens: cells.join(""), sol };
}

/** Cells that break the rules right now: the same digit twice in a row, column or box. */
export function sudokuConflicts(grid: string, n: SudokuSize): Set<number> {
  const bad = new Set<number>();
  const peers = PEERS[n];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] === ".") continue;
    for (const p of peers[i]) if (grid[p] === grid[i]) { bad.add(i); bad.add(p); }
  }
  return bad;
}
