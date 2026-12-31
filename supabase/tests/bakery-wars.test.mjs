import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Bakery Wars (0062)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const secret = async () => (await q(`select * from public.bw_secret where match_id = $1`, [id]))[0];
  const setSecret = (players) => q(`update public.bw_secret set players = $2::jsonb where match_id = $1`, [id, JSON.stringify(players)]);
  const setState = (patch) => q(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "bw" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const mover = async () => (await match()).turn;
  const other = (u) => (u === a ? b : a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("deals ten-card decks, five-card hands, a market and three orders", async () => {
    const m = await fresh();
    const sec = await secret();
    for (const u of [a, b]) {
      const p = sec.players[u];
      assert.equal(p.hand.length, 5);
      assert.equal(p.deck.length, 5);
      assert.equal([...p.hand, ...p.deck].filter((c) => c === "flour").length, 7);
    }
    assert.equal(m.state.market.length, 5);
    assert.equal(m.state.market_n, 24);
    assert.equal(m.state.orders.length, 3);
    assert.equal(m.state.target, 25);
    assert.ok([0, 1, 2].includes(m.state.rush));
    assert.ok(m.turn === a || m.turn === b);
    assert.ok((await q(`select public.arcade_game_count() as n`))[0].n >= 37);
  });

  it("shows only your own hand and keeps the secrets locked", async () => {
    await fresh();
    const sec = await secret();
    assert.deepEqual(await h.rpc(a, "bw_view", id), sec.players[a].hand);
    assert.deepEqual(await h.rpc(b, "bw_view", id), sec.players[b].hand);
    await rejects(h.as(a, () => db.query(`select * from public.bw_secret`)), /./);
    const m = await match();
    assert.ok(!("hand" in m.state) && !("players" in m.state));
    assert.equal(m.state.hand_n[a], 5);
    await rejects(h.rpc(a, "bw_view", "00000000-0000-0000-0000-000000000000"), /no_such_match/);
    await rejects(h.anon("bw_view", id), /./);
  });

  it("lets you buy only what your coins cover, on your own turn", async () => {
    await fresh();
    const t = await mover();
    await rejects(h.rpc(other(t), "bw_buy", id, 0), /not_your_turn/);
    await rejects(h.rpc(t, "bw_buy", id, 9), /bad_slot/);
    const sec = await secret();
    sec.players[t].hand = ["flour", "flour", "sugar", "flour", "flour"]; // 5 coins
    await setSecret(sec.players);
    await setState({ market: ["cream", "butter", "cocoa", "egg", "honey"] });
    await h.rpc(t, "bw_buy", id, 0); // cream costs 4
    await rejects(h.rpc(t, "bw_buy", id, 4), /cant_afford/); // honey costs 4, only 1 left
    await h.rpc(t, "bw_buy", id, 1).then(
      () => assert.fail("butter costs 2, one coin left"),
      (e) => assert.match(String(e.message), /cant_afford/),
    );
    const m = await match();
    assert.equal(m.state.spent, 4);
    assert.equal(m.state.market_n, 23);
    assert.equal(typeof m.state.market[0], "string");
    const after = await secret();
    assert.ok(after.players[t].discard.includes("cream"));
  });

  it("bakes an exact recipe, scores it, adds the Lunch Rush bonus and removes the cards", async () => {
    await fresh();
    const t = await mover();
    const sec = await secret();
    sec.players[t].hand = ["flour", "butter", "sugar", "flour", "egg"];
    await setSecret(sec.players);
    await setState({ orders: [{ k: "roll", pts: 2, need: ["flour", "butter"] }, { k: "cookie", pts: 3, need: ["flour", "sugar", "butter"] }, { k: "pancakes", pts: 4, need: ["flour", "egg", "butter"] }], rush: 0 });
    await rejects(h.rpc(other(t), "bw_bake", id, 0, [0, 1]), /not_your_turn/);
    await rejects(h.rpc(t, "bw_bake", id, 0, [0, 2]), /bad_recipe/);
    await rejects(h.rpc(t, "bw_bake", id, 0, [0, 0]), /bad_recipe/);
    await rejects(h.rpc(t, "bw_bake", id, 0, [0, 1, 2]), /bad_recipe/);
    await rejects(h.rpc(t, "bw_bake", id, 0, [0, 9]), /bad_recipe/);
    await rejects(h.rpc(t, "bw_bake", id, 7, [0, 1]), /bad_slot/);
    await h.rpc(t, "bw_bake", id, 0, [0, 1]);
    let m = await match();
    assert.equal(m.state.score[t], 5); // 2 + 3 rush
    assert.equal(m.state.baked[t], 1);
    assert.equal(m.state.rush, null);
    assert.equal(m.state.last.rush, true);
    assert.equal(m.state.orders.length, 3);
    assert.notEqual(m.state.orders[0].k, "roll");
    const after = await secret();
    assert.deepEqual(after.players[t].hand, ["sugar", "flour", "egg"]);
    assert.ok(![...after.players[t].deck, ...after.players[t].discard].includes("butter"));
    // second bake without rush
    await h.rpc(t, "bw_bake", id, 1, [2, 0, 1]).catch((e) => assert.match(String(e.message), /bad_recipe/));
    m = await match();
    assert.equal(m.state.score[t], 5);
  });

  it("will not let you bake away coins you already spent", async () => {
    await fresh();
    const t = await mover();
    const sec = await secret();
    sec.players[t].hand = ["flour", "flour", "sugar", "flour", "flour"];
    await setSecret(sec.players);
    await setState({ market: ["butter", "egg", "cocoa", "berries", "almond"], orders: [{ k: "roll", pts: 2, need: ["flour", "butter"] }, null, null], spent: 4, rush: null });
    // hand holds only flour, so a recipe needing butter is not possible; use a custom order of flour+sugar
    await setState({ orders: [{ k: "x", pts: 2, need: ["flour", "sugar"] }, null, null] });
    await rejects(h.rpc(t, "bw_bake", id, 0, [0, 2]), /need_coins/);
  });

  it("ends a turn with a fresh five, reshuffling the discard when the deck runs out", async () => {
    await fresh();
    const t = await mover();
    await rejects(h.rpc(other(t), "bw_end", id), /not_your_turn/);
    const sec = await secret();
    sec.players[t] = { deck: ["flour"], hand: ["flour", "flour", "sugar", "flour", "flour"], discard: ["sugar", "sugar", "flour", "flour", "flour", "flour"] };
    await setSecret(sec.players);
    await h.rpc(t, "bw_end", id);
    const m = await match();
    assert.equal(m.turn, other(t));
    assert.equal(m.state.left[t], 9);
    assert.equal(m.state.spent, 0);
    const after = await secret();
    assert.equal(after.players[t].hand.length, 5);
    assert.equal(after.players[t].deck.length + after.players[t].hand.length + after.players[t].discard.length, 12);
  });

  it("finishes after the round that reaches 25, giving the other player a last turn", async () => {
    await fresh();
    const t = await mover();
    const o = other(t);
    const first = (await match()).state.first;
    await setState({ score: { [t]: 24, [o]: 10 }, closing: false, orders: [{ k: "x", pts: 2, need: ["flour", "sugar"] }, null, null], rush: null });
    const sec = await secret();
    sec.players[t].hand = ["flour", "sugar", "flour", "flour", "flour"];
    await setSecret(sec.players);
    await h.rpc(t, "bw_bake", id, 0, [0, 1]);
    assert.equal((await match()).state.closing, true);
    await h.rpc(t, "bw_end", id);
    if (t === first) {
      let m = await match();
      assert.equal(m.status, "active");
      assert.equal(m.turn, o);
      await h.rpc(o, "bw_end", id);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, t);
    assert.equal(m.state.phase, "done");
  });

  it("ends after ten turns each and calls a draw on equal scores", async () => {
    await fresh();
    await setState({ score: { [a]: 7, [b]: 7 } });
    for (let i = 0; i < 20; i++) {
      const t = await mover();
      await h.rpc(t, "bw_end", id);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, null);
  });

  it("leader wins when the turns run out", async () => {
    await fresh();
    await setState({ score: { [a]: 3, [b]: 9 } });
    for (let i = 0; i < 20; i++) await h.rpc(await mover(), "bw_end", id);
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, b);
  });

  it("rejects strangers and other games", async () => {
    await fresh();
    const c = await h.signup("c@t.dev", "Cee", await h.rpc(a, "create_invitation").catch(() => null)).catch(() => null);
    if (c) await rejects(h.rpc(c, "bw_end", id), /./);
    await rejects(h.anon("bw_end", id), /./);
  });
});
