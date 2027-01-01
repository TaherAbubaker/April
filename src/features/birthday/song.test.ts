import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSongKey, loopDrift, loopPosition } from "./song.ts";

describe("Birthday Room song clock", () => {
  it("starts at zero and loops", () => {
    assert.equal(loopPosition(1000, 1000, 7.93), 0);
    assert.ok(Math.abs(loopPosition(0, 2500, 7.93) - 2.5) < 1e-9);
    assert.ok(Math.abs(loopPosition(0, 7930 + 1000, 7.93) - 1) < 1e-6);
  });
  it("never goes negative if the clock is a little behind", () => {
    assert.equal(loopPosition(5000, 4000, 7.93), 0);
    assert.equal(loopPosition(0, 1000, 0), 0);
  });
  it("measures drift across the loop point", () => {
    assert.ok(Math.abs(loopDrift(7.9, 0.1, 8) - 0.2) < 1e-9);
    assert.equal(loopDrift(3, 3, 8), 0);
  });
  it("knows its one song", () => {
    assert.ok(isSongKey("ours"));
    assert.ok(!isSongKey("happy"));
  });
});
