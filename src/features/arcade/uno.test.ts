import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canPlayCard, describeCard, parseCard, sortHand } from "./uno.ts";

describe("uno cards", () => {
  it("parses cards", () => {
    assert.deepEqual(parseCard("g7"), { card: "g7", color: "g", kind: "number", value: 7 });
    assert.equal(parseCard("rs").kind, "skip");
    assert.equal(parseCard("bv").kind, "reverse");
    assert.equal(parseCard("yd").kind, "draw2");
    assert.equal(parseCard("w").kind, "wild");
    assert.equal(parseCard("f").kind, "wild4");
  });
  it("plays on colour, number or wild", () => {
    assert.equal(canPlayCard("r2", "r5", "r", 0), true);
    assert.equal(canPlayCard("g5", "r5", "r", 0), true);
    assert.equal(canPlayCard("g2", "r5", "r", 0), false);
    assert.equal(canPlayCard("w", "r5", "r", 0), true);
    assert.equal(canPlayCard("gs", "rs", "r", 0), true); // same action on another colour
  });
  it("after a wild only the chosen colour matches", () => {
    assert.equal(canPlayCard("y5", "w", "y", 0), true);
    assert.equal(canPlayCard("r5", "w", "y", 0), false);
  });
  it("a pending penalty only accepts draw cards of any colour", () => {
    assert.equal(canPlayCard("gd", "rd", "r", 2), true);
    assert.equal(canPlayCard("f", "rd", "r", 2), true);
    assert.equal(canPlayCard("r7", "rd", "r", 2), false);
    assert.equal(canPlayCard("w", "rd", "r", 2), false);
  });
  it("sorts a hand by colour, then number, wilds last", () => {
    assert.deepEqual(sortHand(["w", "b2", "r9", "rs", "r1", "f", "g0"]), ["r1", "r9", "rs", "g0", "b2", "f", "w"]);
  });
  it("describes cards", () => {
    assert.equal(describeCard("r5"), "Red 5");
    assert.equal(describeCard("f", "g"), "Wild draw four (Green)");
    assert.equal(describeCard("w"), "Wild");
  });
});
