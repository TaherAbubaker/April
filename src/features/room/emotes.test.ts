import assert from "node:assert/strict";
import { test } from "node:test";
import { EMOTES, EMOTE_COLORS, EMOTE_GLYPH_SIZE, EMOTE_KEYS, glyphRects, isEmoteKey } from "./emotes.ts";

test("every emote is a 9x9 grid of known colours and matches the key list", () => {
  assert.deepEqual(EMOTES.map((e) => e.key), [...EMOTE_KEYS]);
  for (const e of EMOTES) {
    assert.equal(e.glyph.length, EMOTE_GLYPH_SIZE, e.key);
    for (const row of e.glyph) {
      assert.equal(row.length, EMOTE_GLYPH_SIZE, `${e.key}: ${row}`);
      for (const ch of row) assert.ok(ch === "." || EMOTE_COLORS[ch], `${e.key}: ${ch}`);
    }
  }
});

test("glyphRects merges runs and skips empty pixels", () => {
  const rects = glyphRects(["..rr.b..."]);
  assert.deepEqual(rects, [
    { x: 2, y: 0, w: 2, color: EMOTE_COLORS.r },
    { x: 5, y: 0, w: 1, color: EMOTE_COLORS.b },
  ]);
  assert.equal(isEmoteKey("heart"), true);
  assert.equal(isEmoteKey("skull"), false);
});

test("the keys match the database function", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync(new URL("../../../supabase/migrations/0019_emote_bubbles.sql", import.meta.url), "utf8");
  for (const k of EMOTE_KEYS) assert.ok(sql.includes(`'${k}'`), k);
});
