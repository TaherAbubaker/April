import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { achievements, EMPTY_OVERVIEW, playerLevel, rivalry, type Overview } from "./overview.ts";

const o: Overview = {
  players: [
    { id: "a", name: "Taher", gameXp: 320, played: 12, wins: 7, bestStreak: 3 },
    { id: "b", name: "Dua", gameXp: 90, played: 12, wins: 4, bestStreak: 2 },
  ],
  games: [
    { game: "uno", played: 8, draws: 0, wins: { a: 5, b: 3 } },
    { game: "xo", played: 4, draws: 1, wins: { a: 2, b: 1 } },
  ],
  history: [],
  lamplight: { nights: 2, cards: 11 },
};

describe("progress overview", () => {
  it("levels follow the room curve", () => {
    assert.equal(playerLevel(0).level, 1);
    assert.equal(playerLevel(100).level, 2);
    assert.deepEqual(playerLevel(150), { level: 2, into: 50, span: 200 });
  });
  it("rivalry picks the leader and the favourite game", () => {
    const r = rivalry(o);
    assert.equal(r.leaderId, "a");
    assert.equal(r.lead, 3);
    assert.equal(r.total, 12);
    assert.equal(r.draws, 1);
    assert.equal(r.favourite?.game, "uno");
  });
  it("a tie has no leader", () => {
    const t = { ...o, players: [o.players[0], { ...o.players[1], wins: 7 }] };
    assert.equal(rivalry(t).leaderId, null);
  });
  it("achievements come only from real data", () => {
    const empty = achievements(EMPTY_OVERVIEW);
    assert.ok(empty.every((a) => !a.done && a.progress === 0));
    const a = Object.fromEntries(achievements(o).map((x) => [x.key, x]));
    assert.ok(a["first-game"].done && a["ten-games"].done && !a["fifty-games"].done);
    assert.ok(a["streak-3"].done && !a["streak-5"].done);
    assert.ok(a["both-win"].done && a["draw"].done && a["lamp-1"].done && !a["lamp-5"].done);
    assert.ok(a["lamp-5"].progress > 0.39 && a["lamp-5"].progress < 0.41);
  });
});
