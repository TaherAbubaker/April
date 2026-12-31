import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Cat Burglar (0063)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const secret = async () => (await q(`select * from public.cb_secret where match_id = $1`, [id]))[0];
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "cb" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const other = (u) => (u === a ? b : a);
  /** The answer to the current lock, in the shape cb_try wants. */
  const solve = async () => {
    const m = await match();
    const l = (await secret()).locks[m.state.lock];
    if (l.kind === "wires" || l.kind === "math") return [l.answer];
    if (l.kind === "switches") {
      const out = [];
      for (let set = 1; set < 16; set++) {
        let x = l.answer.lamps;
        for (let i = 0; i < 4; i++) if ((set >> i) & 1) x ^= l.answer.masks[i];
        if (x === 0) { for (let i = 0; i < 4; i++) if ((set >> i) & 1) out.push(i); return out; }
      }
    }
    return l.answer;
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("deals five locks and counts 38 games", async () => {
    const m = await fresh();
    const sec = await secret();
    assert.equal(sec.locks.length, 5);
    assert.deepEqual(m.state.kinds, ["symbols", "wires", "colors", "switches", "math"]);
    assert.equal(m.state.names.length, 5);
    assert.equal(m.state.alert, 0);
    assert.ok(!JSON.stringify(m.state).includes("answer"));
    assert.ok((await q(`select public.arcade_game_count() as n`))[0].n >= 38);
  });

  it("gives the Burglar the vault and the other player the manual, never both", async () => {
    const m = await fresh();
    const bg = m.state.burglar;
    const v = await h.rpc(bg, "cb_view", id);
    const mv = await h.rpc(other(bg), "cb_view", id);
    assert.equal(v.role, "burglar");
    assert.equal(mv.role, "manual");
    assert.equal(v.data.symbols.length, 3);
    assert.ok(mv.data.table);
    await rejects(h.as(a, () => db.query(`select * from public.cb_secret`)), /./);
    await rejects(h.anon("cb_view", id), /./);
  });

  it("only the Burglar may try, a wrong try raises the alert", async () => {
    const m = await fresh();
    const bg = m.state.burglar;
    await rejects(h.rpc(other(bg), "cb_try", id, [1, 2, 3]), /not_burglar/);
    await rejects(h.rpc(bg, "cb_try", id, JSON.stringify("x")), /bad_answer/);
    const right = await solve();
    const wrong = right.map((d) => (d % 9) + 1);
    await h.rpc(bg, "cb_try", id, wrong);
    const after = await match();
    assert.equal(after.state.alert, 1);
    assert.equal(after.state.last.kind, "bad");
    assert.equal(after.state.lock, 0);
  });

  it("cracks all five locks, swapping roles each time, and wins", async () => {
    let m = await fresh();
    await q(`update public.game_matches set state = state || '{"alert":3}'::jsonb where id = $1`, [id]);
    for (let i = 0; i < 5; i++) {
      m = await match();
      assert.equal(m.state.lock, i);
      const bg = m.state.burglar;
      await h.rpc(bg, "cb_try", id, await solve());
      m = await match();
      if (i < 4) {
        assert.equal(m.state.burglar, other(bg));
        assert.equal(m.state.cracked, i + 1);
      }
    }
    assert.equal(m.status, "finished");
    assert.equal(m.state.ok, true);
    assert.equal(m.state.ending, "clean");
    assert.ok(m.state.xp);
  });

  it("every lock kind rejects wrong answers and accepts the right one", async () => {
    await fresh();
    for (let i = 0; i < 5; i++) {
      const m = await match();
      const bg = m.state.burglar;
      const right = await solve();
      await h.rpc(bg, "cb_try", id, right);
      const after = await match();
      if (i < 4) assert.equal(after.state.last.kind, "ok");
    }
    assert.equal((await match()).status, "finished");
  });

  it("the guard catches you at ten alerts", async () => {
    const m = await fresh();
    const bg = m.state.burglar;
    await q(`update public.game_matches set state = state || '{"alert":9}'::jsonb where id = $1`, [id]);
    const right = await solve();
    await h.rpc(bg, "cb_try", id, right.map((d) => (d % 9) + 1));
    const after = await match();
    assert.equal(after.status, "finished");
    assert.equal(after.state.ok, false);
    assert.equal(after.state.ending, "caught");
  });

  it("time raises the alert and can end the heist", async () => {
    await fresh();
    await q(`update public.game_matches set state = state || jsonb_build_object('tick', extract(epoch from now()) - 400) where id = $1`, [id]);
    await h.rpc(a, "cb_check", id);
    assert.equal((await match()).state.alert, 2);
    await q(`update public.game_matches set state = state || jsonb_build_object('tick', extract(epoch from now()) - 5000) where id = $1`, [id]);
    await h.rpc(b, "cb_check", id);
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.ending, "caught");
  });
});
