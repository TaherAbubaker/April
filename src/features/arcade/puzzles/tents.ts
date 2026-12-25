import { makeRng, shuffle } from "./rng.ts";

/** Tents and Trees. `trees` is a string of 'R' (tree) and '.'; `sol` marks the tents with 'T'. */
export interface TentsPuzzle { n: number; trees: string; rows: number[]; cols: number[]; sol: string }

const ORTH = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;

export function tentsClues(sol: string, n: number): { rows: number[]; cols: number[] } {
  const rows = Array<number>(n).fill(0), cols = Array<number>(n).fill(0);
  for (let i = 0; i < sol.length; i++) if (sol[i] === "T") { rows[Math.floor(i / n)]++; cols[i % n]++; }
  return { rows, cols };
}

/** Every tent has its own tree beside it (a perfect matching). */
function matched(tents: number[], trees: number[], n: number): boolean {
  if (tents.length !== trees.length) return false;
  const treeAt = new Map(trees.map((t, i) => [t, i]));
  const owner = Array<number>(trees.length).fill(-1);
  const adj = tents.map((t) => {
    const r = Math.floor(t / n), c = t % n;
    const out: number[] = [];
    for (const [dy, dx] of ORTH) {
      const y = r + dy, x = c + dx;
      if (y < 0 || x < 0 || y >= n || x >= n) continue;
      const k = treeAt.get(y * n + x);
      if (k !== undefined) out.push(k);
    }
    return out;
  });
  const tryTent = (t: number, seen: Set<number>): boolean => {
    for (const k of adj[t]) {
      if (seen.has(k)) continue;
      seen.add(k);
      if (owner[k] < 0 || tryTent(owner[k], seen)) { owner[k] = t; return true; }
    }
    return false;
  };
  for (let t = 0; t < tents.length; t++) if (!tryTent(t, new Set())) return false;
  return true;
}

/** Count the ways to place tents, stopping at `limit`. */
export function solveTents(trees: string, rows: number[], cols: number[], n: number, limit = 2): { count: number; first: string | null } {
  const treeList: number[] = [];
  for (let i = 0; i < trees.length; i++) if (trees[i] === "R") treeList.push(i);
  const cand = (i: number) => {
    if (trees[i] === "R") return false;
    const r = Math.floor(i / n), c = i % n;
    return ORTH.some(([dy, dx]) => { const y = r + dy, x = c + dx; return y >= 0 && x >= 0 && y < n && x < n && trees[y * n + x] === "R"; });
  };
  const rowCands = Array.from({ length: n }, (_, r) => [...Array(n).keys()].filter((c) => cand(r * n + c)));
  const colLeft = cols.slice();
  const capBelow = (r0: number, c: number) => { let k = 0; for (let r = r0; r < n; r++) if (rowCands[r].includes(c)) k++; return k; };
  let count = 0;
  let first: string | null = null;
  const placed: number[] = [];
  const goRow = (r: number, prev: number[]) => {
    if (count >= limit) return;
    if (r === n) {
      if (colLeft.some((v) => v !== 0)) return;
      if (matched(placed, treeList, n)) {
        count++;
        if (!first) { const s = Array(n * n).fill("."); for (const p of placed) s[p] = "T"; first = s.join(""); }
      }
      return;
    }
    // columns that still need tents must be reachable by the rows left
    for (let c = 0; c < n; c++) if (colLeft[c] > capBelow(r, c)) return;
    const need = rows[r];
    const options = rowCands[r].filter((c) => colLeft[c] > 0 && !prev.some((p) => Math.abs(p - c) <= 1));
    const pick = (start: number, chosen: number[]) => {
      if (count >= limit) return;
      if (chosen.length === need) {
        for (const c of chosen) { colLeft[c]--; placed.push(r * n + c); }
        goRow(r + 1, chosen);
        for (const c of chosen) { colLeft[c]++; placed.pop(); }
        return;
      }
      for (let i = start; i < options.length; i++) {
        const c = options[i];
        if (chosen.length && c - chosen[chosen.length - 1] <= 1) continue;
        pick(i + 1, [...chosen, c]);
      }
    };
    pick(0, []);
  };
  goRow(0, []);
  return { count, first };
}

/** Make one puzzle: scatter tents so none touch, give each a tree beside it, keep it if the clues allow only one answer. */
export function tryTents(r: () => number, n: number, tentsWanted: number): TentsPuzzle | null {
  const tents: number[] = [];
  const touches = (i: number, j: number) => Math.abs(Math.floor(i / n) - Math.floor(j / n)) <= 1 && Math.abs((i % n) - (j % n)) <= 1;
  for (const i of shuffle([...Array(n * n).keys()], r)) {
    if (tents.length >= tentsWanted) break;
    if (!tents.some((t) => touches(t, i))) tents.push(i);
  }
  if (tents.length < tentsWanted) return null;
  const trees = new Set<number>();
  for (const t of shuffle(tents, r)) {
    const rr = Math.floor(t / n), cc = t % n;
    const free = ORTH.map(([dy, dx]) => [rr + dy, cc + dx] as const)
      .filter(([y, x]) => y >= 0 && x >= 0 && y < n && x < n)
      .map(([y, x]) => y * n + x)
      .filter((k) => !tents.includes(k) && !trees.has(k));
    if (!free.length) return null;
    trees.add(free[Math.floor(r() * free.length)]);
  }
  const treeStr = Array.from({ length: n * n }, (_, i) => (trees.has(i) ? "R" : ".")).join("");
  const solStr = Array.from({ length: n * n }, (_, i) => (tents.includes(i) ? "T" : ".")).join("");
  const { rows, cols } = tentsClues(solStr, n);
  const res = solveTents(treeStr, rows, cols, n, 2);
  if (res.count !== 1) return null;
  return { n, trees: treeStr, rows, cols, sol: solStr };
}

export function generateTents(seed: number, n: number): TentsPuzzle {
  const r = makeRng(seed);
  const want = Math.round(n * n * 0.2);
  for (let i = 0; i < 200000; i++) {
    const p = tryTents(r, n, want + (i % 3 === 0 ? 1 : 0));
    if (p) return p;
  }
  throw new Error(`no unique tents puzzle found for ${n}`);
}

/** Rule problems on the board you are building: tents that touch, tents with no tree beside them, rows or columns over their number. */
export function tentsConflicts(trees: string, marks: string, rows: number[], cols: number[], n: number): Set<number> {
  const bad = new Set<number>();
  const tents: number[] = [];
  for (let i = 0; i < marks.length; i++) if (marks[i] === "T") tents.push(i);
  for (const a of tents) {
    for (const b of tents) if (a < b && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1 && Math.abs((a % n) - (b % n)) <= 1) { bad.add(a); bad.add(b); }
    const r = Math.floor(a / n), c = a % n;
    if (!ORTH.some(([dy, dx]) => { const y = r + dy, x = c + dx; return y >= 0 && x >= 0 && y < n && x < n && trees[y * n + x] === "R"; })) bad.add(a);
  }
  for (let r = 0; r < n; r++) if (tents.filter((t) => Math.floor(t / n) === r).length > rows[r]) tents.filter((t) => Math.floor(t / n) === r).forEach((t) => bad.add(t));
  for (let c = 0; c < n; c++) if (tents.filter((t) => t % n === c).length > cols[c]) tents.filter((t) => t % n === c).forEach((t) => bad.add(t));
  return bad;
}
