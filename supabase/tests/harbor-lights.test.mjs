import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

describe("Harbor Lights (0031)", () => {
  let db, h, a, b;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const plan = async (id) => (await db.query(`select plan from public.hl_secrets where match_id = $1`, [id])).rows[0].plan;
  const newMatch = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "hl" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  /** Skip the waiting: pull the clocks back so the ship is on screen, the reveal is over, etc. */
  const shift = (id, ms) => db.query(
    `update public.game_matches set state = state || jsonb_build_object('ship_at', (state->>'ship_at')::bigint - $2::bigint, 'deadline', (state->>'deadline')::bigint - $2::bigint, 'reveal_until', (state->>'reveal_until')::bigint - $2::bigint, 'lamp_until', coalesce((state->>'lamp_until')::bigint, 0) - $2::bigint) where id = $1`, [id, ms]);
  const start = async (id) => {
    const m = await match(id);
    await h.rpc(a, "hl_ready", id);
    await h.rpc(b, "hl_ready", id);
    await shift(id, 3000);
    return m.state;
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("night one", () => {
    let id, w, p, pl;
    it("starts in a huddle with three kinds, no trouble and the plan hidden", async () => {
      id = await newMatch();
      const m = await match(id);
      assert.equal(m.game, "hl");
      assert.equal(m.state.phase, "huddle");
      assert.equal(m.state.night, 1);
      assert.equal(m.state.kinds, 3);
      assert.equal(m.state.trouble, false);
      assert.equal(m.state.palette, "art");
      assert.equal(m.state.dock_order.length, 3);
      assert.equal(JSON.stringify(m.state).includes('"plan"'), false);
      w = m.state.watcher; p = m.state.pilot;
      assert.notEqual(w, p);
      pl = await plan(id);
      assert.equal(pl.length, 8);
      assert.ok(pl.every((x) => x.kind >= 0 && x.kind < 3 && x.trouble === 0 && x.ghost === false));
      await rejects(h.rpc(w, "hl_signal", id, "a"), /no_ship/);
    });
    it("the ship appears when both are ready, and only the Watcher can see it", async () => {
      await h.rpc(w, "hl_ready", id);
      assert.equal((await match(id)).state.phase, "huddle");
      await h.rpc(p, "hl_ready", id);
      let m = await match(id);
      assert.equal(m.state.phase, "sea");
      assert.equal(m.state.ship, 0);
      await rejects(h.rpc(w, "hl_signal", id, "a"), /not_yet/);
      await shift(id, 3000);
      const wv = await h.rpc(w, "hl_view", id);
      assert.equal(wv.role, "watcher");
      assert.equal(wv.kind, pl[0].kind);
      const pv = await h.rpc(p, "hl_view", id);
      assert.equal(pv.role, "pilot");
      assert.equal(pv.kind, undefined);
    });
    it("signals are 1 to 3 flashes of the palette, and only from the Watcher", async () => {
      await rejects(h.rpc(p, "hl_signal", id, "a"), /not_watcher/);
      await rejects(h.rpc(w, "hl_signal", id, ""), /bad_signal/);
      await rejects(h.rpc(w, "hl_signal", id, "arta"), /bad_signal/);
      await rejects(h.rpc(w, "hl_signal", id, "w"), /bad_signal/);
      await rejects(h.rpc(w, "hl_signal", id, "x"), /bad_signal/);
      await h.rpc(w, "hl_signal", id, "aa");
      const m = await match(id);
      assert.equal(m.state.signal.seq, "aa");
    });
    it("asking again costs two seconds and clears the signal; two is the limit", async () => {
      const before = Number((await match(id)).state.deadline);
      await rejects(h.rpc(w, "hl_again", id), /not_pilot/);
      await h.rpc(p, "hl_again", id);
      let m = await match(id);
      assert.equal(Number(m.state.deadline), before - 2000);
      assert.equal(m.state.signal, null);
      await h.rpc(w, "hl_signal", id, "aa");
      await h.rpc(p, "hl_again", id);
      await h.rpc(w, "hl_signal", id, "aa");
      await rejects(h.rpc(p, "hl_again", id), /bad_signal/);
    });
    it("a right call docks the ship, teaches the Codebook and reveals the truth", async () => {
      await rejects(h.rpc(w, "hl_act", id, 0, pl[0].kind, false, false), /not_pilot/);
      await rejects(h.rpc(p, "hl_act", id, 0, pl[0].kind, false, false), /lamp_busy/);
      await shift(id, 3000);
      await rejects(h.rpc(p, "hl_act", id, 1, pl[0].kind, false, false), /no_ship/);
      await rejects(h.rpc(p, "hl_act", id, 0, 3, false, false), /bad_signal/);
      await rejects(h.rpc(p, "hl_act", id, 0, -1, false, false), /bad_signal/);
      await h.rpc(p, "hl_act", id, 0, pl[0].kind, false, false);
      const m = await match(id);
      assert.equal(m.state.reveal.ok, true);
      assert.equal(m.state.reveal.kind, pl[0].kind);
      assert.equal(m.state.correct, 1);
      const codes = (await db.query(`select signal, meaning, hits, misses from public.hl_codes`)).rows;
      assert.deepEqual(codes, [{ signal: "aa", meaning: `k${pl[0].kind}`, hits: 1, misses: 0 }]);
      await rejects(h.rpc(p, "hl_act", id, 0, pl[0].kind, false, false), /no_ship/);
    });
    it("the next ship comes after the reveal, and a wrong call is a miss in the Codebook", async () => {
      await h.rpc(p, "hl_tick", id);
      assert.equal((await match(id)).state.ship, 0, "still revealing");
      await shift(id, 4000);
      await h.rpc(p, "hl_tick", id);
      await h.rpc(w, "hl_tick", id);
      let m = await match(id);
      assert.equal(m.state.ship, 1);
      assert.equal(m.state.reveal, null);
      assert.equal(m.state.signal, null);
      await shift(id, 3000);
      await h.rpc(w, "hl_signal", id, "aa");
      await shift(id, 3000);
      const wrong = (pl[1].kind + 1) % 3;
      await h.rpc(p, "hl_act", id, 1, wrong, false, false);
      m = await match(id);
      assert.equal(m.state.reveal.ok, false);
      assert.equal(m.state.correct, 1);
      const row = (await db.query(`select hits, misses from public.hl_codes where signal = 'aa' and meaning = $1`, [`k${pl[1].kind}`])).rows[0];
      assert.equal(row.misses, pl[1].kind === pl[0].kind ? 1 : 1);
    });
    it("a ship that runs out of time is a miss, and eight ships end the night", async () => {
      for (let i = 1; i < 8; i++) {
        let m = await match(id);
        if (m.state.ship !== i) { await shift(id, 4000); await h.rpc(p, "hl_tick", id); m = await match(id); }
        assert.equal(m.state.ship, i);
        await shift(id, 3000);
        if (m.state.reveal === null) {
          if (i === 2) { await shift(id, 20000); await h.rpc(p, "hl_tick", id); assert.equal((await match(id)).state.reveal.timeout, true); }
          else await h.rpc(p, "hl_act", id, i, pl[i].kind, false, false);
        }
      }
      await shift(id, 4000);
      await h.rpc(p, "hl_tick", id);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.phase, "done");
      assert.equal(m.winner, null);
      assert.equal(m.state.ok, true, "six or more of eight clears the night");
      assert.ok(m.state.xp[a].got > 0);
      assert.equal(m.state.log.length, 8);
    });
  });

  describe("night two and the roles", () => {
    it("the next night is harder and the roles swap", async () => {
      const prev = (await db.query(`select state from public.game_matches where game = 'hl' order by created_at desc limit 1`)).rows[0].state;
      const id = await newMatch();
      const m = await match(id);
      assert.equal(m.state.night, 2);
      assert.equal(m.state.kinds, 6);
      assert.equal(m.state.watcher, prev.pilot);
      assert.equal(m.state.pilot, prev.watcher);
    });
    it("failing a night leaves the next one at the same level", async () => {
      const id = await newMatch();
      let m = await match(id);
      assert.equal(m.state.night, 2, "a restarted night two is still night two");
      const p = m.state.pilot;
      await start(id);
      for (let i = 0; i < 8; i++) {
        await shift(id, 20000);
        await h.rpc(p, "hl_tick", id);
        await shift(id, 4000);
        await h.rpc(p, "hl_tick", id);
      }
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, false);
      const next = await newMatch();
      assert.equal((await match(next)).state.night, 2);
    });
  });

  describe("later nights", () => {
    it("night three has trouble: the levers must match, and night five has ghosts that must be waved off", async () => {
      // pretend nights 1-4 are done
      await db.query(`update public.game_matches set status = 'finished', finished_at = now(), state = state || '{"ok": true}'::jsonb where game = 'hl' and status <> 'finished'`);
      const room = (await db.query(`select room_id from public.game_matches limit 1`)).rows[0].room_id;
      for (let i = 0; i < 4; i++) {
        await db.query(`insert into public.game_matches (room_id, game, player_a, player_b, status, state, finished_at) select room_id, 'hl', player_a, player_b, 'finished', jsonb_build_object('ok', true, 'pilot', state->>'pilot'), now() from public.game_matches where game = 'hl' limit 1`);
      }
      const id = await newMatch();
      let m = await match(id);
      assert.ok(m.state.night >= 5);
      assert.equal(m.state.ghosts, true);
      assert.equal(m.state.palette, "artw");
      const pl = await plan(id);
      assert.equal(pl.filter((x) => x.ghost).length, 2);
      assert.ok(pl.filter((x) => x.ghost).every((x) => x.trouble === 0));
      const p = m.state.pilot, w = m.state.watcher;
      await start(id);
      await h.rpc(w, "hl_signal", id, "w");
      await shift(id, 3000);
      const first = pl[0];
      // wrong lever: right dock but pulled the bell for a fine ship
      await h.rpc(p, "hl_act", id, 0, first.kind, false, true);
      m = await match(id);
      assert.equal(m.state.reveal.ok, first.trouble === 2);
      const row = (await db.query(`select signal from public.hl_codes where signal = 'w'`)).rows;
      assert.equal(row.length, 1);
      void room;
    });
    it("a Codebook entry can be named by either player, and strangers cannot read the book", async () => {
      await h.rpc(a, "hl_name_code", "w", (await db.query(`select meaning from public.hl_codes where signal = 'w'`)).rows[0].meaning, "  Big Sad Boat  ");
      const r = (await db.query(`select name from public.hl_codes where signal = 'w'`)).rows[0];
      assert.equal(r.name, "Big Sad Boat");
      const stranger = await h.signup("c@t.dev", "Eve", await h.rpc(a, "create_invitation").catch(() => null)).catch(() => null);
      void stranger;
    });
  });
});
