import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("The Other Side of the Story (0032)", () => {
  let db, h, a, b, c;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const truth = async (id) => (await db.query(`select truth, picks from public.os_secrets where match_id = $1`, [id])).rows[0];
  const newMatch = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "os" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const names = (m) => m.state.suspects.map((s) => s.name);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'S')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
  });

  it("starts with public scene facts only; the truth stays in os_secrets", async () => {
    const id = await newMatch();
    const m = await match(id);
    assert.equal(m.game, "os");
    assert.equal(m.state.suspects.length, 4);
    assert.equal(m.state.motives.length, 4);
    assert.equal(m.state.evidence.length, 2);
    assert.equal(m.state.attempt, 0);
    const txt = JSON.stringify(m.state);
    assert.equal(txt.includes('"truth"'), false);
    assert.equal(txt.includes("confession"), false);
    const t = (await truth(id)).truth;
    assert.deepEqual([t.k, t.x, t.y, t.z].sort(), [0, 1, 2, 3]);
    assert.deepEqual([t.mk, t.mx, t.my, t.mz].sort(), [0, 1, 2, 3]);
  });

  it("each slice alone leaves two suspects, and together they leave exactly the culprit", async () => {
    for (let round = 0; round < 6; round++) {
      const id = await newMatch();
      const m = await match(id);
      const t = (await truth(id)).truth;
      const va = await h.rpc(t.aw === m.player_a ? a : b, "os_view", id);
      const vb = await h.rpc(t.aw === m.player_a ? b : a, "os_view", id);
      const pick = (v) => v.saw[1].replace(/^[^:]+: /, "").replace(/\.$/, "").split(" and ");
      const sa = pick(va), sb = pick(vb);
      assert.equal(sa.length, 2);
      assert.equal(sb.length, 2);
      const both = sa.filter((x) => sb.includes(x));
      assert.deepEqual(both, [names(m)[t.k]]);
      // each has two motive options, one in common: the true one
      assert.equal(va.heard.length, 2);
      assert.equal(vb.heard.length, 2);
      const ia = va.heard.map((x) => x.idx), ib = vb.heard.map((x) => x.idx);
      assert.deepEqual(ia.filter((x) => ib.includes(x)), [t.mk]);
      // the opinion is an innocent suspect
      assert.ok(!va.think.includes(names(m)[t.k]) || false);
      assert.ok(!vb.think.includes(names(m)[t.k]) || false);
    }
  });

  it("strangers cannot read a slice", async () => {
    const id = await newMatch();
    await rejects(h.rpc(c, "os_view", id), /no_such_match/);
    await rejects(h.rpc(c, "os_accuse", id, 0, 0), /no_such_match|game_over/);
  });

  it("a locked pick stays hidden until both lock; different picks unlock both and show what each chose", async () => {
    const id = await newMatch();
    await h.rpc(a, "os_accuse", id, 0, 1);
    let m = await match(id);
    assert.equal(m.state.locked[m.player_a] || m.state.locked[m.player_b], true);
    assert.equal(JSON.stringify(m.state).includes('"picks"'), false);
    await h.rpc(b, "os_accuse", id, 1, 1);
    m = await match(id);
    assert.equal(m.state.last.kind, "disagree");
    assert.deepEqual(m.state.locked, {});
    assert.equal(m.state.attempt, 0);
    assert.deepEqual((await truth(id)).picks, {});
  });

  it("unlock takes a lock back", async () => {
    const id = await newMatch();
    await h.rpc(a, "os_accuse", id, 0, 0);
    await h.rpc(a, "os_unlock", id);
    const m = await match(id);
    assert.deepEqual(m.state.locked, {});
    await h.rpc(b, "os_accuse", id, 0, 0);
    assert.equal((await match(id)).state.attempt, 0);
  });

  it("rejects out-of-range picks", async () => {
    const id = await newMatch();
    await rejects(h.rpc(a, "os_accuse", id, 4, 0), /bad_pick/);
    await rejects(h.rpc(a, "os_accuse", id, 0, -1), /bad_pick/);
  });

  it("a right culprit with the wrong motive is told so and may try again; then solving finishes with XP", async () => {
    const id = await newMatch();
    const t = (await truth(id)).truth;
    await h.rpc(a, "os_accuse", id, t.k, t.mz);
    await h.rpc(b, "os_accuse", id, t.k, t.mz);
    let m = await match(id);
    assert.equal(m.state.attempt, 1);
    assert.equal(m.status, "active");
    assert.deepEqual(m.state.history[0], { c: t.k, m: t.mz, cok: true, mok: false });
    assert.equal(m.state.last.kind, "wrong");
    await h.rpc(a, "os_accuse", id, t.k, t.mk);
    await h.rpc(b, "os_accuse", id, t.k, t.mk);
    m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.state.ok, true);
    assert.equal(m.state.phase, "done");
    assert.equal(m.state.reveal.culprit, t.k);
    assert.ok(m.state.reveal.text.includes(names(m)[t.k]));
    assert.ok(m.state.reveal.text.length > 30);
  });

  it("three wrong accusations end the case and reveal the truth", async () => {
    const id = await newMatch();
    const t = (await truth(id)).truth;
    for (let i = 0; i < 3; i++) {
      await h.rpc(a, "os_accuse", id, t.z, t.mz);
      await h.rpc(b, "os_accuse", id, t.z, t.mz);
    }
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.state.ok, false);
    assert.equal(m.state.attempt, 3);
    assert.equal(m.state.reveal.culprit, t.k);
    await rejects(h.rpc(a, "os_accuse", id, 0, 0), /game_over/);
  });

  it("the room rotates through the stories evenly", async () => {
    for (let i = 0; i < 6; i++) await newMatch();
    const rows = (await db.query(`select (state->>'story')::int as s, count(*)::int as n from public.game_matches where game = 'os' group by 1`)).rows;
    assert.equal(rows.length, 3);
    const ns = rows.map((r) => r.n);
    assert.ok(Math.max(...ns) - Math.min(...ns) <= 1, JSON.stringify(rows));
  });

  it("giving up abandons the case without points", async () => {
    const id = await newMatch();
    await h.rpc(a, "game_resign", id);
    assert.equal((await match(id)).status, "abandoned");
  });
});
