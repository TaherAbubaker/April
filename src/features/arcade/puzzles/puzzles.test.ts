import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { solveSudoku, sudokuConflicts, type SudokuSize } from "./sudoku.ts";
import { solveTents, tentsClues, tentsConflicts } from "./tents.ts";
import { makeRng } from "./rng.ts";

const packs = JSON.parse(readFileSync(new URL("./packs.json", import.meta.url), "utf8")) as {
  tents: { id: string; diff: string; n: number; trees: string; rows: number[]; cols: number[]; sol: string }[];
  sudoku: { id: string; diff: string; n: SudokuSize; givens: string; sol: string }[];
};

test("puzzle ids are unique", () => {
  const ids = [...packs.tents, ...packs.sudoku].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every Sudoku has exactly one answer and the stored answer is it", () => {
  assert.ok(packs.sudoku.length >= 60);
  for (const p of packs.sudoku) {
    const s = solveSudoku(p.givens, p.n, 2);
    assert.equal(s.count, 1, p.id);
    assert.equal(s.first, p.sol, p.id);
    assert.equal(sudokuConflicts(p.sol, p.n).size, 0, p.id);
    for (let i = 0; i < p.givens.length; i++) if (p.givens[i] !== ".") assert.equal(p.givens[i], p.sol[i]);
  }
});

test("every Tents puzzle has exactly one answer and the clues match it", () => {
  assert.ok(packs.tents.length >= 60);
  for (const p of packs.tents) {
    const s = solveTents(p.trees, p.rows, p.cols, p.n, 2);
    assert.equal(s.count, 1, p.id);
    assert.equal(s.first, p.sol, p.id);
    assert.deepEqual(tentsClues(p.sol, p.n), { rows: p.rows, cols: p.cols });
    assert.equal(tentsConflicts(p.trees, p.sol, p.rows, p.cols, p.n).size, 0, p.id);
    assert.equal(p.sol.split("T").length - 1, p.trees.split("R").length - 1);
  }
});

test("the Tents solver agrees with brute force on small boards", () => {
  const ORTH = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  const r = makeRng(5);
  for (let round = 0; round < 40; round++) {
    const n = 4;
    const trees = Array.from({ length: n * n }, () => (r() < 0.3 ? "R" : ".")).join("");
    const k = trees.split("R").length - 1;
    if (k === 0 || k > 5) continue;
    // brute force: all tent sets of size k on non-tree cells, no touching, each with its own tree (matching by trying permutations)
    const cells = [...Array(n * n).keys()].filter((i) => trees[i] !== "R");
    const treeIdx = [...Array(n * n).keys()].filter((i) => trees[i] === "R");
    const results = new Set<string>();
    const choose = (start: number, picked: number[]) => {
      if (picked.length === k) {
        for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) if (Math.abs(Math.floor(picked[a] / n) - Math.floor(picked[b] / n)) <= 1 && Math.abs((picked[a] % n) - (picked[b] % n)) <= 1) return;
        const adj = (t: number, tr: number) => ORTH.some(([dy, dx]) => Math.floor(t / n) + dy === Math.floor(tr / n) && (t % n) + dx === tr % n);
        const used = Array(k).fill(false);
        const match = (i: number): boolean => i === k || treeIdx.some((tr, j) => !used[j] && adj(picked[i], tr) && ((used[j] = true), match(i + 1) || ((used[j] = false), false)));
        if (match(0)) { const s = Array(n * n).fill("."); picked.forEach((p) => (s[p] = "T")); results.add(s.join("")); }
        return;
      }
      for (let i = start; i < cells.length; i++) choose(i + 1, [...picked, cells[i]]);
    };
    choose(0, []);
    for (const sol of results) {
      const { rows, cols } = tentsClues(sol, n);
      const got = solveTents(trees, rows, cols, n, 1000).count;
      const same = [...results].filter((s) => { const c = tentsClues(s, n); return c.rows.join() === rows.join() && c.cols.join() === cols.join(); }).length;
      assert.equal(got, same);
    }
  }
});
