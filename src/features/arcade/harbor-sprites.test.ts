import test from "node:test";
import assert from "node:assert/strict";
import { SHIP_H, SHIP_PALETTE, SHIP_SPRITES, SHIP_W } from "./harbor-sprites.ts";

test("every boat is the same size and only uses known colours", () => {
  assert.equal(SHIP_SPRITES.length, 6);
  for (const [i, rows] of SHIP_SPRITES.entries()) {
    assert.equal(rows.length, SHIP_H, `boat ${i} height`);
    for (const row of rows) {
      assert.equal(row.length, SHIP_W, `boat ${i} row "${row}"`);
      for (const ch of row) assert.ok(ch === "." || SHIP_PALETTE[ch], `boat ${i} uses ${ch}`);
    }
  }
});
