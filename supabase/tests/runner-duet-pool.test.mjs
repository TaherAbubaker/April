import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Runner, Duet, Pool (0028)", () => {
  let db, h, a, b;
  const newMatch = async (game) => {
    await h.rpc(a, "request_send", "game_invite", { game });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const setState = (id, patch) => db.query(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);
  const close = (id) => db.query(`update public.game_matches set status = 'abandoned' where id = $1`, [id]);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Runner", () => {
    it("starts when both are ready, with a seed", async () => {
      const id = await newMatch("rn");
      let m = await match(id);
      assert.equal(m.state.phase, "ready");
      assert.ok(m.state.seed > 0);
      await h.rpc(a, "rn_ready", id);
      assert.equal((await match(id)).state.phase, "ready");
      await h.rpc(b, "rn_ready", id);
      m = await match(id);
      assert.equal(m.state.phase, "run");
      assert.ok(m.state.start_at > Date.now() / 1000);
    });
    it("reports are clamped, the higher score wins, and a stale partner is settled", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'rn' and status = 'active'`)).rows[0].id;
      await setState(id, { start_at: Date.now() / 1000 - 30 });
      await h.rpc(a, "rn_report", id, 99999, 1, 3, 500);
      let m = await match(id);
      assert.ok(m.state.live[a].d <= 32 * 40, "distance clamped to what is possible");
      await h.rpc(b, "rn_report", id, 200, 1, 3, 2);
      await h.rpc(a, "rn_done", id, 600, 20);
      m = await match(id);
      assert.equal(m.status, "active");
      assert.equal(m.state.done[a].score, 800);
      await h.rpc(a, "rn_settle", id);
      assert.equal((await match(id)).status, "active", "partner is not stale yet");
      await h.rpc(b, "rn_done", id, 300, 5);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, a);
    });
    it("a silent partner is settled from their last report", async () => {
      const id = await newMatch("rn");
      await h.rpc(a, "rn_ready", id); await h.rpc(b, "rn_ready", id);
      await setState(id, { start_at: Date.now() / 1000 - 60, live: { [b]: { d: 900, c: 10, at: Date.now() / 1000 - 30 } } });
      await h.rpc(a, "rn_done", id, 400, 4);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, b);
    });
  });

  describe("Duet", () => {
    it("co-op: 60% of the notes together is a win", async () => {
      const id = await newMatch("du");
      const m0 = await match(id);
      assert.ok([0, 1, 2].includes(m0.state.song));
      await h.rpc(a, "du_ready", id); await h.rpc(b, "du_ready", id);
      await h.rpc(a, "du_report", id, 1200, 5, 12, 1);
      await h.rpc(a, "du_done", id, 9000, 40, 10, 12, 20, 50);
      assert.equal((await match(id)).status, "active");
      await h.rpc(b, "du_done", id, 8000, 30, 20, 8, 10, 50);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, true);
      assert.equal(m.winner, null);
    });
    it("too few notes is a miss", async () => {
      const id = await newMatch("du");
      await h.rpc(a, "du_ready", id); await h.rpc(b, "du_ready", id);
      await h.rpc(a, "du_done", id, 1000, 10, 40, 2, 3, 50);
      await h.rpc(b, "du_done", id, 1000, 20, 30, 2, 3, 50);
      assert.equal((await match(id)).state.ok, false);
    });
  });

  describe("Pool", () => {
    it("racks 16 balls with the 8 in the middle", async () => {
      const id = await newMatch("pl");
      const m = await match(id);
      assert.equal(Object.keys(m.state.balls).length, 16);
      assert.ok(m.state.balls["8"][0] > 560);
      assert.ok(m.turn);
    });
    it("only the shooter can shoot, and the result has to make sense", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'pl' and status = 'active'`)).rows[0].id;
      const m = await match(id);
      const p = m.turn, q = p === a ? b : a;
      const bl = m.state.balls;
      await rejects(h.rpc(q, "pl_shoot", id, 500, 0, bl, 1), /not_your_turn/);
      await rejects(h.rpc(p, "pl_shoot", id, 0, 0, bl, 1), /bad_shot/);
      await rejects(h.rpc(p, "pl_shoot", id, 500, 0, { ...bl, "99": [1, 1] }, 1), /bad_shot/);
      await rejects(h.rpc(p, "pl_shoot", id, 500, 0, { ...bl, "1": [5000, 5] }, 1), /bad_shot/);
    });
    it("a quiet shot passes the turn; a scratch gives ball in hand", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'pl' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const p = m.turn, q = p === a ? b : a;
      await h.rpc(p, "pl_shoot", id, 500, 0, { ...m.state.balls, "0": [300, 210] }, 3);
      m = await match(id);
      assert.equal(m.turn, q);
      assert.equal(m.state.shots, 1);
      const { "0": _c, ...noCue } = m.state.balls;
      await h.rpc(q, "pl_shoot", id, 400, 0, noCue, 2);
      m = await match(id);
      assert.equal(m.turn, p);
      assert.equal(m.state.inhand, true);
      assert.equal(m.state.last.reason, "scratch");
      await rejects(h.rpc(p, "pl_shoot", id, 400, 0, m.state.balls, 2), /place_cue/);
      await rejects(h.rpc(p, "pl_shoot", id, 400, 0, m.state.balls, 2, [m.state.balls["8"][0], m.state.balls["8"][1]]), /bad_cue/);
    });
    it("potting after the break hands out groups and keeps the turn; the 8 wins only when your group is clear", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'pl' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const p = m.turn;
      await setState(id, { inhand: false, shots: 3, groups: {}, balls: { "0": [100, 100], "3": [300, 300], "10": [500, 300], "8": [600, 100] } });
      await db.query(`update public.game_matches set turn = $2 where id = $1`, [id, p]);
      await h.rpc(p, "pl_shoot", id, 300, 100, { "0": [200, 200], "10": [500, 300], "8": [600, 100] }, 3);
      m = await match(id);
      assert.equal(m.state.groups[p], "solid");
      assert.equal(m.turn, p, "potted my own ball, shoot again");
      await h.rpc(p, "pl_shoot", id, 300, 100, { "0": [200, 200], "10": [500, 300] }, 10).then(() => assert.fail("expected a loss, not an error")).catch(() => {});
      m = await match(id);
      assert.equal(m.status, "finished", "8 potted with solids cleared but first hit stripe is a foul, so they lose");
      assert.notEqual(m.winner, p);
    });
    it("potting the 8 legally wins", async () => {
      const id = await newMatch("pl");
      const m = await match(id);
      const p = m.turn, q = p === a ? b : a;
      await setState(id, { shots: 5, groups: { [p]: "solid", [q]: "stripe" }, balls: { "0": [100, 100], "8": [600, 100], "12": [500, 300] } });
      await h.rpc(p, "pl_shoot", id, 300, 0, { "0": [200, 100], "12": [500, 300] }, 8);
      const m2 = await match(id);
      assert.equal(m2.status, "finished");
      assert.equal(m2.winner, p);
    });
  });
});
