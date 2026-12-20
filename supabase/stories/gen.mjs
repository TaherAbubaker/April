// Builds supabase/migrations/0042_other_side_modes.sql from os-stories.mjs and os-functions.sql.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { STORIES } from "./os-stories.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const header = `-- April 0042 — The Other Side of the Story, bigger.
--
-- Every case now has NINE suspects and NINE possible reasons, so each of the three tries feels heavy. The evidence narrows it:
-- suspect i sits in group (i div 3) for the first clue and (i mod 3) for the second, so one group of each leaves exactly one suspect.
-- Each player saw one of the two groupings (three groups of three) and overheard three of the nine reasons: the true one and two
-- the partner did not hear. Five cases (three rewritten, two new). Generated from supabase/stories/ (run gen.mjs to rebuild).
--
-- Two modes, picked before the first accusation:
--   Co-op   both lock the same culprit and reason together (three tries, partial feedback), as before.
--   Rival   each accuses alone with two tries; the first right answer wins; a miss is only "not quite". Both hold the same
--           public clues but different private slices, so the question is how much you share, and whether you believe it.
--
-- Old four-suspect cases still open are closed. The story rows are replaced.

update public.game_matches set status = 'abandoned', updated_at = now() where game = 'os' and status = 'active';

`;
let sql = header;
sql += "insert into public.os_stories (id, data) values\n";
sql += STORIES.map((s) => { const { id, ...data } = s; return `(${id}, $j$\n${JSON.stringify(data, null, 1)}\n$j$::jsonb)`; }).join(",\n");
sql += "\non conflict (id) do update set data = excluded.data;\n\n";
sql += "drop function if exists public.os_pair(jsonb, integer, integer);\n\n";
sql += readFileSync(join(here, "os-functions.sql"), "utf8");
writeFileSync(join(here, "../migrations/0042_other_side_modes.sql"), sql);
console.log("wrote 0042,", sql.length, "bytes");
