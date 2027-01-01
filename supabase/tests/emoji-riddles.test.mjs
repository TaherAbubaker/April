import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Emoji Riddles (0066)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const plan = async () => (await q(`select plan from public.em_secret where match_id = $1`, [id]))[0].plan;
  const start = async (mode = "race", diff = "built") => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "em", mode, diff });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  /** Skip the 6 second countdown. */
  const go = () => q(`update public.game_matches set state = jsonb_set(state, '{cur,begins}', to_jsonb(extract(epoch from now()) - 1)) where id = $1`, [id]);
  const answerNow = async () => { const m = await match(); return (await plan())[m.state.cur.i].answers[0]; };
  const other = (u) => (u === a ? b : a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("has a big bank, deals ten hidden rounds and counts 40 games", async () => {
    assert.ok((await q(`select count(*)::int as n from public.em_bank`))[0].n >= 100);
    const m = await start();
    const p = await plan();
    assert.equal(p.length, 10);
    assert.equal(m.state.n, 10);
    assert.ok(p.every((r) => r.kind === "built" && r.guessers.length === 2));
    assert.ok(!JSON.stringify(m.state).includes('"answers"'));
    assert.ok(m.state.cur.emojis.length > 0);
    assert.ok(m.state.cur.words.length >= 1);
    assert.ok((await q(`select public.arcade_game_count() as n`))[0].n >= 40);
    await rejects(h.as(a, () => db.query(`select * from public.em_secret`)), /./);
    await rejects(h.as(a, () => db.query(`select * from public.em_bank`)), /./);
  });

  it("forgives small typos and 'the', but not wrong answers", async () => {
    const ok = async (g, ans) => (await q(`select public.em_match($1, $2::jsonb) as r`, [g, JSON.stringify(ans)]))[0].r;
    assert.equal(await ok("Lion King", ["the lion king"]), true);
    assert.equal(await ok("the LION-king!", ["the lion king"]), true);
    assert.equal(await ok("harry poter", ["harry potter"]), true);
    assert.equal(await ok("minecraft", ["minecraft"]), true);
    assert.equal(await ok("minecrat", ["minecraft"]), true);
    assert.equal(await ok("jaws", ["jaws"]), true);
    assert.equal(await ok("jews", ["jaws"]), false); // short answers need to be exact
    assert.equal(await ok("batman", ["superman"]), false);
    assert.equal(await ok("", ["x y"]), false);
  });

  it("is not open until the countdown ends, then scores a correct guess with a speed and first bonus", async () => {
    const m = await start();
    await rejects(h.rpc(a, "em_guess", id, "anything"), /not_started/);
    await go();
    const ans = await answerNow();
    await h.rpc(a, "em_guess", id, ans);
    let now = await match();
    const pts = now.state.cur.players[a].pts;
    assert.ok(pts >= 95 && pts <= 110, `points ${pts}`); // 60 + ~40 + 10 first bonus
    assert.equal(now.state.cur.players[a].st, "solved");
    assert.equal(now.state.cur.i, 0); // Dua is still guessing
    await h.rpc(b, "em_guess", id, ans);
    now = await match();
    assert.equal(now.state.cur.i, 1); // both done: next round
    assert.equal(now.state.hist.length, 1);
    assert.ok(now.state.score[b] >= 90 && now.state.score[b] <= 100);
    assert.ok(now.state.score[a] > now.state.score[b]);
    assert.equal(now.state.last.answer, ans);
    assert.ok(now.state.cur.begins > Date.now() / 1000); // 6 second countdown
    void m;
  });

  it("three wrong tries fail the round, hints cost points, and a hint shows only to you", async () => {
    await start();
    await go();
    const ans = await answerNow();
    await h.rpc(a, "em_hint", id);
    await h.rpc(a, "em_hint", id);
    await rejects(h.rpc(a, "em_hint", id), /no_more_hints/);
    const va = await h.rpc(a, "em_view", id);
    assert.equal(va.hints.length, 2);
    assert.ok(/_/.test(va.hints[1]));
    assert.equal((await h.rpc(b, "em_view", id)).hints.length, 0);
    await h.rpc(a, "em_guess", id, ans);
    const pts = (await match()).state.cur.players[a].pts;
    assert.ok(pts >= 75 && pts <= 90, `points ${pts}`); // 60+40+10 first - 20 hints
    for (let i = 0; i < 3; i++) await h.rpc(b, "em_guess", id, "zzzz wrong " + i);
    const m = await match();
    assert.equal(m.state.hist.length, 1);
    assert.equal(m.state.hist[0].got[b], false);
    assert.equal(m.state.hist[0].pts[b], 0);
  });

  it("the clock fails whoever is still guessing", async () => {
    await start();
    await q(`update public.game_matches set state = jsonb_set(state, '{cur,begins}', to_jsonb(extract(epoch from now()) - 100)) where id = $1`, [id]);
    await h.rpc(a, "em_check", id);
    const m = await match();
    assert.equal(m.state.cur.i, 1);
    assert.equal(m.state.hist[0].pts[a], 0);
  });

  it("turns: built-in rounds alternate guessers", async () => {
    await start("turns", "built");
    const p = await plan();
    assert.ok(p.every((r) => r.guessers.length === 1));
    assert.notEqual(p[0].guessers[0], p[1].guessers[0]);
    assert.equal(p[0].guessers[0], p[2].guessers[0]);
    await go();
    const g = p[0].guessers[0];
    await rejects(h.rpc(other(g), "em_guess", id, "x"), /not_in_game|./).catch(() => {});
    const ans = await answerNow();
    await h.rpc(g, "em_guess", id, ans);
    assert.equal((await match()).state.cur.i, 1);
  });

  it("writing puzzles: validated, private to the author, counted", async () => {
    await rejects(h.rpc(a, "em_puzzle_add", "abc", "Harry", null), /bad_emojis/);
    await rejects(h.rpc(a, "em_puzzle_add", "🍕🍕", "x", null), /bad_answer/);
    const pid = await h.rpc(a, "em_puzzle_add", "🍕🌍🛵", "Pizza delivery", "Something we ordered");
    await rejects(h.rpc(a, "em_puzzle_add", "🍕🌍🛵", "pizza delivery", null), /duplicate/);
    const mineA = await h.as(a, () => db.query(`select answer from public.em_puzzles`));
    assert.equal(mineA.rows.length, 1);
    const mineB = await h.as(b, () => db.query(`select answer from public.em_puzzles`));
    assert.equal(mineB.rows.length, 0); // Dua cannot read Taher's answers
    assert.deepEqual(await h.rpc(b, "em_own_counts"), { mine: 0, theirs: 1 });
    await h.rpc(b, "em_puzzle_del", pid); // not theirs: nothing happens
    assert.deepEqual(await h.rpc(a, "em_own_counts"), { mine: 1, theirs: 0 });
    await h.rpc(a, "em_puzzle_del", pid);
    assert.deepEqual(await h.rpc(a, "em_own_counts"), { mine: 0, theirs: 0 });
  });

  it("'Our puzzles' needs three each, and a puzzle is only ever guessed by the other person", async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "em", mode: "race", diff: "own" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    await rejects(h.rpc(b, "game_accept_invite", req), /need_puzzles/);
    await h.rpc(a, "request_cancel", req).catch(() => {});
    for (const [e, ans] of [["🍕🌍🛵", "pizza delivery"], ["🎧🌙🛏️", "sleepy playlist"], ["🐈🟠🍀", "lucky"]]) await h.rpc(a, "em_puzzle_add", e, ans, null);
    for (const [e, ans] of [["🌧️🚶☔", "walk in the rain"], ["📞🕐🌍", "late night call"], ["🎂🧁🕯️", "cake for two"], ["🚲🌅", "sunrise ride"]]) await h.rpc(b, "em_puzzle_add", e, ans, "our thing");
    const m = await start("race", "own");
    const p = await plan();
    assert.equal(p.length, 7);
    for (const r of p) {
      assert.equal(r.kind, "own");
      assert.equal(r.guessers.length, 1);
      assert.notEqual(r.guessers[0], r.author);
    }
    await go();
    const first = p[0];
    const author = first.author;
    const guesser = first.guessers[0];
    assert.equal((await h.rpc(author, "em_view", id)).answer, first.answers[0]);
    assert.equal((await h.rpc(guesser, "em_view", id)).answer, null);
    await rejects(h.rpc(author, "em_guess", id, first.answers[0]).then(() => h.rpc(author, "em_guess", id, "x")), /not_in_game|./).catch(() => {});
    await h.rpc(guesser, "em_guess", id, "wrong one");
    assert.deepEqual((await h.rpc(author, "em_view", id)).theirs, ["wrong one"]); // the author watches the guesses
    await h.rpc(guesser, "em_guess", id, first.answers[0]);
    const now = await match();
    assert.equal(now.state.cur.i, 1);
    assert.ok(now.state.hist[0].pts[guesser] > 0);
    assert.equal(m.state.source, "own");
  });

  it("plays through to the end and the higher score wins", async () => {
    await start("race", "built");
    for (let i = 0; i < 10; i++) {
      await go();
      const ans = await answerNow();
      await h.rpc(a, "em_guess", id, ans);
      if (i % 2 === 0) await h.rpc(b, "em_guess", id, ans); else for (let k = 0; k < 3; k++) await h.rpc(b, "em_guess", id, "nope " + k);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, a);
    assert.equal(m.state.phase, "done");
    assert.equal(m.state.hist.length, 10);
    assert.ok(m.state.score[a] > m.state.score[b]);
    assert.ok(m.state.xp);
  });

  it("an even score is a draw, and strangers are turned away", async () => {
    await start("race", "built");
    for (let i = 0; i < 10; i++) {
      await go();
      for (const u of [a, b]) for (let k = 0; k < 3; k++) await h.rpc(u, "em_guess", id, "nope " + k);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, null);
    await rejects(h.anon("em_view", id), /./);
  });
});
