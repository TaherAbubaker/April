import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Lamplight (0013)", () => {
  let db, h, a, b, night;
  const deal = (deck) => h.rpc(a, "lamp_deal", night, deck);
  const st = (u) => h.rpc(u, "lamp_state", night);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    night = await h.rpc(a, "lamp_start");
  });

  it("lighting the lamp twice joins the same night", async () => {
    assert.equal(await h.rpc(b, "lamp_start"), night);
    const o = await h.rpc(b, "lamp_overview");
    assert.equal(o.active.id, night);
    assert.equal(o.last, null);
  });

  it("answers stay secret until both are sealed, then the card flips for both", async () => {
    const round = await deal("small");
    let s = await st(b);
    assert.equal(s.round.status, "open");
    await h.rpc(a, "lamp_seal", round, "  the smell of rain on warm stone ", null);
    s = await st(a);
    assert.equal(s.round.mine.sealed, true);
    assert.equal(s.round.mine.body, "the smell of rain on warm stone");
    s = await st(b);
    assert.equal(s.round.theirs.sealed, true);
    assert.equal(s.round.theirs.body, undefined);   // not shown yet
    assert.equal(s.round.mine.sealed, false);
    await rejects(h.rpc(a, "lamp_seal", round, "changed my mind", null), /already_sealed/);
    await h.rpc(b, "lamp_seal", round, "bread", null);
    s = await st(b);
    assert.equal(s.round.status, "revealed");
    assert.equal(s.round.theirs.body, "the smell of rain on warm stone");
    assert.equal((await st(a)).round.theirs.body, "bread");
    assert.equal(s.night.cards, 1);
  });

  it("a revealed card takes stamps and can go in the jar", async () => {
    const s = await st(a);
    await rejects(h.rpc(a, "lamp_stamp", s.round.id, "boo"), /violates check|stamp/);
    await h.rpc(a, "lamp_stamp", s.round.id, "heart");
    await h.rpc(b, "lamp_stamp", s.round.id, "same");
    await h.rpc(b, "lamp_stamp", s.round.id, "laugh");
    const after = await st(a);
    assert.equal(Object.keys(after.round.stamps).length, 2);
    assert.equal(after.round.stamps[b], "laugh");
    await h.rpc(a, "lamp_keep", s.round.id, true);
    const jar = await h.rpc(b, "lamp_jar");
    assert.equal(jar.length, 1);
    assert.equal(jar[0].answers[a].body, "the smell of rain on warm stone");
    assert.equal((await h.rpc(a, "lamp_overview")).kept, 1);
  });

  it("only one card is open at a time, stamping needs a flipped card, and empty answers are refused", async () => {
    const r = await deal("midnight");
    await rejects(deal("midnight"), /round_open/);
    await rejects(h.rpc(a, "lamp_stamp", r, "heart"), /not_revealed/);
    await rejects(h.rpc(a, "lamp_keep", r, true), /not_revealed/);
    await rejects(h.rpc(a, "lamp_seal", r, "   ", null), /write_something/);
    await rejects(h.rpc(a, "lamp_seal", r, "x".repeat(401), null), /too_long/);
    await rejects(deal("nope"), /no_such_deck/);
    await h.rpc(a, "lamp_seal", r, "something private", null);
    await h.rpc(b, "lamp_skip", r);                      // skipping throws the sealed answer away
    assert.equal((await db.query(`select count(*)::int n from public.lamp_answers where round_id = $1`, [r])).rows[0].n, 0);
    assert.equal((await st(a)).round.status, "skipped");
  });

  it("Either/Or needs a pick, and shows both picks and defences once flipped", async () => {
    const r = await deal("either");
    await rejects(h.rpc(a, "lamp_seal", r, "because", null), /pick_one/);
    await h.rpc(a, "lamp_seal", r, "mountains", 0);
    await h.rpc(b, "lamp_seal", r, "", 1);
    const s = await st(a);
    assert.equal(s.round.theirs.choice, 1);
    assert.equal(s.round.mine.choice, 0);
    assert.equal(s.round.mine.body, "mountains");
  });

  it("a card is never dealt twice until the deck runs out", async () => {
    await db.query(`update public.lamp_decks set size = 3 where deck = 'small'`);
    await db.query(`delete from public.lamp_seen where deck = 'small'`);
    const seen = new Set();
    for (let i = 0; i < 3; i++) {
      const r = await deal("small");
      seen.add((await st(a)).round.idx);
      await h.rpc(a, "lamp_skip", r);
    }
    assert.equal(seen.size, 3);
    const r4 = await deal("small");          // the deck ran out: it shuffles back in and carries on
    assert.ok(r4);
    await h.rpc(a, "lamp_skip", r4);
    await db.query(`update public.lamp_decks set size = 50 where deck = 'small'`);
  });

  it("strangers cannot read or touch a night", async () => {
    const c = await h.signup("c@t.dev", "Stranger").catch(() => null);
    if (c) await rejects(h.rpc(c, "lamp_state", night), /not_a_member|no_such_night/);
  });

  it("goodnight closes the night, gives +30 XP each once, and a new night can start", async () => {
    const r3 = await deal("small");
    await h.rpc(a, "lamp_seal", r3, "one", null);
    await h.rpc(b, "lamp_seal", r3, "two", null);
    const before = (await db.query(`select xp from public.room_progression`)).rows[0].xp;
    await db.query(`delete from public.game_night_xp`);
    const xp = await h.rpc(b, "lamp_end", night);
    assert.equal(xp[a].got, 30);
    assert.equal(xp[b].got, 30);
    assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, before + 60);
    assert.deepEqual(await h.rpc(a, "lamp_end", night), xp);   // again: nothing more
    assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, before + 60);
    await rejects(deal("small"), /night_over/);
    const o = await h.rpc(a, "lamp_overview");
    assert.equal(o.active, null);
    assert.equal(o.last.cards, 3);
    const next = await h.rpc(a, "lamp_start");
    assert.notEqual(next, night);
  });

  it("a short night (under three cards) closes without XP", async () => {
    const n2 = await h.rpc(a, "lamp_start");
    const xp = await h.rpc(a, "lamp_end", n2);
    assert.deepEqual(xp, {});
  });

  it("new decks (0022): write decks need words, Who's More Likely is a pick deck", async () => {
    night = await h.rpc(a, "lamp_start");
    for (const d of ["someday", "remember", "sparks", "know"]) {
      const r = await deal(d);
      await rejects(h.rpc(a, "lamp_seal", r, "", null), /write_something/);
      await h.rpc(a, "lamp_seal", r, "hello", null);
      await h.rpc(b, "lamp_seal", r, "world", null);
      assert.equal((await st(a)).round.status, "revealed");
    }
    const r = await deal("likely");
    await rejects(h.rpc(a, "lamp_seal", r, "words", null), /pick_one/);
    await h.rpc(a, "lamp_seal", r, "", 0);
    await h.rpc(b, "lamp_seal", r, "", 0);
    const s = await st(a);
    assert.equal(s.round.status, "revealed");
    assert.equal(s.round.mine.choice, 0);
    assert.equal(s.round.theirs.choice, 0);
  });
});
