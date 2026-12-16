import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { asMood, daysLeft, memoryHeadline, memoryTitle, niceDate, stampText } from "./types.ts";

const game = (snapshot: object) => ({ kind: "game" as const, title: null, snapshot });

describe("memory helpers", () => {
  it("names a memory by its game or its own title", () => {
    assert.equal(memoryTitle(game({ game: "hl" })), "Harbor Lights");
    assert.equal(memoryTitle({ kind: "note", title: "First call", snapshot: {} }), "First call");
  });

  it("writes the headline from the viewer's side", () => {
    const players = [{ id: "a", name: "Taher" }, { id: "b", name: "Dua" }];
    assert.equal(memoryHeadline(game({ winner: "a", players }), "a"), "You won");
    assert.equal(memoryHeadline(game({ winner: "b", players }), "a"), "Dua won");
    assert.equal(memoryHeadline(game({ winner: null, players }), "a"), "A draw");
    assert.equal(memoryHeadline(game({ coop: true, ok: true }), "a"), "You did it together");
    assert.equal(memoryHeadline(game({ coop: true, ok: false }), "a"), "Not this time, but together");
    assert.equal(memoryHeadline({ kind: "note", snapshot: {} }, "a"), null);
  });

  it("counts the recovery days down to zero and no further", () => {
    const now = Date.parse("2026-12-16T12:00:00Z");
    assert.equal(daysLeft("2026-12-16T11:00:00Z", now), 30);
    assert.equal(daysLeft("2026-12-01T12:00:00Z", now), 15);
    assert.equal(daysLeft("2026-10-01T12:00:00Z", now), 0);
  });

  it("knows its stamps and moods, and is gentle with unknown ones", () => {
    assert.equal(stampText("first"), "FIRST!");
    assert.equal(stampText("mystery"), "Kept");
    assert.equal(asMood("heart"), "heart");
    assert.equal(asMood("angry"), null);
  });

  it("formats dates without drifting across time zones", () => {
    assert.equal(niceDate("2026-01-05T23:30:00Z"), "5 Jan 2026");
  });
});
