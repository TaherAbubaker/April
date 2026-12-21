import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OBJECTS, PAL, objectName } from "./little-things.ts";

test("every object is an 8 x 8 picture made only of known colours", () => {
  assert.equal(OBJECTS.length, 30);
  assert.equal(new Set(OBJECTS.map((o) => o.key)).size, 30);
  for (const o of OBJECTS) {
    assert.equal(o.rows.length, 8, o.key);
    for (const r of o.rows) {
      assert.equal(r.length, 8, `${o.key}: ${r}`);
      for (const ch of r) assert.ok(ch === "." || PAL[ch], `${o.key} uses ${ch}`);
    }
    assert.ok(o.rows.join("").replace(/\./g, "").length >= 12, `${o.key} is not empty`);
  }
});

test("the database and the app agree on the thirty objects", () => {
  const sql = readFileSync(new URL("../../../supabase/migrations/0045_little_things.sql", import.meta.url), "utf8");
  const m = /select array\[([^\]]+)\] \$\$/.exec(sql);
  assert.ok(m);
  const keys = m[1].split(",").map((s) => s.trim().replace(/'/g, ""));
  assert.deepEqual(keys, OBJECTS.map((o) => o.key));
});

test("names are friendly and unknown objects do not crash", () => {
  assert.equal(objectName("teacup"), "Tea cup");
  assert.equal(objectName("zzz"), "A little thing");
});
