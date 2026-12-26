import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Know Your Person (0057)", () => {
  let db, h, a, b, id, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "kp" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    const m = await match();
    room = m.room_id;
    return m;
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("has a 36 question deck and counts 35 games", async () => {
    assert.equal((await q(`select count(*)::int n from public.kp_deck`))[0].n, 36);
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 35);
  });

  it("validates the questions you write and keeps answers private", async () => {
    await fresh();
    await rejects(h.rpc(a, "kp_add", id, "Hi", ["x", "y"], 0, null), /bad_question/);
    await rejects(h.rpc(a, "kp_add", id, "A fair question?", ["x"], 0, null), /bad_options/);
    await rejects(h.rpc(a, "kp_add", id, "A fair question?", ["x", "X"], 0, null), /bad_options/);
    await rejects(h.rpc(a, "kp_add", id, "A fair question?", ["x", "y"], 2, null), /bad_options/);
    await rejects(h.rpc(a, "kp_add", id, "A fair question?", ["x", "y"], 0, "elsewhere/file.jpg"), /bad_photo/);
    for (let i = 0; i < 4; i++) await h.rpc(a, "kp_add", id, `Question number ${i}?`, ["x", "y", "z"], 1, null);
    await rejects(h.rpc(a, "kp_add", id, "One too many?", ["x", "y"], 0, null), /too_many/);
    assert.equal((await match()).state.counts[a], 4);
    const mine = await h.rpc(a, "kp_mine", id);
    assert.equal(mine.length, 4);
    assert.equal(mine[0].answer, 1);
    assert.equal((await h.rpc(b, "kp_mine", id)).length, 0);
    await rejects(h.as(b, () => db.query(`select * from public.kp_questions`)), /./);
    await rejects(h.as(b, () => db.query(`select * from public.kp_secret`)), /./);
    const m = await match();
    assert.ok(!JSON.stringify(m.state).includes('"answer"'));
  });

  it("plays custom questions first, then the deck, and scores the guesses", async () => {
    await fresh();
    await h.rpc(a, "kp_add", id, "Which one am I?", ["red", "blue", "green"], 2, null);
    await h.rpc(a, "kp_ready", id);
    await rejects(h.rpc(a, "kp_add", id, "Late question?", ["x", "y"], 0, null), /already_ready/);
    let m = await match();
    assert.equal(m.state.phase, "write");
    await h.rpc(b, "kp_ready", id);
    m = await match();
    assert.equal(m.state.phase, "play");
    assert.equal(m.state.round, 1);
    assert.equal(m.state.cur.subject, a);
    assert.equal(m.state.cur.kind, "custom");
    assert.equal(m.state.cur.stage, "guess");
    await rejects(h.rpc(a, "kp_pick", id, 2), /not_your_turn/);
    await rejects(h.rpc(b, "kp_pick", id, 7), /bad_choice/);
    await h.rpc(b, "kp_pick", id, 2);
    m = await match();
    assert.equal(m.state.cur.stage, "reveal");
    assert.equal(m.state.score, 1);
    assert.equal(m.state.last.right, true);
    await rejects(h.rpc(b, "kp_pick", id, 1), /bad_phase/);
    await h.rpc(b, "kp_next", id);
    m = await match();
    assert.equal(m.state.round, 2);
    assert.equal(m.state.cur.subject, b);
    assert.equal(m.state.cur.kind, "deck");
    assert.equal(m.state.cur.stage, "subject");
    await rejects(h.rpc(a, "kp_pick", id, 0), /not_your_turn/);
    await h.rpc(b, "kp_pick", id, 1);
    assert.equal((await q(`select count(*)::int n from public.kp_secret`))[0].n, 1);
    await rejects(h.rpc(b, "kp_pick", id, 0), /not_your_turn/);
    await h.rpc(a, "kp_pick", id, 0);
    m = await match();
    assert.equal(m.state.last.answer, 1);
    assert.equal(m.state.last.right, false);
    assert.equal(m.state.score, 1);
    assert.equal((await q(`select count(*)::int n from public.kp_secret`))[0].n, 0);
  });

  it("finishes after twelve rounds, gives XP, and records the score", async () => {
    await fresh();
    await h.rpc(a, "kp_ready", id);
    await h.rpc(b, "kp_ready", id);
    let guard = 0;
    while ((await match()).status === "active" && guard++ < 60) {
      const st = (await match()).state;
      const cur = st.cur;
      if (cur.stage === "subject") await h.rpc(cur.subject, "kp_pick", id, 0);
      else if (cur.stage === "guess") await h.rpc(cur.subject === a ? b : a, "kp_pick", id, 0);
      else await h.rpc(a, "kp_next", id);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.score, 12);
    assert.ok(m.state.xp);
    const d = (await q(`select * from public.kp_done where match_id = $1`, [id]))[0];
    assert.equal(d.score, 12);
    assert.equal(d.total, 12);
  });

  it("only accepts photo paths inside this match", async () => {
    await fresh();
    const good = `${room}/${id}/pic1.jpg`;
    const ok = (n) => h.as(a, async () => (await db.query(`select public.kyp_path_ok($1) ok`, [n])).rows[0].ok);
    assert.equal(await ok(good), true);
    assert.equal(await ok(`${room}/${room}/pic1.jpg`), false);
    assert.equal(await ok(`${id}/${id}/pic1.jpg`), false);
    assert.equal(await ok(`${room}/${id}/../x.jpg`), false);
    await h.rpc(a, "kp_add", id, "What is in this picture?", ["a hill", "a lake"], 1, good);
    await h.rpc(a, "kp_ready", id);
    await h.rpc(b, "kp_ready", id);
    let m = await match();
    assert.equal(m.state.cur.photo, good);
    await h.rpc(b, "kp_pick", id, 1);
    await h.rpc(b, "kp_next", id);
    assert.equal((await q(`select photo_path from public.kp_questions where match_id = $1`, [id]))[0].photo_path, null);
  });

  it("lets you take back a question and returns its photo path", async () => {
    await fresh();
    const p = `${room}/${id}/pic2.jpg`;
    const qid = await h.rpc(a, "kp_add", id, "Where was this taken?", ["here", "there"], 0, p);
    assert.equal(await h.rpc(a, "kp_remove", id, qid), p);
    assert.equal((await match()).state.counts[a], 0);
    assert.equal(await h.rpc(a, "kp_remove", id, qid), null);
  });
});
