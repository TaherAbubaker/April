import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DECK_SIZES, DECKS, EITHER, MIDNIGHT, SMALL, cardPrompt } from "./cards.ts";

describe("Lamplight cards", () => {
  it("every deck has the size the database expects (30 each)", () => {
    for (const d of DECKS) assert.equal(DECK_SIZES[d.key], 30, d.key);
  });
  it("no empty or duplicate cards", () => {
    for (const list of [SMALL, MIDNIGHT, EITHER.map((c) => c.q)]) {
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
