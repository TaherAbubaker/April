import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Duet songs and unlocks (0041)", () => {
  let db, h, a, b, room;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const newMatch = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "du" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  /** Play a round to the end: both report the same share of the notes. */
  const play = async (id, hits, total = 100) => {
    await h.rpc(a, "du_ready", id); await h.rpc(b, "du_ready", id);
    await h.rpc(a, "du_done", id, 1000, hits, total - hits, 5, 10, total);
    await h.rpc(b, "du_done", id, 1000, hits, total - hits, 5, 10, total);
    return match(id);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await db.query(`select room_id from public.room_members limit 1`)).rows[0].room_id;
  });

  it("a new room starts with only the first song open", async () => {
    const id = await newMatch();
    const m = await match(id);
    assert.deepEqual(m.state.unlocked, [0]);
    assert.equal(m.state.song, 0);
    await rejects(h.rpc(a, "du_pick", id, 1), /song_locked/);
    await db.query(`update public.game_matches set status = 'abandoned' where id = $1`, [id]);
  });

  it("under 60% together opens nothing, but the mark is kept", async () => {
    const id = await newMatch();
    const m = await play(id, 25); // 25 + 25 of 100 + 100 = 25%
    assert.equal(m.state.ok, false);
    assert.equal(m.state.unlock, null);
    const row = (await db.query(`select best_pct, best_stars from public.duet_progress where room_id = $1 and song = 0`, [room])).rows[0];
    assert.equal(row.best_pct, 25);
    assert.equal(row.best_stars, 0);
  });

  it("60% or more opens the next song and the new match offers it", async () => {
    const id = await newMatch();
    const m = await play(id, 70);
    assert.equal(m.state.ok, true);
    assert.equal(m.state.unlock, 1);
    assert.equal(m.state.new_best, true);
    const next = await newMatch();
    const n = await match(next);
    assert.deepEqual(n.state.unlocked, [0, 1]);
    assert.equal(n.state.song, 1, "the newest open song is suggested");
    assert.equal(n.state.best["0"].stars, 1);
    await h.rpc(b, "du_pick", next, 0);
    assert.equal((await match(next)).state.song, 0);
    await db.query(`update public.game_matches set status = 'abandoned' where id = $1`, [next]);
  });

  it("the chain follows the set order, a worse replay never lowers a mark, and stars grow with the share", async () => {
    // song 1 played at 95% opens song 3 (Sunday Drive) before song 2 (Dance Floor)
    const id = await newMatch();
    const m = await play(id, 95);
    assert.equal(m.state.unlock, 3);
    const rows = Object.fromEntries((await db.query(`select song, best_stars, best_pct from public.duet_progress where room_id = $1`, [room])).rows.map((r) => [r.song, r]));
    assert.equal(rows[1].best_stars, 3);
    const again = await newMatch();
    await h.rpc(a, "du_pick", again, 1);
    const m2 = await play(again, 62);
    assert.equal(m2.state.new_best, false);
    assert.equal(m2.state.unlock, null);
    const r1 = (await db.query(`select best_pct, plays from public.duet_progress where room_id = $1 and song = 1`, [room])).rows[0];
    assert.equal(r1.best_pct, 95);
    assert.equal(r1.plays, 2);
  });

  it("the song cannot change once someone is ready, and a round is recorded only once", async () => {
    const id = await newMatch();
    await h.rpc(a, "du_ready", id);
    await rejects(h.rpc(b, "du_pick", id, 0), /too_late/);
    await h.rpc(b, "du_ready", id);
    await h.rpc(a, "du_done", id, 500, 50, 50, 1, 5, 100);
    await h.rpc(b, "du_done", id, 500, 50, 50, 1, 5, 100);
    await h.rpc(a, "du_settle", id).catch(() => {});
    const row = (await db.query(`select plays from public.duet_progress where room_id = $1 and song = $2`, [room, (await match(id)).state.song])).rows[0];
    const plays = row.plays;
    await h.rpc(a, "du_settle", id).catch(() => {});
    assert.equal((await db.query(`select plays from public.duet_progress where room_id = $1 and song = $2`, [room, (await match(id)).state.song])).rows[0].plays, plays);
  });

  it("progress is readable by the room and not writable by anyone", async () => {
    const seen = await h.as(a, async () => (await db.query(`select count(*)::int n from public.duet_progress`)).rows[0].n);
    assert.ok(seen >= 2);
    await rejects(h.as(a, async () => db.query(`insert into public.duet_progress (room_id, song) values ('${room}', 4)`)), /permission denied|row-level security/);
  });
});
