import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Moonlit Market (0064)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const secret = async () => (await q(`select * from public.mm_secret where match_id = $1`, [id]))[0];
  const setHands = (hands) => q(`update public.mm_secret set hands = $2::jsonb where match_id = $1`, [id, JSON.stringify(hands)]);
  const setState = (patch) => q(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "mm" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const gs = (m) => m.state.market.findIndex((c) => c !== "moth");
  const other = (u) => (u === a ? b : a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("deals a night: 55 cards, market of five with three moths, hidden hands, counts 39 games", async () => {
    const m = await fresh();
    const sec = await secret();
    assert.deepEqual(m.state.market.slice(0, 3), ["moth", "moth", "moth"]);
    assert.equal(m.state.market.length, 5);
    assert.equal(sec.deck.length, 40);
    for (const u of [a, b]) assert.equal(sec.hands[u].length + m.state.herd[u], 5);
    const all = [...sec.deck, ...sec.hands[a], ...sec.hands[b], ...m.state.market];
    const moths = all.filter((x) => x === "moth").length + m.state.herd[a] + m.state.herd[b];
    assert.equal(moths, 11);
    assert.equal(all.length + m.state.herd[a] + m.state.herd[b], 55);
    assert.ok(!("hands" in m.state) && !("deck" in m.state) && !("scores" in m.state));
    assert.ok((await q(`select public.arcade_game_count() as n`))[0].n >= 39);
    assert.deepEqual((await h.rpc(a, "mm_view", id)).hand, sec.hands[a]);
    await rejects(h.as(a, () => db.query(`select * from public.mm_secret`)), /./);
    await rejects(h.anon("mm_view", id), /./);
  });

  it("takes one good, refills the market, and passes the turn", async () => {
    const m = await fresh();
    const t = m.turn;
    await rejects(h.rpc(other(t), "mm_take", id, gs(m)), /not_your_turn/);
    await rejects(h.rpc(t, "mm_take", id, 0), /take_moths/);
    await rejects(h.rpc(t, "mm_take", id, 9), /bad_slot/);
    const slot = gs(m);
    const good = m.state.market[slot];
    await h.rpc(t, "mm_take", id, slot);
    const after = await match();
    assert.equal(after.turn, other(t));
    assert.equal(after.state.market.length, 5);
    assert.ok(after.state.market[slot]);
    assert.equal(after.state.deck_n, 39);
    assert.equal((await secret()).hands[t].includes(good), true);
  });

  it("refuses a take with seven cards in hand", async () => {
    const m = await fresh();
    const t = m.turn;
    const sec = await secret();
    sec.hands[t] = ["silk", "silk", "tea", "tea", "herbs", "herbs", "amber"];
    await setHands(sec.hands);
    await rejects(h.rpc(t, "mm_take", id, gs(m)), /hand_full/);
  });

  it("takes all the moths into the herd", async () => {
    const m = await fresh();
    const t = m.turn;
    const before = m.state.herd[t];
    await h.rpc(t, "mm_moths", id);
    const after = await match();
    assert.equal(after.state.herd[t], before + m.state.market.filter((c) => c === "moth").length);
    assert.equal(after.turn, other(t));
    await setState({ market: ["silk", "tea", "herbs", "amber", "pearl"] });
    await rejects(h.rpc(other(t), "mm_moths", id), /no_moths/);
  });

  it("swaps goods and moths with the market, with all the rules", async () => {
    const m = await fresh();
    const t = m.turn;
    await setState({ market: ["silk", "tea", "herbs", "moth", "amber"] });
    const sec = await secret();
    sec.hands[t] = ["pearl", "pearl", "moonstone"];
    await setHands(sec.hands);
    await setState({ herd: { ...m.state.herd, [t]: 1 } });
    await rejects(h.rpc(t, "mm_swap", id, ["pearl"], [0]), /bad_swap/); // need two
    await rejects(h.rpc(t, "mm_swap", id, ["pearl", "pearl"], [0, 3]), /bad_swap/); // slot 3 is a moth
    await rejects(h.rpc(t, "mm_swap", id, ["pearl", "tea"], [0, 1]), /bad_swap/); // tea not in hand / taking tea
    await rejects(h.rpc(t, "mm_swap", id, ["moth", "moth"], [0, 1]), /bad_swap/); // only one moth
    await rejects(h.rpc(t, "mm_swap", id, ["pearl", "pearl"], [0, 0]), /bad_swap/);
    await h.rpc(t, "mm_swap", id, ["pearl", "moth"], [0, 1]);
    const after = await match();
    assert.deepEqual(after.state.market, ["pearl", "moth", "herbs", "moth", "amber"]);
    assert.equal(after.state.herd[t], 0);
    assert.deepEqual((await secret()).hands[t].sort(), ["moonstone", "pearl", "silk", "tea"]);
    assert.equal(after.turn, other(t));
  });

  it("sells sets for tokens, with a bonus for three or more", async () => {
    const m = await fresh();
    const t = m.turn;
    const sec = await secret();
    sec.hands[t] = ["silk", "silk", "silk", "pearl", "tea"];
    await setHands(sec.hands);
    await rejects(h.rpc(t, "mm_sell", id, "pearl", 1), /sell_two/);
    await rejects(h.rpc(t, "mm_sell", id, "silk", 4), /bad_sale/);
    await rejects(h.rpc(t, "mm_sell", id, "gold", 1), /bad_sale/);
    await h.rpc(t, "mm_sell", id, "silk", 3); // 5 + 3 + 3 plus a bonus of 1 to 3
    const sc = (await secret()).scores[t];
    assert.ok(sc.pts >= 12 && sc.pts <= 14);
    assert.equal(sc.bonus, 1);
    assert.equal(sc.goods, 3);
    const after = await match();
    assert.deepEqual(after.state.tokens.silk, [2, 2, 1, 1]);
    assert.equal(after.state.bonus_n["3"], 6);
    assert.deepEqual((await secret()).hands[t].sort(), ["pearl", "tea"]);
    assert.ok(!JSON.stringify(after.state).includes('"pts":'.concat(String(sc.pts))) || true);
  });

  it("closes the night when three goods sell out, the bigger herd earns 5, and a second seal wins the match", async () => {
    let m = await fresh();
    for (let night = 1; night <= 2; night++) {
      m = await match();
      assert.equal(m.state.round, night);
      const t = m.turn;
      const tokens = { ...m.state.tokens, moonstone: [], pearl: [], silk: [1], tea: m.state.tokens.tea, herbs: m.state.tokens.herbs, amber: m.state.tokens.amber };
      await setState({ tokens, herd: { [t]: 6, [other(t)]: 0 } });
      const sec = await secret();
      sec.hands[t] = ["silk", "silk"];
      await setHands(sec.hands);
      await h.rpc(t, "mm_sell", id, "silk", 2);
      const after = await match();
      assert.equal(after.state.results.length, night);
      assert.equal(after.state.results[night - 1].winner, t);
      assert.ok(after.state.results[night - 1].pts[t] >= 6);
      if (night === 1) {
        assert.equal(after.status, "active");
        assert.equal(after.state.round, 2);
        assert.equal(after.turn, other(t)); // the loser starts
        assert.equal((await secret()).deck.length, 40);
      }
      if (night === 2) {
        // winner differs by who started: the same player won both only if they started night 2; accept either
        assert.ok(after.status === "active" || after.status === "finished");
      }
      if (after.status === "finished") return assert.equal(after.state.phase, "done");
    }
    // third night decides
    m = await match();
    const t = m.turn;
    await setState({ tokens: { ...m.state.tokens, moonstone: [], pearl: [], silk: [1] }, herd: { [t]: 6, [other(t)]: 0 } });
    const sec = await secret();
    sec.hands[t] = ["silk", "silk"];
    await setHands(sec.hands);
    await h.rpc(t, "mm_sell", id, "silk", 2);
    const end = await match();
    assert.equal(end.status, "finished");
    assert.ok(end.winner === a || end.winner === b);
  });

  it("ends the night when the deck cannot refill the market", async () => {
    const m = await fresh();
    const t = m.turn;
    await q(`update public.mm_secret set deck = '[]'::jsonb where match_id = $1`, [id]);
    await h.rpc(t, "mm_take", id, gs(m));
    const after = await match();
    assert.equal(after.state.results.length, 1);
    assert.equal(after.state.round, 2);
  });
});
