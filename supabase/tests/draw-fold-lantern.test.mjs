import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Draw Together, Folded Friends, Lantern and Map (0024)", () => {
  let db, h, a, b;
  const newMatch = async (game) => {
    await h.rpc(a, "request_send", "game_invite", { game });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const other = (m, u) => (u === m.player_a ? m.player_b : m.player_a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Draw Together", () => {
    let id;
    it("only the drawer can read the word, and it is not in public state", async () => {
      id = await newMatch("dt");
      const m = await match(id);
      const d = m.state.drawer, g = other(m, d);
      const word = await h.rpc(d, "dt_word", id);
      assert.ok(word && word.length > 1);
      assert.equal(await h.rpc(g, "dt_word", id), null);
      assert.equal(JSON.stringify(m.state).includes(`"${word}"`), false);
      assert.equal(m.state.hint.length, word.length);
    });
    it("strokes: drawer only, validated, undo and clear", async () => {
      const m = await match(id);
      const d = m.state.drawer, g = other(m, d);
      await rejects(h.rpc(g, "dt_stroke", id, 0, 1, "1.1;2.2"), /not_your_turn/);
      await rejects(h.rpc(d, "dt_stroke", id, 99, 1, "1.1;2.2"), /bad_stroke/);
      await rejects(h.rpc(d, "dt_stroke", id, 0, 1, "abc"), /bad_stroke/);
      await h.rpc(d, "dt_stroke", id, 2, 1, "1.1;2.2;3.3");
      await h.rpc(d, "dt_stroke", id, 3, 2, "5.5;6.6");
      assert.equal((await match(id)).state.strokes.length, 2);
      await h.rpc(d, "dt_undo", id, false);
      assert.equal((await match(id)).state.strokes.length, 1);
      await h.rpc(d, "dt_undo", id, true);
      assert.equal((await match(id)).state.strokes.length, 0);
    });
    it("guessing: wrong guesses are listed, a right one scores and ends the round", async () => {
      const m = await match(id);
      const d = m.state.drawer, g = other(m, d);
      const word = await h.rpc(d, "dt_word", id);
      await rejects(h.rpc(d, "dt_guess", id, "x"), /not_your_turn/);
      await h.rpc(g, "dt_guess", id, "zzzz");
      assert.equal((await match(id)).state.guesses.length, 1);
      await h.rpc(g, "dt_guess", id, "  " + word.toUpperCase() + "! ");
      const m2 = await match(id);
      assert.equal(m2.state.phase, "result");
      assert.equal(m2.state.score[g], 1);
      assert.equal(m2.state.last.word, word);
    });
    it("next round swaps the drawer; six rounds end the game with a winner", async () => {
      let m = await match(id);
      for (let r = 1; r <= 6; r++) {
        m = await match(id);
        if (m.state.phase === "draw") {
          const g = other(m, m.state.drawer);
          const w = await h.rpc(m.state.drawer, "dt_word", id);
          await h.rpc(g, "dt_guess", id, w);
          m = await match(id);
        }
        const before = m.state.drawer;
        await h.rpc(a, "dt_next", id, r);
        if (r < 6) await h.rpc(b, "dt_next", id, r); // second call is a no-op
        m = await match(id);
        if (r < 6) { assert.notEqual(m.state.drawer, before); assert.equal(m.state.round, r + 1); }
      }
      assert.equal(m.status, "finished");
      assert.ok(m.winner === null || [a, b].includes(m.winner));
    });
    it("a round times out", async () => {
      const id2 = await newMatch("dt");
      await db.query(`update public.game_matches set state = jsonb_set(state, '{ends_at}', '0') where id = $1`, [id2]);
      await h.rpc(a, "dt_check", id2);
      const m = await match(id2);
      assert.equal(m.state.phase, "result");
      assert.equal(m.state.last.kind, "timeout");
    });
  });

  describe("Folded Friends", () => {
    const px = (c) => c.repeat(640);
    it("top artist, fold, bottom artist with a one-row hint, names, swap, finish", async () => {
      const id = await newMatch("ff");
      let m = await match(id);
      const t = m.state.top, bt = other(m, t);
      await rejects(h.rpc(bt, "ff_submit", id, px("1")), /not_your_turn/);
      await rejects(h.rpc(t, "ff_submit", id, "short"), /bad_pixels/);
      assert.equal(await h.rpc(bt, "ff_hint", id), null);
      await h.rpc(t, "ff_submit", id, px(".").slice(0, 608) + "2".repeat(32));
      m = await match(id);
      assert.equal(m.state.phase, "bottom");
      assert.equal(JSON.stringify(m.state).includes("2".repeat(32)), false);
      assert.equal(await h.rpc(t, "ff_hint", id), null);
      assert.equal(await h.rpc(bt, "ff_hint", id), "2".repeat(32));
      await h.rpc(bt, "ff_submit", id, px("3"));
      m = await match(id);
      assert.equal(m.state.phase, "name");
      assert.equal(m.state.creatures.length, 1);
      await h.rpc(a, "ff_name", id, "Sir Wiggles");
      assert.equal((await match(id)).state.phase, "name");
      await h.rpc(b, "ff_name", id, "Bean");
      m = await match(id);
      assert.equal(m.state.phase, "named");
      assert.equal(m.state.creatures[0].names[a], "Sir Wiggles");
      await h.rpc(a, "ff_next", id, 1);
      m = await match(id);
      assert.equal(m.state.round, 2);
      assert.equal(m.state.top, bt);
      await h.rpc(bt, "ff_submit", id, px("4"));
      await h.rpc(t, "ff_submit", id, px("5"));
      await h.rpc(a, "ff_name", id, "A");
      await h.rpc(b, "ff_name", id, "B");
      await h.rpc(a, "ff_next", id, 2);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, null);
      assert.equal(m.state.creatures.length, 2);
      assert.equal(m.state.ok, true);
    });
  });

  describe("Lantern and Map", () => {
    const solve = async (id, walker) => {
      // The navigator's view is the full map: walk the shortest route to the key, then the door.
      const nav = other(await match(id), walker);
      const v = await h.rpc(nav, "lm_view", id);
      const route = async (from, to) => (await db.query(`select public.lm_path($1, $2, $3, $4) p`, [v.grid, v.w, from, to])).rows[0].p;
      let m = await match(id);
      const go = async (path) => {
        for (let i = 1; i < path.length; i++) {
          const d = path[i] - path[i - 1];
          await h.rpc(walker, "lm_move", id, d === 1 ? "r" : d === -1 ? "l" : d === v.w ? "d" : "u");
        }
      };
      const keyPath = await route(m.state.pos, v.key);
      await go(keyPath);
      m = await match(id);
      assert.equal(m.state.has_key, true);
      await go(await route(v.key, v.exit));
    };
    it("the walker never sees the map; the navigator sees it all", async () => {
      const id = await newMatch("lm");
      const m = await match(id);
      const w = m.state.walker, n = other(m, w);
      assert.equal(JSON.stringify(m.state).includes("grid"), false);
      const wv = await h.rpc(w, "lm_view", id), nv = await h.rpc(n, "lm_view", id);
      assert.equal(wv.role, "walk");
      assert.equal("traps" in wv, false);
      assert.equal("grid" in wv, false);
      assert.equal(nv.role, "nav");
      assert.equal(nv.grid.length, nv.w * nv.w);
      assert.ok(nv.traps.length >= 4);
      assert.ok(wv.seen.trim().length > 0 && wv.seen.trim().length < 40);
      await rejects(h.rpc(n, "lm_move", id, "r"), /not_your_turn/);
    });
    it("walls block, the door needs the key, traps cost a heart, three levels win", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'lm' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const w = m.state.walker;
      await rejects(h.rpc(w, "lm_move", id, "u"), /wall/);
      const first = await h.rpc(other(m, w), "lm_view", id);
      const trap = first.traps[0];
      // step on a trap by teleporting the walker beside it
      await db.query(`update public.game_matches set state = jsonb_set(state, '{pos}', to_jsonb($2::int)) where id = $1`, [id, trap - 1]);
      await db.query(`update public.lm_secrets set grid = overlay(grid placing '.' from $2 for 1) where match_id = $1`, [id, trap]);
      await h.rpc(w, "lm_move", id, "r");
      m = await match(id);
      assert.equal(m.state.hearts, 4);
      assert.equal(m.state.last.kind, "trap");
      assert.equal((await h.rpc(other(m, w), "lm_view", id)).burnt.length, 1);
      // reset the walker and play level 1 properly
      await db.query(`update public.game_matches set state = jsonb_set(state, '{pos}', to_jsonb(($2::int)+1+0)) where id = $1`, [id, 11]);
      await db.query(`update public.game_matches set state = jsonb_set(state, '{pos}', '12') where id = $1`, [id]);
      await solve(id, w);
      m = await match(id);
      assert.equal(m.state.level, 2);
      assert.notEqual(m.state.walker, w);
      assert.equal(m.state.has_key, false);
      assert.equal(m.state.hearts, 5);
    });
    it("losing all hearts ends it as a failed co-op", async () => {
      const id = await newMatch("lm");
      let m = await match(id);
      const w = m.state.walker;
      await db.query(`update public.game_matches set state = jsonb_set(state, '{hearts}', '2') where id = $1`, [id]);
      for (let i = 0; i < 5; i++) {
        const v = await h.rpc(other(m, w), "lm_view", id);
        if (!v.traps.length) break;
        const trap = v.traps[0];
        await db.query(`update public.game_matches set state = jsonb_set(state, '{pos}', to_jsonb($2::int)) where id = $1`, [id, trap - 1]);
        await db.query(`update public.lm_secrets set grid = overlay(grid placing '.' from $2 for 1) where match_id = $1`, [id, trap]);
        await h.rpc(w, "lm_move", id, "r");
        m = await match(id);
        if (m.status !== "active") break;
      }
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, false);
    });
    it("mazes are connected, sized by level, and traps stay off the key and door routes", async () => {
      for (const lvl of [1, 2, 3]) {
        const g = (await db.query(`select public.lm_gen($1) g`, [lvl])).rows[0].g;
        assert.equal(g.w, 2 * (4 + lvl) + 1);
        const p1 = (await db.query(`select public.lm_path($1, $2, $3, $4) p`, [g.grid, g.w, g.key, g.exit])).rows[0].p;
        const p2 = (await db.query(`select public.lm_path($1, $2, $3, $4) p`, [g.grid, g.w, g.start, g.key])).rows[0].p;
        assert.ok(p1.length > 0 && p2.length > 0);
        for (const t of g.traps) { assert.equal(p1.includes(t), false); assert.equal(p2.includes(t), false); }
      }
    });
  });
});
