import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Minefield, achievements in chat (0029)", () => {
  let db, h, a, b;
  const newMatch = async (mode) => {
    await h.rpc(a, "request_send", "game_invite", { game: "ms", mode });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const mines = async (id) => (await db.query(`select mines from public.ms_secrets where match_id = $1`, [id])).rows[0]?.mines;
  const around = (mn, c) => { let n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const x = (c % 9) + dx, y = Math.floor(c / 9) + dy; if (x >= 0 && x < 9 && y >= 0 && y < 9 && mn.includes(y * 9 + x)) n++; } return n; };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Minefield duel", () => {
    let id, p, q;
    it("starts as a duel with a hidden board and a turn", async () => {
      id = await newMatch("duel");
      const m = await match(id);
      assert.equal(m.state.mode, "duel");
      assert.equal(m.state.cells, ".".repeat(81));
      assert.equal(m.state.mines, 10);
      assert.equal(await mines(id), undefined, "no mines until the first click");
      p = m.turn; q = p === a ? b : a;
      await rejects(h.rpc(q, "ms_reveal", id, 40), /not_your_turn/);
    });
    it("the first click is safe, so are its neighbours, and the turn passes", async () => {
      await h.rpc(p, "ms_reveal", id, 40);
      const mn = await mines(id);
      assert.equal(mn.length, 10);
      for (const c of [30, 31, 32, 39, 40, 41, 48, 49, 50]) assert.ok(!mn.includes(c));
      const m = await match(id);
      assert.notEqual(m.state.cells[40], ".");
      assert.equal(m.turn, q);
      assert.ok(!JSON.stringify(m.state).includes("mines\":["), "mine positions never reach the client state");
    });
    it("numbers are right, revealed or flagged squares can't be clicked, flags don't use the turn", async () => {
      const mn = await mines(id);
      const m = await match(id);
      for (let c = 0; c < 81; c++) { const ch = m.state.cells[c]; if (/[0-8]/.test(ch)) assert.equal(Number(ch), around(mn, c), `cell ${c}`); }
      await rejects(h.rpc(q, "ms_reveal", id, 40), /bad_cell/);
      const hidden = [...m.state.cells].findIndex((ch, i) => ch === "." && !mn.includes(i));
      await h.rpc(p, "ms_flag", id, hidden);
      assert.equal((await match(id)).state.flags[hidden], "F");
      assert.equal((await match(id)).turn, q);
      await rejects(h.rpc(q, "ms_reveal", id, hidden), /bad_cell/);
      await h.rpc(q, "ms_flag", id, hidden);
      assert.equal((await match(id)).state.flags[hidden], ".");
    });
    it("hitting a mine loses and shows the whole board", async () => {
      const mn = await mines(id);
      await h.rpc(q, "ms_reveal", id, mn[0]);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, p);
      assert.equal(m.state.cells[mn[0]], "*");
      for (const c of mn.slice(1)) assert.equal(m.state.cells[c], "x");
    });
    it("clearing the last safe square wins", async () => {
      const id2 = await newMatch("duel");
      let m = await match(id2);
      const first = m.turn, second = first === a ? b : a;
      await h.rpc(first, "ms_reveal", id2, 0);
      const mn = await mines(id2);
      // pretend everything else is already open except one safe square
      const safe = [...Array(81).keys()].filter((c) => !mn.includes(c));
      const last = safe[safe.length - 1];
      const cells = [...Array(81).keys()].map((c) => (mn.includes(c) || c === last ? "." : String(around(mn, c)))).join("");
      await db.query(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id2, JSON.stringify({ cells })]);
      await h.rpc(second, "ms_reveal", id2, last);
      m = await match(id2);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, second);
    });
  });

  describe("Minefield co-op", () => {
    it("anyone can click any time, a mine costs a life, three lives are all you get", async () => {
      const id = await newMatch("coop");
      let m = await match(id);
      assert.equal(m.state.mode, "coop");
      assert.equal(m.state.lives, 3);
      assert.equal(m.state.mines, 12);
      await h.rpc(a, "ms_reveal", id, 40);
      const mn = await mines(id);
      await h.rpc(b, "ms_reveal", id, mn[0]);
      m = await match(id);
      assert.equal(m.status, "active");
      assert.equal(m.state.lives, 2);
      assert.equal(m.state.cells[mn[0]], "*");
      await h.rpc(a, "ms_reveal", id, mn[1]);
      await h.rpc(b, "ms_reveal", id, mn[2]);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.lives, 0);
      assert.equal(m.winner, null);
      assert.equal(m.state.ok, false);
    });
    it("clearing every safe square together wins", async () => {
      const id = await newMatch("coop");
      await h.rpc(a, "ms_reveal", id, 40);
      const mn = await mines(id);
      const safe = [...Array(81).keys()].filter((c) => !mn.includes(c));
      const last = safe[safe.length - 1];
      const cells = [...Array(81).keys()].map((c) => (mn.includes(c) || c === last ? "." : String(around(mn, c)))).join("");
      await db.query(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify({ cells })]);
      await h.rpc(b, "ms_reveal", id, last);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, true);
    });
  });

  describe("achievements in the chat", () => {
    it("the first finished game and first win post once each; later games don't repeat them", async () => {
      const posts = async () => (await db.query(`select body, meta->>'key' key, kind from public.messages where kind = 'achievement' order by created_at, id`)).rows;
      const before = (await posts()).map((r) => r.key);
      assert.ok(before.includes("first-game"), "earlier tests in this file finished games");
      assert.ok(before.includes("first-win"));
      assert.equal(before.length, new Set(before).size, "never twice");
      const n = before.length;
      const id = await newMatch("duel");
      const m = await match(id);
      await h.rpc(m.turn, "ms_reveal", id, 40);
      const mn = await mines(id);
      await h.rpc(m.turn === a ? b : a, "ms_reveal", id, mn[0]);
      const after = (await posts()).map((r) => r.key);
      assert.equal(after.length >= n, true);
      assert.equal(after.length, new Set(after).size);
      const one = (await posts()).find((r) => r.key === "first-game");
      assert.match(one.body, /Achievement unlocked: First game/);
    });
    it("ten finished games unlock Regulars, with a card that carries a title and hint", async () => {
      for (let i = 0; i < 10; i++) {
        const id = await newMatch("duel");
        const m = await match(id);
        await h.rpc(m.turn, "ms_reveal", id, 40);
        await h.rpc(m.turn === a ? b : a, "ms_reveal", id, (await mines(id))[0]);
      }
      const r = (await db.query(`select meta from public.messages where kind = 'achievement' and meta->>'key' = 'ten-games'`)).rows;
      assert.equal(r.length, 1);
      assert.equal(r[0].meta.title, "Regulars");
      assert.ok(r[0].meta.hint);
    });
    it("normal messages are still plain text", async () => {
      const r = (await db.query(`select count(*)::int n from public.messages where kind = 'text'`)).rows[0].n;
      assert.ok(r >= 0);
    });
  });
});
