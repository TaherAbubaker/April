// Builds src/features/arcade/puzzles/packs.json: pre-made Tents and Sudoku puzzles, each checked to have exactly one answer.
// Run: node --experimental-strip-types scripts/dev/gen-puzzle-packs.mjs   (then regenerate the migration seed block)
import { writeFileSync } from "node:fs";
import { generateTents } from "../../src/features/arcade/puzzles/tents.ts";
import { generateSudoku } from "../../src/features/arcade/puzzles/sudoku.ts";

const tents = [];
for (const [diff, n, count] of [["easy", 6, 24], ["medium", 8, 24], ["hard", 10, 16]]) {
  for (let i = 0; i < count; i++) {
    const p = generateTents(100000 * n + 17 * i + 3, n);
    tents.push({ id: `tt-${diff.slice(0, 2)}-${String(i + 1).padStart(2, "0")}`, diff, n, trees: p.trees, rows: p.rows, cols: p.cols, sol: p.sol });
  }
}
const sudoku = [];
for (const [diff, n, clues, count] of [["mini", 6, 16, 16], ["easy", 9, 40, 18], ["medium", 9, 32, 18], ["hard", 9, 26, 18]]) {
  for (let i = 0; i < count; i++) {
    const p = generateSudoku(900000 * n + 31 * i + clues, n, clues);
    sudoku.push({ id: `sd-${diff.slice(0, 2)}-${String(i + 1).padStart(2, "0")}`, diff, n, givens: p.givens, sol: p.sol });
  }
}
writeFileSync(new URL("../../src/features/arcade/puzzles/packs.json", import.meta.url), JSON.stringify({ tents, sudoku }));
console.log("tents", tents.length, "sudoku", sudoku.length);
