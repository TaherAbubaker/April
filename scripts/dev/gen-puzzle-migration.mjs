// Rewrites the seed block of supabase/migrations/0054_puzzle_nook.sql from src/features/arcade/puzzles/packs.json.
import { readFileSync, writeFileSync } from "node:fs";
const packs = JSON.parse(readFileSync(new URL("../../src/features/arcade/puzzles/packs.json", import.meta.url), "utf8"));
const q = (t) => `'${String(t).replaceAll("'", "''")}'`;
const rows = [];
for (const p of packs.tents) rows.push(`(${q(p.id)}, 'tt', ${q(p.diff)}, ${p.n}, ${q(JSON.stringify({ trees: p.trees, rows: p.rows, cols: p.cols }))}::jsonb, ${q(p.sol)})`);
for (const p of packs.sudoku) rows.push(`(${q(p.id)}, 'sd', ${q(p.diff)}, ${p.n}, ${q(JSON.stringify({ givens: p.givens }))}::jsonb, ${q(p.sol)})`);
const sql = `insert into public.pz_puzzles (id, kind, diff, n, data, sol) values\n${rows.join(",\n")}\non conflict (id) do nothing;\n`;
const f = new URL("../../supabase/migrations/0054_puzzle_nook.sql", import.meta.url);
writeFileSync(f, readFileSync(f, "utf8").replace(/-- @packs-begin[\s\S]*?-- @packs-end/, `-- @packs-begin\n${sql}-- @packs-end`));
console.log(rows.length, "puzzles seeded");
