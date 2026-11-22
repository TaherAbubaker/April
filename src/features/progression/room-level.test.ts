import assert from "node:assert/strict";
import { test } from "node:test";
import { levelForXp, roomProgress, roomTitleForLevel, xpForLevel } from "./room-level.ts";

test("level boundaries match the SQL generated column", () => {
  const cases: Array<[number, number]> = [
    [0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [1000, 5], [4499, 9], [4500, 10], [18999, 19], [19000, 20],
  ];
  for (const [xp, level] of cases) assert.equal(levelForXp(xp), level, `xp ${xp}`);
});

test("xpForLevel is the inverse of levelForXp at every level", () => {
  for (let l = 1; l <= 60; l++) {
    assert.equal(levelForXp(xpForLevel(l)), l);
    if (l > 1) assert.equal(levelForXp(xpForLevel(l) - 1), l - 1);
  }
});

test("milestone titles", () => {
  assert.equal(roomTitleForLevel(1), "First Home");
  assert.equal(roomTitleForLevel(4), "First Home");
  assert.equal(roomTitleForLevel(5), "Getting Cozy");
  assert.equal(roomTitleForLevel(10), "Gaming Paradise");
  assert.equal(roomTitleForLevel(25), "Our Little World");
});

test("progress fraction", () => {
  const p = roomProgress(150);
  assert.equal(p.level, 2);
  assert.equal(p.into, 50);
  assert.equal(p.span, 200);
  assert.equal(p.fraction, 0.25);
});

test("negative or fractional xp never breaks", () => {
  assert.equal(levelForXp(-50), 1);
  assert.equal(levelForXp(100.9), 2);
});
