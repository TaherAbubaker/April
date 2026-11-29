import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECK_SIZES, DECKS, EITHER, KNOW, LIKELY, MIDNIGHT, REMEMBER, SMALL, SOMEDAY, SPARKS, cardPrompt, pickLabel } from "./cards.ts";

describe("Lamplight cards", () => {
  it("every deck has the size the database expects", () => {
    const expected = { small: 50, midnight: 50, either: 50, someday: 30, remember: 30, sparks: 30, know: 30, likely: 30 };
    for (const d of DECKS) assert.equal(DECK_SIZES[d.key], expected[d.key], d.key);
  });
  it("a Who's More Likely pick is mirrored for the partner", () => {
    const p = cardPrompt("likely", 0);
    assert.equal(pickLabel(p, 0, true), "Me");
    assert.equal(pickLabel(p, 0, false), "You");
    assert.equal(pickLabel(cardPrompt("either", 0), 1, false), EITHER[0].b);
  });
  it("no empty or duplicate cards", () => {
    for (const list of [SMALL, MIDNIGHT, SOMEDAY, REMEMBER, SPARKS, KNOW, LIKELY, EITHER.map((c) => c.q)]) {
      assert.equal(new Set(list).size, list.length);
      for (const q of list) assert.ok(q.trim().length > 8);
    }
  });
  it("Either/Or cards carry two options", () => {
    for (const c of EITHER) assert.ok(c.a && c.b && c.a !== c.b);
    assert.equal(cardPrompt("either", 0).options?.length, 2);
    assert.equal(cardPrompt("small", 0).options, undefined);
  });
});
