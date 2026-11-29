import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brushCells, formatPoints, lineCells, parsePoints } from "./canvas.ts";

describe("canvas helpers", () => {
  it("draws a gap-free line", () => {
    const l = lineCells({ x: 0, y: 0 }, { x: 5, y: 2 });
    assert.deepEqual(l[0], { x: 0, y: 0 });
    assert.deepEqual(l[l.length - 1], { x: 5, y: 2 });
    for (let i = 1; i < l.length; i++) assert.ok(Math.abs(l[i].x - l[i - 1].x) <= 1 && Math.abs(l[i].y - l[i - 1].y) <= 1);
    assert.equal(lineCells({ x: 3, y: 3 }, { x: 3, y: 3 }).length, 1);
  });
  it("round trips points and ignores junk", () => {
    const c = [{ x: 1, y: 2 }, { x: 10, y: 11 }];
    assert.deepEqual(parsePoints(formatPoints(c)), c);
    assert.deepEqual(parsePoints("a.b;4.5"), [{ x: 4, y: 5 }]);
  });
  it("brushes stay inside the grid", () => {
    assert.equal(brushCells({ x: 0, y: 0 }, 1, 10, 10).length, 1);
    assert.ok(brushCells({ x: 0, y: 0 }, 3, 10, 10).every((c) => c.x >= 0 && c.y >= 0));
    assert.ok(brushCells({ x: 5, y: 5 }, 2, 10, 10).length === 9);
  });
});
