import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Snakes and Ladders, Ludo, Bingo (0025)", () => {
  let db, h, a, b;
  const newMatch = async (game) => {
    await h.rpc(a, "request_send", "game_invite", { game });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const other = (m, u) => (u === m.player_a ? m.player_b : m.player_a);
  const setState = (id, patch) => db.query(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Snakes and Ladders", () => {
    it("the board has the right jumps", async () => {
      const j = async (n) => (await db.query(`select public.sl_jump($1) v`, [n])).rows[0].v;
      assert.equal(await j(4), 14);
      assert.equal(await j(98), 78);
      assert.equal(await j(80), 100);
      assert.equal(await j(5), 5);
    });
    it("only the player whose turn it is can roll; a roll moves them", async () => {
      const id = await newMatch("sl");
      const m = await match(id);
      const p = m.turn, q = other(m, p);
      await rejects(h.rpc(q, "sl_roll", id), /not_your_turn/);
      await h.rpc(p, "sl_roll", id);
      const m2 = await match(id);
      const last = m2.state.last;
      assert.ok(last.roll >= 1 && last.roll <= 6);
      assert.equal(m2.state.pos[p], last.to);
      assert.equal(m2.turn, last.roll === 6 ? p : q);
    });
    it("needs an exact roll to finish and wins on 100", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'sl' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      await setState(id, { map: 0, pos: { [p]: 99, [q]: 10 } });
      let won = false;
      for (let i = 0; i < 80 && !won; i++) {
        m = await match(id);
        if (m.status !== "active") break;
        const who = m.turn;
        if (who !== p) { await setState(id, { pos: { ...m.state.pos, [q]: 10 } }); await db.query(`update public.game_matches set turn = $2 where id = $1`, [id, p]); continue; }
        await h.rpc(p, "sl_roll", id);
        m = await match(id);
        if (m.state.last.kind === "bounce") assert.equal(m.state.pos[p], 99);
        if (m.status === "finished") won = true;
        else await setState(id, { pos: { ...m.state.pos, [p]: 99 } });
      }
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, p);
    });
  });

  describe("Ludo", () => {
    const setTokens = (id, p, q, tp, tq, turn, phase = "roll", roll = null) =>
      db.query(`update public.game_matches set turn = $2, state = state || jsonb_build_object('tokens', jsonb_build_object($3::text, $5::jsonb, $4::text, $6::jsonb), 'phase', $7::text, 'roll', $8::int) where id = $1`,
        [id, turn, p, q, JSON.stringify(tp), JSON.stringify(tq), phase, roll]);
    let id, p, q;
    it("starts with everyone in the yard, rolling comes first", async () => {
      id = await newMatch("ld");
      const m = await match(id);
      p = m.turn; q = other(m, p);
      assert.deepEqual(m.state.tokens[p], [-1, -1, -1, -1]);
      await rejects(h.rpc(p, "ld_move", id, 0), /wrong_phase/);
      await rejects(h.rpc(q, "ld_roll", id), /not_your_turn/);
    });
    it("a roll with no legal move passes the turn; a one or a six brings a token out (a six keeps the turn)", async () => {
      let sawPass = false, sawSix = false, sawOne = false;
      for (let i = 0; i < 300 && !(sawPass && sawSix && sawOne); i++) {
        await setTokens(id, p, q, [-1, -1, -1, -1], [-1, -1, -1, -1], p);
        await h.rpc(p, "ld_roll", id);
        let m = await match(id);
        if (m.state.last.kind === "nomove") { sawPass = true; assert.equal(m.turn, q); assert.ok(![1, 6].includes(m.state.last.roll)); }
        else {
          const roll = m.state.roll;
          assert.ok(roll === 6 || roll === 1);
          await h.rpc(p, "ld_move", id, 2); m = await match(id);
          assert.deepEqual(m.state.tokens[p], [-1, -1, 0, -1]);
          assert.equal(m.turn, roll === 6 ? p : q);
          if (roll === 6) sawSix = true; else sawOne = true;
        }
      }
      assert.ok(sawPass && sawSix && sawOne);
    });
    it("captures on a normal square, but not on a safe one", async () => {
      // p's token at progress 3 (cell 3); rolling 4 lands on cell 7. q's token (side 1) at progress 33 sits on cell (26+33)%52 = 7.
      await setTokens(id, p, q, [3, -1, -1, -1], [33, -1, -1, -1], p, "move", 4);
      await h.rpc(p, "ld_move", id, 0);
      let m = await match(id);
      assert.deepEqual(m.state.tokens[q], [-1, -1, -1, -1]);
      assert.equal(m.state.last.captured, 1);
      assert.equal(m.turn, p, "a capture earns another roll");
      // cell 8 is safe: p at 4 rolls 4 -> cell 8, q's token at progress 34 stays
      await setTokens(id, p, q, [4, -1, -1, -1], [34, -1, -1, -1], p, "move", 4);
      await h.rpc(p, "ld_move", id, 0);
      m = await match(id);
      assert.deepEqual(m.state.tokens[q], [34, -1, -1, -1]);
      assert.equal(m.turn, q);
    });
    it("rejects illegal tokens and overshooting the home", async () => {
      await setTokens(id, p, q, [55, -1, 20, 57], [-1, -1, -1, -1], p, "move", 3);
      await rejects(h.rpc(p, "ld_move", id, 0), /no_fit/);   // 55 + 3 = 58 > 57
      await rejects(h.rpc(p, "ld_move", id, 1), /no_fit/);   // in the yard without a one or a six
      await rejects(h.rpc(p, "ld_move", id, 3), /no_fit/);   // already home
      await h.rpc(p, "ld_move", id, 2);
      assert.equal((await match(id)).state.tokens[p][2], 23);
    });
    it("all four home wins", async () => {
      await setTokens(id, p, q, [57, 57, 57, 56], [-1, -1, -1, -1], p, "move", 1);
      await h.rpc(p, "ld_move", id, 3);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, p);
    });
  });

  describe("Bingo", () => {
    it("deals each player a private valid card, and the balls come out on a timer", async () => {
      const id = await newMatch("bg");
      const ca = await h.rpc(a, "bg_card", id), cb = await h.rpc(b, "bg_card", id);
      for (const card of [ca, cb]) {
        assert.equal(card.length, 25);
        assert.equal(card[12], 0);
        for (let c = 0; c < 5; c++) {
          const col = [0, 1, 2, 3, 4].map((r) => card[r * 5 + c]).filter((n) => n !== 0);
          assert.equal(new Set(col).size, col.length);
          for (const n of col) assert.ok(n > c * 15 && n <= c * 15 + 15);
        }
      }
      assert.notDeepEqual(ca, cb);
      const m = await match(id);
      assert.equal(JSON.stringify(m.state).includes('"card"'), false);
      await h.rpc(a, "bg_draw", id);
      assert.equal((await match(id)).state.called.length, 0, "not due yet");
      await db.query(`update public.game_matches set state = jsonb_set(state, '{next_at}', '0') where id = $1`, [id]);
      await h.rpc(a, "bg_draw", id);
      await h.rpc(b, "bg_draw", id);
      const after = await match(id);
      assert.equal(after.state.called.length, 1, "only one ball per timer");
      const gap = after.state.next_at - Date.now() / 1000;
      assert.ok(gap > 6 && gap <= 8.5, `the next ball is about 8 seconds away (${gap})`);
    });
    it("a false Bingo is refused; a real line wins", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'bg' and status = 'active'`)).rows[0].id;
      await rejects(h.rpc(a, "bg_claim", id), /not_yet/);
      const card = (await h.rpc(a, "bg_view", id)).card;
      const topRow = card.slice(0, 5);
      await db.query(`update public.game_matches set state = jsonb_set(state, '{called}', $2::jsonb) where id = $1`, [id, JSON.stringify(topRow)]);
      await rejects(h.rpc(b, "bg_claim", id), /not_yet/);
      await rejects(h.rpc(a, "bg_claim", id), /not_yet/); // called, but not marked yet
      const other = card.find((n) => n > 0 && !topRow.includes(n));
      await rejects(h.rpc(a, "bg_mark", id, other), /not_called/);
      await rejects(h.rpc(a, "bg_mark", id, 76), /not_on_card/);
      for (const n of topRow) if (n > 0) await h.rpc(a, "bg_mark", id, n);
      await h.rpc(a, "bg_mark", id, topRow.find((n) => n > 0)); // marking twice is harmless
      const view = await h.rpc(a, "bg_view", id);
      assert.deepEqual(view.card, card);
      assert.equal(view.marks.length, topRow.filter((n) => n > 0).length);
      await h.rpc(a, "bg_claim", id);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, a);
    });
    it("the free square counts toward the diagonal", async () => {
      const r = await db.query(`select public.bg_has_line($1::jsonb, $2::jsonb) v`, [JSON.stringify([1,0,0,0,0, 0,2,0,0,0, 0,0,0,0,0, 0,0,0,3,0, 0,0,0,0,4].map((n, i) => (i === 12 ? 0 : n === 0 ? 70 + i : n))), JSON.stringify([1, 2, 3, 4])]);
      assert.equal(r.rows[0].v, true);
    });
  });
});

describe("Snakes and Ladders boards (0027)", () => {
  it("each match gets one of three boards and jumps follow it", async () => {
    const db = await createDb();
    const h = helpers(db);
    const a = await h.signup("a@t.dev", "Taher");
    const b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    const seen = new Set();
    for (let i = 0; i < 24; i++) {
      await h.rpc(a, "request_send", "game_invite", { game: "sl" });
      const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
      const id = await h.rpc(b, "game_accept_invite", req);
      const m = (await db.query(`select state from public.game_matches where id = $1`, [id])).rows[0];
      assert.ok([0, 1, 2].includes(m.state.map));
      seen.add(m.state.map);
    }
    assert.equal(seen.size, 3, "all three boards show up");
    assert.equal((await db.query(`select public.sl_jump(1, 3) v`)).rows[0].v, 22);
    assert.equal((await db.query(`select public.sl_jump(2, 99) v`)).rows[0].v, 41);
    assert.equal((await db.query(`select public.sl_jump(0, 4) v`)).rows[0].v, 14);
    assert.equal((await db.query(`select public.sl_jump(2, 4) v`)).rows[0].v, 4);
  });
});
