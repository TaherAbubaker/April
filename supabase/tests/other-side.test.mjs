import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("The Other Side of the Story (0032, grown by 0042)", () => {
  let db, h, a, b, c;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const truth = async (id) => (await db.query(`select truth, picks from public.os_secrets where match_id = $1`, [id])).rows[0];
  const newMatch = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "os" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const names = (m) => m.state.suspects.map((s) => s.name);
  /** A reason that is neither the truth nor one of the heard ones, so a wrong pick is certainly wrong. */
  const otherThan = (n, ...not) => [0, 1, 2, 3, 4, 5, 6, 7, 8].find((i) => i !== n && !not.includes(i));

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

  it("the stories are five full cases: nine suspects, nine reasons, three values for each clue", async () => {
    const rows = (await db.query(`select id, data from public.os_stories order by id`)).rows;
    assert.deepEqual(rows.map((r) => r.id), [1, 2, 3, 4, 5]);
    for (const r of rows) {
      const d = r.data;
      assert.equal(d.suspects.length, 9, d.title);
      assert.equal(new Set(d.suspects.map((s) => s.name)).size, 9, d.title);
      assert.equal(d.motives.length, 9, d.title);
      assert.equal(new Set(d.motives.map((s) => s.name)).size, 9, d.title);
      assert.equal(d.a.vals.length, 3);
      assert.equal(d.b.vals.length, 3);
      for (const x of d.motives) assert.ok(x.l0 && x.l1 && x.confession && x.text, `${d.title}: ${x.name}`);
      assert.ok(d.epilogue.includes("{culprit}") && d.epilogue.includes("{confession}"));
      assert.equal(d.opinions.length, 2);
    }
  });

  it("starts with public scene facts only; the truth stays in os_secrets", async () => {
    const id = await newMatch();
    const m = await match(id);
    assert.equal(m.game, "os");
    assert.equal(m.state.mode, "coop");
    assert.equal(m.state.suspects.length, 9);
    assert.equal(m.state.motives.length, 9);
    assert.equal(m.state.evidence.length, 2);
    assert.equal(m.state.attempt, 0);
    assert.equal(m.state.max, 3);
    const txt = JSON.stringify(m.state);
    assert.equal(txt.includes('"truth"'), false);
    assert.equal(txt.includes("confession"), false);
    const t = (await truth(id)).truth;
    assert.ok(t.k >= 0 && t.k <= 8 && t.mk >= 0 && t.mk <= 8);
    assert.equal(new Set([t.mk, ...t.ma, ...t.mb]).size, 5, "five distinct reasons are in play");
  });

  it("each slice alone leaves three suspects, and together they leave exactly the culprit", async () => {
    for (let round = 0; round < 8; round++) {
      const id = await newMatch();
      const m = await match(id);
      const t = (await truth(id)).truth;
      const story = (await db.query(`select data from public.os_stories where id = $1`, [m.state.story])).rows[0].data;
      const va = await h.rpc(t.aw === m.player_a ? a : b, "os_view", id);
      const vb = await h.rpc(t.aw === m.player_a ? b : a, "os_view", id);
      // the public clue names the culprit's value for each attribute
      assert.equal(m.state.evidence[0], story.a.vals[Math.floor(t.k / 3)].ev);
      assert.equal(m.state.evidence[1], story.b.vals[t.k % 3].ev);
      // the witness's groups: three groups of three that together are all nine, and the culprit sits in the named one
      for (const v of [va, vb]) { assert.equal(v.groups.length, 3); assert.deepEqual(v.groups.flatMap((g) => g.idx).sort(), [0, 1, 2, 3, 4, 5, 6, 7, 8]); }
      const gA = va.groups[Math.floor(t.k / 3)].idx;
      const gB = vb.groups[t.k % 3].idx;
      assert.equal(gA.length, 3);
      assert.equal(gB.length, 3);
      assert.deepEqual(gA.filter((x) => gB.includes(x)), [t.k]);
      // three reasons each, exactly one (the true one) in common
      assert.equal(va.heard.length, 3);
      assert.equal(vb.heard.length, 3);
      const ia = va.heard.map((x) => x.idx), ib = vb.heard.map((x) => x.idx);
      assert.deepEqual(ia.filter((x) => ib.includes(x)), [t.mk]);
      // the hunch points at an innocent suspect inside the player's own group
      assert.equal(va.think.includes(names(m)[t.oa]), true);
      assert.equal(vb.think.includes(names(m)[t.ob]), true);
      assert.ok(t.oa !== t.k && t.ob !== t.k);
      assert.ok(gA.includes(t.oa) && gB.includes(t.ob));
    }
  });

  it("strangers cannot read a slice", async () => {
    const id = await newMatch();
    await rejects(h.rpc(c, "os_view", id), /no_such_match/);
    await rejects(h.rpc(c, "os_accuse", id, 0, 0), /no_such_match|game_over/);
    await rejects(h.rpc(c, "os_set_mode", id, "rival"), /no_such_match|game_over/);
  });

  it("co-op: a locked pick stays hidden until both lock; different picks unlock both and show what each chose", async () => {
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

  it("co-op: unlock takes a lock back", async () => {
    const id = await newMatch();
    await h.rpc(a, "os_accuse", id, 0, 0);
    await h.rpc(a, "os_unlock", id);
    const m = await match(id);
    assert.deepEqual(m.state.locked, {});
    await h.rpc(b, "os_accuse", id, 0, 0);
    assert.equal((await match(id)).state.attempt, 0);
  });

  it("rejects out-of-range picks, and accepts the ninth suspect and reason", async () => {
    const id = await newMatch();
    await rejects(h.rpc(a, "os_accuse", id, 9, 0), /bad_pick/);
    await rejects(h.rpc(a, "os_accuse", id, 0, -1), /bad_pick/);
    await h.rpc(a, "os_accuse", id, 8, 8);
    assert.equal((await match(id)).state.locked[a], true);
  });

  it("co-op: a right culprit with the wrong motive is told so and may try again; then solving finishes with XP", async () => {
    const id = await newMatch();
    const t = (await truth(id)).truth;
    const wrong = otherThan(t.mk);
    await h.rpc(a, "os_accuse", id, t.k, wrong);
    await h.rpc(b, "os_accuse", id, t.k, wrong);
    let m = await match(id);
    assert.equal(m.state.attempt, 1);
    assert.equal(m.status, "active");
    assert.deepEqual(m.state.history[0], { c: t.k, m: wrong, cok: true, mok: false });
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

  it("co-op: three wrong accusations end the case and reveal the truth", async () => {
    const id = await newMatch();
    const t = (await truth(id)).truth;
    const wc = otherThan(t.k), wm = otherThan(t.mk);
    for (let i = 0; i < 3; i++) {
      await h.rpc(a, "os_accuse", id, wc, wm);
      await h.rpc(b, "os_accuse", id, wc, wm);
    }
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.state.ok, false);
    assert.equal(m.state.attempt, 3);
    assert.equal(m.state.reveal.culprit, t.k);
    await rejects(h.rpc(a, "os_accuse", id, 0, 0), /game_over/);
  });

  it("rival: the mode can be chosen before the first accusation and not after", async () => {
    const id = await newMatch();
    await h.rpc(b, "os_set_mode", id, "rival");
    let m = await match(id);
    assert.equal(m.state.mode, "rival");
    assert.equal(m.state.max, 2);
    await rejects(h.rpc(a, "os_set_mode", id, "chaos"), /bad_mode/);
    await h.rpc(a, "os_set_mode", id, "coop");
    assert.equal((await match(id)).state.max, 3);
    await h.rpc(a, "os_set_mode", id, "rival");
    await h.rpc(a, "os_accuse", id, 0, 0);
    await rejects(h.rpc(b, "os_set_mode", id, "coop"), /already_started/);
  });

  it("rival: the first right accusation wins at once and a miss is only 'not quite'", async () => {
    const id = await newMatch();
    await h.rpc(a, "os_set_mode", id, "rival");
    const t = (await truth(id)).truth;
    const wc = otherThan(t.k), wm = otherThan(t.mk);
    await h.rpc(b, "os_accuse", id, t.k, wm); // right suspect, wrong reason: counts as a miss and says nothing more
    let m = await match(id);
    assert.equal(m.state.last.kind, "miss");
    assert.equal(m.state.last.by, b);
    assert.equal(m.state.tries[b], 1);
    assert.deepEqual(m.state.history, []);
    assert.equal(m.status, "active");
    assert.equal(JSON.stringify(m.state).includes('"cok"'), false);
    await h.rpc(a, "os_accuse", id, t.k, t.mk);
    m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, a);
    assert.equal(m.state.ok, true);
    assert.equal(m.state.reveal.culprit, t.k);
    await rejects(h.rpc(b, "os_accuse", id, t.k, t.mk), /game_over/);
    void wc;
  });

  it("rival: two tries each; when both are used up nobody wins", async () => {
    const id = await newMatch();
    await h.rpc(a, "os_set_mode", id, "rival");
    const t = (await truth(id)).truth;
    const wc = otherThan(t.k), wm = otherThan(t.mk);
    await h.rpc(a, "os_accuse", id, wc, wm);
    await h.rpc(a, "os_accuse", id, wc, wm);
    await rejects(h.rpc(a, "os_accuse", id, wc, wm), /no_tries/);
    let m = await match(id);
    assert.equal(m.status, "active", "Dua still has tries");
    await h.rpc(b, "os_accuse", id, wc, wm);
    await h.rpc(b, "os_accuse", id, wc, wm);
    m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, null);
    assert.equal(m.state.ok, false);
    assert.equal(m.state.reveal.culprit, t.k);
  });

  it("the room rotates through the stories evenly", async () => {
    await db.query(`delete from public.game_matches where game = 'os'`);
    for (let i = 0; i < 10; i++) await newMatch();
    const rows = (await db.query(`select (state->>'story')::int as s, count(*)::int as n from public.game_matches where game = 'os' group by 1`)).rows;
    assert.equal(rows.length, 5);
    const ns = rows.map((r) => r.n);
    assert.ok(Math.max(...ns) - Math.min(...ns) <= 1, JSON.stringify(rows));
  });

  it("giving up abandons the case without points", async () => {
    const id = await newMatch();
    await h.rpc(a, "game_resign", id);
    assert.equal((await match(id)).status, "abandoned");
  });
});
