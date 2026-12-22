import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const LEN = { f1: 100, f2: 100, t: 200, s: 200 };
const mk = (fn) => Object.fromEntries(Object.entries(LEN).map(([k, n]) => [k, Array.from({ length: n }, (_, i) => fn(k, i))]));
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
// a firefly drifting in a circle; phase shifts it in time
const circle = (phase = 0, r = 25, cx = 50, cy = 50) => (k, i) => [clamp(cx + r * Math.cos((i + phase) / 8)), clamp(cy + r * Math.sin((i + phase) / 8))];
const still = () => [50, 50];

describe("Mirror Pond (0048)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "mp" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
  };
  const play = async () => {
    await h.rpc(a, "mp_ready", id); await h.rpc(b, "mp_ready", id);
    await q(`update public.game_matches set state = jsonb_set(state, '{go_at}', to_jsonb((extract(epoch from now())*1000)::bigint - 200000)) where id = $1`, [id]);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("starts in the ready phase, and the game starts only when both are ready", async () => {
    await fresh();
    let m = await match();
    assert.equal(m.game, "mp");
    assert.equal(m.state.phase, "ready");
    await h.rpc(a, "mp_ready", id);
    m = await match();
    assert.equal(m.state.phase, "ready");
    assert.equal(m.state.go_at, null);
    await h.rpc(b, "mp_ready", id);
    m = await match();
    assert.equal(m.state.phase, "play");
    const now = (await q(`select public.mp_clock() c`))[0].c;
    const ahead = Number(m.state.go_at) - Number(now);
    assert.ok(ahead > 3000 && ahead <= 5100, `go_at should be about 5 s ahead, was ${ahead}`);
  });

  it("refuses an early upload and a bad one", async () => {
    await h.rpc(a, "mp_ready", id).catch(() => {});
    await rejects(h.rpc(a, "mp_submit", id, mk(circle())), /too_early/);
    await q(`update public.game_matches set state = jsonb_set(state, '{go_at}', to_jsonb((extract(epoch from now())*1000)::bigint - 200000)) where id = $1`, [id]);
    await rejects(h.rpc(a, "mp_submit", id, { f1: [] }), /bad_trail/);
    await rejects(h.rpc(a, "mp_submit", id, mk(() => [500, 3])), /bad_trail/);
    await rejects(h.rpc(a, "mp_submit", id, { ...mk(circle()), t: Array.from({ length: 400 }, () => [1, 1]) }), /bad_trail/);
  });

  it("scores two fireflies that move together highly, and keeps one path private until both are in", async () => {
    await fresh(); await play();
    await h.rpc(a, "mp_submit", id, mk(circle(0)));
    let m = await match();
    assert.equal(m.status, "active");
    assert.equal(m.state.trails, null, "trails stay private until both are in");
    assert.equal(m.state.submitted[a], true);
    await h.rpc(b, "mp_submit", id, mk(circle(1)));
    m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.phase, "done");
    const s = m.state.scores;
    assert.ok(s.follow_a >= 80 && s.follow_b >= 80, JSON.stringify(s));
    assert.ok(s.together >= 80, JSON.stringify(s));
    assert.ok(s.strings >= 60, JSON.stringify(s));
    assert.ok(s.total >= 75);
    assert.ok(m.state.trails.a.f1.length === 100);
    const braid = await q(`select * from public.mp_braids where match_id = $1`, [id]);
    assert.equal(braid.length, 1);
    assert.equal(braid[0].scores.total, s.total);
  });

  it("scores two fireflies on opposite sides, and one standing still, very low", async () => {
    await fresh(); await play();
    await h.rpc(a, "mp_submit", id, mk(circle(0, 12, 20, 20)));
    await h.rpc(b, "mp_submit", id, mk(circle(0, 12, 80, 80)));
    let s = (await match()).state.scores;
    assert.ok(s.together < 10 && s.follow_a < 10 && s.strings < 30, JSON.stringify(s));
    await fresh(); await play();
    await h.rpc(a, "mp_submit", id, mk(still));
    await h.rpc(b, "mp_submit", id, mk(still));
    s = (await match()).state.scores;
    assert.equal(s.together, 0);
    assert.equal(s.follow_a, 0, "a leader who does not move earns nothing");
  });

  it("a follower who lags by 0.4 s still follows well, but 2 s behind does not", async () => {
    await fresh(); await play();
    await h.rpc(a, "mp_submit", id, mk(circle(0)));
    await h.rpc(b, "mp_submit", id, mk(circle(-2)));
    const near = (await match()).state.scores.follow_a;
    await fresh(); await play();
    await h.rpc(a, "mp_submit", id, mk(circle(0)));
    await h.rpc(b, "mp_submit", id, mk(circle(-40, 25)));
    const far = (await match()).state.scores.follow_a;
    assert.ok(near >= 85, `near ${near}`);
    assert.ok(far < near - 20, `far ${far} near ${near}`);
  });

  it("the live fallback relays positions between the two players only", async () => {
    await fresh();
    await h.rpc(a, "mp_put", id, 12.5, 80, 1500);
    const seenByB = await h.as(b, async () => (await db.query(`select * from public.mp_peek($1)`, [id])).rows);
    assert.equal(seenByB.length, 1);
    assert.equal(Math.round(seenByB[0].x * 10), 125);
    assert.deepEqual(await h.as(a, async () => (await db.query(`select * from public.mp_peek($1)`, [id])).rows), [], "you do not peek at yourself");
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    const c = (await q(`insert into auth.users (email) values ('s@t.dev') returning id`))[0].id;
    await q(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    await rejects(h.rpc(c, "mp_put", id, 1, 1, 1), /no_such_match/);
    await rejects(h.rpc(c, "mp_peek", id), /no_such_match/);
  });

  it("tables are closed, the braid gallery is readable by members only", async () => {
    await assert.rejects(h.as(a, async () => db.query(`select * from public.mp_trails`)));
    await assert.rejects(h.as(a, async () => db.query(`select * from public.mp_live`)));
    const mine = await h.as(a, async () => (await db.query(`select count(*)::int n from public.mp_braids`)).rows[0].n);
    assert.ok(mine >= 1);
  });

  it("a mode-less invite for another game still routes", async () => {
    await fresh();
    assert.equal((await match()).game, "mp");
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "ib" });
    const req = (await q(`select id from public.requests where status = 'pending' order by created_at desc limit 1`))[0].id;
    const ib = await h.rpc(b, "game_accept_invite", req);
    assert.equal((await q(`select game from public.game_matches where id = $1`, [ib]))[0].game, "ib");
  });
});
