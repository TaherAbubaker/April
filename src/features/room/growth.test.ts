import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fernStage, sofaTier } from "./growth.ts";

describe("room growth", () => {
  it("the fern grows with the room level", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 9, 10, 25].map(fernStage), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  });
  it("the sofa gets cosier", () => {
    assert.deepEqual([1, 2, 3, 5, 6, 12].map(sofaTier), [0, 0, 1, 1, 2, 2]);
  });
});
