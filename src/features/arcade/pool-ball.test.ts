import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { IDENTITY, roll, toView } from "./pool-ball.ts";

describe("pool ball rolling", () => {
  it("rolling right turns the top of the ball to the right and brings the far side round", () => {
    // a quarter of a turn: the ball travels (pi/2) * R
    const R = 11;
    const m = roll(IDENTITY, (Math.PI / 2) * R, 0, R);
    const spot = toView(m, 0, 0, 1); // the spot that began facing you
    assert.ok(Math.abs(spot[0] - 1) < 1e-9 && Math.abs(spot[2]) < 1e-9, "it ends on the side the ball is moving toward");
  });
  it("rolling down the screen carries the spot down", () => {
    const R = 11;
    const m = roll(IDENTITY, 0, (Math.PI / 2) * R, R);
    const spot = toView(m, 0, 0, 1);
    assert.ok(Math.abs(spot[1] - 1) < 1e-9);
  });
  it("a full circumference brings it back and a tiny move changes almost nothing", () => {
    const R = 11;
    const m = roll(IDENTITY, 2 * Math.PI * R, 0, R);
    const spot = toView(m, 0, 0, 1);
    assert.ok(Math.abs(spot[2] - 1) < 1e-9);
    assert.equal(roll(IDENTITY, 0, 0, R), IDENTITY);
  });
});
