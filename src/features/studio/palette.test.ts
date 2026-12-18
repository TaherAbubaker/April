import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { emptyPx, floodFill, isBlank, isValidPx, line, setPixel, stamp } from "./palette.ts";

describe("pixel helpers", () => {
  it("validates and edits pictures", () => {
    assert.ok(isValidPx(emptyPx(16), 16));
    assert.ok(!isValidPx("z".repeat(256), 16));
    assert.ok(!isValidPx(".".repeat(255), 16));
    const p = setPixel(emptyPx(4), 4, 1, 2, "3");
    assert.equal(p[9], "3");
    assert.equal(setPixel(p, 4, 9, 9, "1"), p);
  });
  it("stamps a brush without leaving the canvas", () => {
    const p = stamp(emptyPx(4), 4, 0, 0, 3, "2");
    assert.equal(p.split("2").length - 1, 4); // only the in-bounds cells of a 3x3 brush centred on a corner cell
    assert.equal(stamp(emptyPx(4), 4, 2, 2, 1, "2").split("2").length - 1, 1);
  });
  it("draws a gap-free line", () => {
    const pts = line(0, 0, 5, 2);
    assert.deepEqual(pts[0], [0, 0]);
    assert.deepEqual(pts.at(-1), [5, 2]);
    for (let i = 1; i < pts.length; i++) assert.ok(Math.abs(pts[i][0] - pts[i - 1][0]) <= 1 && Math.abs(pts[i][1] - pts[i - 1][1]) <= 1);
  });
  it("fills only the connected region", () => {
    // 3x3: a wall of 1s down the middle column
    const px = "." + "1" + "." + "." + "1" + "." + "." + "1" + ".";
    const out = floodFill(px, 3, 0, 0, "2");
    assert.equal(out, "2" + "1" + "." + "2" + "1" + "." + "2" + "1" + ".");
    assert.equal(floodFill(px, 3, 0, 0, "."), px);
    assert.ok(isBlank(emptyPx(3)) && !isBlank(out));
  });
});
