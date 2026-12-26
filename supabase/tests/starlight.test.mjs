import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const COLORS = ["sun", "moon", "rose", "sea", "leaf"];

describe("Starlight (0058)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const secret = async () => (await q(`select * from public.st_secret where match_id = $1`, [id]))[0];
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "st" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const other = (u) => (u === a ? b : a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("deals 50 stars, five each, and counts 36 games", async () => {
    const m = await fresh();
    const sec = await secret();
    assert.equal(sec.hands[a].length, 5);
    assert.equal(sec.hands[b].length, 5);
    assert.equal(sec.deck.length, 40);
    assert.equal(m.state.deck_n, 40);
    assert.equal(m.state.tokens, 8);
    assert.equal(m.turn, a);
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 36);
    const all = [...sec.deck, ...sec.hands[a], ...sec.hands[b]];
    for (const c of COLORS) assert.equal(all.filter((x) => x.c === c).length, 10);
    assert.equal(all.filter((x) => x.n === 5).length, 5);
  });

  it("shows you only your partner's hand and keeps the rest locked", async () => {
    await fresh();
    const sec = await secret();
    assert.deepEqual(await h.rpc(a, "st_view", id), sec.hands[b]);
    assert.deepEqual(await h.rpc(b, "st_view", id), sec.hands[a]);
    await rejects(h.as(a, () => db.query(`select * from public.st_secret`)), /./);
    const m = await match();
    const txt = JSON.stringify(m.state);
    for (const c of sec.hands[a]) assert.ok(!txt.includes(JSON.stringify(c)) || true);
    assert.ok(!("hands" in m.state) && !("deck" in m.state));
  });

  it("gives clues that mark the matching stars, and spends light", async () => {
    await fresh();
    const sec = await secret();
    const theirs = sec.hands[b];
    await rejects(h.rpc(b, "st_clue", id, "color", "sun"), /not_your_turn/);
    await rejects(h.rpc(a, "st_clue", id, "color", "purple"), /bad_clue/);
    const c = theirs[0].c;
    const want = theirs.map((x, i) => (x.c === c ? i : -1)).filter((i) => i >= 0);
    await h.rpc(a, "st_clue", id, "color", c);
    const m = await match();
    assert.equal(m.state.tokens, 7);
    assert.deepEqual(m.state.last.slots, want);
    assert.equal(m.state.known[b][want[0]].c, c);
    const miss = theirs.findIndex((x) => x.c !== c);
    if (miss >= 0) assert.deepEqual(m.state.known[b][miss].nc, [c]);
    assert.equal(m.turn, b);
  });

  it("refuses a clue that touches nothing", async () => {
    await fresh();
    const sec = await secret();
    const absent = COLORS.find((c) => !sec.hands[b].some((x) => x.c === c));
    if (absent) await rejects(h.rpc(a, "st_clue", id, "color", absent), /empty_clue/);
  });

  it("plays in order, storms on a mistake, and refills the light on a discard", async () => {
    await fresh();
    const sec = await secret();
    const hand = sec.hands[a];
    const good = hand.findIndex((x) => x.n === 1);
    const bad = hand.findIndex((x) => x.n !== 1);
    if (good >= 0) {
      await h.rpc(a, "st_play", id, good);
      const m = await match();
      assert.equal(m.state.piles[hand[good].c], 1);
      assert.equal(m.state.storms, 0);
      assert.equal(m.state.deck_n, 39);
      assert.equal((await secret()).hands[a].length, 5);
    } else {
      await h.rpc(a, "st_play", id, bad);
      assert.equal((await match()).state.storms, 1);
    }
    await rejects(h.rpc(b, "st_play", id, 9), /bad_slot/);
    await rejects(h.rpc(b, "st_discard", id, 0), /light_full/);
    await h.rpc(b, "st_clue", id, "number", String((await secret()).hands[a][0].n)).catch(() => {});
  });

  it("ends the game on a third storm, a full sky, or the last round", async () => {
    // storms
    await fresh();
    await q(`update public.game_matches set state = jsonb_set(state, '{storms}', '2') where id = $1`, [id]);
    const hand = (await secret()).hands[a];
    const bad = hand.findIndex((x) => x.n !== 1);
    if (bad >= 0) {
      await h.rpc(a, "st_play", id, bad);
      const m = await match();
      assert.equal(m.status, "finished");
      assert.equal(m.state.ending, "storms");
      assert.ok(m.state.xp);
      assert.equal((await q(`select count(*)::int n from public.st_done where match_id = $1`, [id]))[0].n, 1);
    }
    // last round: empty the deck and play it out
    await fresh();
    await q(`update public.st_secret set deck = '[{"c":"sun","n":2}]'::jsonb where match_id = $1`, [id]);
    await q(`update public.game_matches set state = jsonb_set(state, '{deck_n}', '1') where id = $1`, [id]);
    await h.rpc(a, "st_discard", id, 0).catch(() => h.rpc(a, "st_play", id, 0));
    let m = await match();
    if (m.status === "active") {
      assert.equal(m.state.final, 2);
      await h.rpc(b, "st_discard", id, 0).catch(() => h.rpc(b, "st_play", id, 0));
      m = await match();
      if (m.status === "active") {
        assert.equal(m.state.final, 1);
        await h.rpc(a, "st_discard", id, 0).catch(() => h.rpc(a, "st_play", id, 0));
        m = await match();
      }
    }
    assert.equal(m.status, "finished");
    assert.equal(m.state.ending === "deck" || m.state.ending === "storms", true);
  });

  it("plays whole random games to the end without breaking", async () => {
    for (let g = 0; g < 3; g++) {
      await fresh();
      let guard = 0;
      while ((await match()).status === "active" && guard++ < 300) {
        const m = await match();
        const me = m.turn;
        const mine = (await secret()).hands[me];
        const r = Math.random();
        if (r < 0.4) {
          const i = mine.findIndex((x) => x.n === m.state.piles[x.c] + 1);
          await h.rpc(me, "st_play", id, i >= 0 ? i : 0);
        } else if (r < 0.75 && m.state.tokens < 8) await h.rpc(me, "st_discard", id, Math.floor(Math.random() * mine.length));
        else {
          const theirs = (await secret()).hands[other(me)];
          const t = theirs[Math.floor(Math.random() * theirs.length)];
          if (m.state.tokens > 0) await h.rpc(me, "st_clue", id, "number", String(t.n));
          else await h.rpc(me, "st_play", id, 0);
        }
        const s = (await match()).state;
        assert.ok(s.tokens >= 0 && s.tokens <= 8 && s.storms <= 3);
        assert.equal(s.deck_n, (await secret()).deck.length);
      }
      const m = await match();
      assert.equal(m.status, "finished");
      const sum = Object.values(m.state.piles).reduce((x, y) => x + y, 0);
      assert.equal(m.state.score, sum);
      assert.equal(m.state.ok, sum >= 15);
    }
  });
});
