// Rewrites the seed block of supabase/migrations/0050_dungeon_tales.sql from the story JSON files.
// Run after editing a story *before* the migration is applied. Later story batches go in new migrations
// (node scripts/dev/gen-dungeon-migration.mjs --upsert <file>) so applied migrations are never edited.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const dir = new URL("../../src/features/arcade/dungeon/stories/", import.meta.url);
const order = ["karrow-deep", "ash-pass", "marrow-ship", "clockwork-orchard", "hollow-crown", "winter-hall", "night-market", "sunken-bell", "glass-mountain", "emberfall"];
const keys = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5))
  .sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99 || a.localeCompare(b));
const args = process.argv.slice(2);
const only = args[0] === "--upsert" ? args.slice(2) : null;
let sql = "";
keys.filter((k) => !only || only.includes(k)).forEach((k) => {
  const st = JSON.parse(readFileSync(new URL(`${k}.json`, dir), "utf8"));
  const i = Math.max(0, order.indexOf(k));
  const json = JSON.stringify(st);
  if (json.includes("$j$")) throw new Error("bad json");
  const sort = order.indexOf(k) >= 0 ? order.indexOf(k) : 100 + keys.indexOf(k);
  const q = (t) => `'${t.replaceAll("'", "''")}'`;
  sql += `insert into public.dg_stories (key, title, blurb, minutes, sort, data) values (${q(st.key)}, ${q(st.title)}, ${q(st.blurb)}, ${st.minutes}, ${sort}, $j$${json}$j$::jsonb)\n  on conflict (key) do update set title = excluded.title, blurb = excluded.blurb, minutes = excluded.minutes, sort = excluded.sort, data = excluded.data;\n`;
});
if (only) { writeFileSync(args[1], sql); process.exit(0); }
const f = new URL("../../supabase/migrations/0050_dungeon_tales.sql", import.meta.url);
const src = readFileSync(f, "utf8");
writeFileSync(f, src.replace(/-- @stories-begin[\s\S]*?-- @stories-end/, `-- @stories-begin\n${sql}-- @stories-end`));
