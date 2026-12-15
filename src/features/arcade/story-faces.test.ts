import assert from "node:assert/strict";
import { test } from "node:test";
import { FACES, FACE_H, FACE_W } from "./story-faces.ts";

test("every suspect face is a 12x10 grid and only uses colours it defines", () => {
  for (const [name, f] of Object.entries(FACES)) {
    assert.equal(f.rows.length, FACE_H, name);
    for (const row of f.rows) {
      assert.equal(row.length, FACE_W, `${name}: ${row}`);
      for (const ch of row) assert.ok(ch === "." || f.palette[ch], `${name} uses undefined colour ${ch}`);
    }
  }
});
