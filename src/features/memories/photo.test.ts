import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fitWithin, MAX_PICK_BYTES, photoPaths, pickProblem } from "./photo.ts";

describe("photo rules", () => {
  it("fits a picture inside the edge without enlarging", () => {
    assert.deepEqual(fitWithin(4000, 3000, 2000), { width: 2000, height: 1500 });
    assert.deepEqual(fitWithin(3000, 4000, 480), { width: 360, height: 480 });
    assert.deepEqual(fitWithin(800, 600, 2000), { width: 800, height: 600 });
    assert.deepEqual(fitWithin(1, 5000, 480), { width: 1, height: 480 });
  });

  it("turns away files that are too big or not pictures", () => {
    assert.equal(pickProblem({ size: 1000, type: "image/jpeg" }), null);
    assert.equal(pickProblem({ size: 1000, type: "image/heic" }), null);
    assert.match(pickProblem({ size: MAX_PICK_BYTES + 1, type: "image/png" }) ?? "", /8 MB/);
    assert.match(pickProblem({ size: 10, type: "application/pdf" }) ?? "", /picture/);
  });

  it("builds the two paths inside the memory's folder", () => {
    assert.deepEqual(photoPaths("r", "m", "x"), { path: "r/m/x.jpg", thumb: "r/m/x_t.jpg" });
  });
});
