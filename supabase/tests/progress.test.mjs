import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

describe("Progress overview (0023)", () => {
  let db, h, a, b, room;
  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await db.query(`select room_id from public.room_members limit 1`)).rows[0].room_id;
  });
  const match = (game, winner, minsAgo) =>
    db.query(
      `insert into public.game_matches (room_id, game, player_a, player_b, status, winner, finished_at)
       values ($1, $2, $3, $4, 'finished', $5, now() - ($6 || ' minutes')::interval)`,
      [room, game, a, b, winner, String(minsAgo)],
    );

  it("starts empty", async () => {
    const o = await h.rpc(a, "progress_overview");
    assert.equal(o.players.length, 2);
    assert.deepEqual(o.games, []);
    assert.deepEqual(o.history, []);
    assert.equal(o.lamplight.nights, 0);
  });

  it("counts wins, draws, streaks and history from real matches", async () => {
    await match("uno", a, 60);
    await match("uno", a, 50);
    await match("xo", a, 40);
    await match("xo", b, 30);
    await match("c4", null, 20);
    await match("uno", b, 10);
    await db.query(`insert into public.game_night_xp (room_id, user_id, night, amount) values ($1, $2, current_date, 70)`, [room, a]);
    const o = await h.rpc(b, "progress_overview");
    const pa = o.players.find((p) => p.id === a);
    const pb = o.players.find((p) => p.id === b);
    assert.equal(pa.wins, 3);
    assert.equal(pb.wins, 2);
    assert.equal(pa.played, 6);
    assert.equal(pa.bestStreak, 3);
    assert.equal(pb.bestStreak, 1);
    assert.equal(Number(pa.gameXp), 70);
    assert.equal(Number(pb.gameXp), 0);
    const uno = o.games.find((g) => g.game === "uno");
    assert.equal(uno.played, 3);
    assert.equal(o.games.find((g) => g.game === "c4").draws, 1);
    assert.equal(o.history.length, 6);
    assert.equal(o.history[0].game, "uno");   // newest first
  });

  it("strangers get nothing", async () => {
    const c = await h.signup("c@t.dev", "Stranger").catch(() => null);
    if (c) await assert.rejects(h.rpc(c, "progress_overview"), /not_in_room/);
  });
});
