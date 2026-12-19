import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { aprilNote, fxNow, simOptsFrom } from "./pool-mode.ts";
import type { PlState } from "./classics.ts";

const base = { balls: {}, groups: {}, inhand: false, shots: 3, first: "a", potted: {}, last: {} } as unknown as PlState;

describe("pool mode helpers", () => {
  it("Normal mode never carries April switches", () => {
    const fx = fxNow({ ...base, mode: "normal", bomb: 5, streak: { a: 4 } }, "a", "ghost", 0.2, 0);
    assert.equal(fx.use, null);
    assert.equal(fx.pb, 0);
    assert.equal(fx.bomb, 0);
    assert.deepEqual(fx.orbs, []);
    assert.equal(fx.sx, 0.2, "spin is allowed in both modes");
  });
  it("a hot streak and the wide perk widen the pockets by the amount the server uses", () => {
    const s = { ...base, mode: "april", streak: { a: 2 }, perks: ["wide"], bomb: 4, orbs: [{ id: 1, x: 1, y: 1 }] } as PlState;
    const fx = fxNow(s, "a", "magnet", 0, 0);
    assert.equal(fx.pb, 9);
    const o = simOptsFrom(fx);
    assert.equal(o.magnet, true);
    assert.equal(o.bomb, 4);
    assert.equal(o.pocketBonus, 9);
  });
  it("the replay reads the same switches the shooter used", () => {
    const o = simOptsFrom({ use: "bouncer", sx: 0, sy: -0.5, pb: 0, bomb: 0, orbs: [], got: [], burst: 0 });
    assert.equal(o.bouncy, true);
    assert.deepEqual(o.spin, [0, -0.5]);
  });
  it("the note says what happened", () => {
    const s = { ...base, mode: "april", last: { kind: "shot", by: "a", gain: ["freeze"], streak: 3, fx: { use: "ghost", burst: 4 } } } as unknown as PlState;
    const n = aprilNote(s, () => "Taher")!;
    assert.match(n, /used Ghost shot/);
    assert.match(n, /bomb went off/);
    assert.match(n, /picked up Freeze/);
    assert.match(n, /3-ball streak/);
  });
});
