import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chapters, describe as say, seasonOf, tidy, todayInApril, type TimelineEvent } from "./timeline.ts";

const ev = (kind: TimelineEvent["kind"], at: string, data = {}): TimelineEvent => ({ kind, at, data, ref: null });

describe("timeline", () => {
  it("puts months in northern seasons, with December starting that winter", () => {
    assert.equal(seasonOf("2026-12-15T10:00:00Z").label, "Winter 2026–27");
    assert.equal(seasonOf("2027-01-15T10:00:00Z").label, "Winter 2026–27");
    assert.equal(seasonOf("2027-02-28T23:00:00Z").key, "2026-w");
    assert.equal(seasonOf("2026-03-01T00:00:00Z").label, "Spring 2026");
    assert.equal(seasonOf("2026-06-30T00:00:00Z").label, "Summer 2026");
    assert.equal(seasonOf("2026-11-30T00:00:00Z").label, "Autumn 2026");
  });

  it("groups newest-first events into season chapters", () => {
    const c = chapters([ev("memory", "2026-12-10T00:00:00Z"), ev("night", "2026-11-20T00:00:00Z"), ev("night", "2026-10-01T00:00:00Z"), ev("room", "2026-03-02T00:00:00Z")]);
    assert.deepEqual(c.map((x) => [x.label, x.events.length]), [["Winter 2026–27", 1], ["Autumn 2026", 2], ["Spring 2026", 1]]);
  });

  it("describes entries in plain words", () => {
    const names = { a: "Taher", b: "Dua" };
    assert.equal(say(ev("first_game", "2026-03-01T00:00:00Z", { game: "hl" }), names).title, "First time playing Harbor Lights");
    const night = say(ev("night", "2026-03-01T00:00:00Z", { count: 4, games: ["xo", "c4"], wins: { a: 2, b: 1 } }), names);
    assert.equal(night.title, "Game night, 4 games");
    assert.match(night.detail ?? "", /Wins: Taher 2, Dua 1/);
    assert.equal(say(ev("trophy", "2026-03-01T00:00:00Z", { key: "first-game" }), names).title, "Trophy: First game");
    assert.equal(say(ev("trophy", "2026-03-01T00:00:00Z", { key: "mystery" }), names).title, "Trophy: something special");
    assert.equal(say(ev("memory", "2026-03-01T00:00:00Z", { kind: "note", title: "Picnic" }), names).title, "Kept: Picnic");
  });

  it("does not say a lone first game twice", () => {
    const events = [ev("night", "2026-03-01T20:00:00Z", { count: 1 }), ev("first_game", "2026-03-01T20:00:00Z", { game: "xo" }), ev("night", "2026-03-02T20:00:00Z", { count: 1 }), ev("night", "2026-03-01T22:00:00Z", { count: 3 })];
    assert.deepEqual(tidy(events).map((e) => [e.kind, e.at.slice(0, 10)]), [["first_game", "2026-03-01"], ["night", "2026-03-02"], ["night", "2026-03-01"]]);
  });

  it("celebrates monthly anniversaries and 'a year ago'", () => {
    const events = [ev("memory", "2025-12-16T10:00:00Z", { kind: "note", title: "Our first call" }), ev("room", "2025-05-16T10:00:00Z")];
    const card = todayInApril(events, "2026-12-16T09:00:00Z", {});
    assert.deepEqual(card?.lines, ["19 months since April began", "A year ago: Kept: Our first call"]);
    assert.equal(todayInApril(events, "2026-12-17T09:00:00Z", {}), null);
    assert.deepEqual(todayInApril([ev("room", "2025-12-16T00:00:00Z")], "2026-12-16T00:00:00Z", {})?.lines, ["1 year since April began"]);
  });

  it("handles anniversaries that fall on a day short months do not have", () => {
    const card = todayInApril([ev("room", "2026-01-31T00:00:00Z")], "2026-02-28T12:00:00Z", {});
    assert.deepEqual(card?.lines, ["1 month since April began"]);
  });
});
