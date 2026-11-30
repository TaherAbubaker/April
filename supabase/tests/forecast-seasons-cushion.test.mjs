import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const FEATURES = {
  clear: { sky: "bright", air: "dry", temp: "warm", wind: "still" },
  breeze: { sky: "bright", air: "dry", temp: "mild", wind: "windy" },
  cloudy: { sky: "grey", air: "dry", temp: "mild", wind: "still" },
  rain: { sky: "grey", air: "wet", temp: "mild", wind: "still" },
  snow: { sky: "grey", air: "wet", temp: "cold", wind: "still" },
};

describe("Forecast, Four Seasons, Under the Cushion (0026)", () => {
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

  describe("Forecast", () => {
    it("each player sees half the clues, and together they point at one weather", async () => {
      const id = await newMatch("fs");
      const m = await match(id);
      const w = (await db.query(`select weather from public.fs_secrets where match_id = $1`, [id])).rows[0].weather;
      const ca = await h.rpc(m.player_a, "fs_clue", id);
      const cb = await h.rpc(m.player_b, "fs_clue", id);
      assert.deepEqual(Object.keys(ca).sort(), ["sky", "wind"]);
      assert.deepEqual(Object.keys(cb).sort(), ["air", "temp"]);
      const fits = Object.entries(FEATURES).filter(([, f]) => ({ ...ca, ...cb }) && Object.entries({ ...ca, ...cb }).every(([k, v]) => v === "?" || f[k] === v)).map(([k]) => k);
      assert.deepEqual(fits, [w]);
      await rejects(h.rpc(m.player_a, "fs_clue", "00000000-0000-0000-0000-000000000000"), /no_such_match/);
    });
    it("picks stay secret until both are in, then the day is scored", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'fs' and status = 'active'`)).rows[0].id;
      const m = await match(id);
      await rejects(h.rpc(m.player_a, "fs_pick", id, "hail"), /bad_pick/);
      await h.rpc(m.player_a, "fs_pick", id, "rain");
      await rejects(h.rpc(m.player_a, "fs_pick", id, "snow"), /already_picked/);
      let m2 = await match(id);
      assert.equal(m2.state.phase, "pick");
      assert.deepEqual(Object.keys(m2.state.picked), [m.player_a]);
      assert.equal(JSON.stringify(m2.state).includes("rain"), false);
      await rejects(h.rpc(m.player_a, "fs_next", id), /wrong_phase/);
      await db.query(`update public.fs_secrets set weather = 'rain' where match_id = $1`, [id]);
      await h.rpc(m.player_b, "fs_pick", id, "cloudy");
      m2 = await match(id);
      assert.equal(m2.state.phase, "reveal");
      assert.equal(m2.state.score, 1);
      assert.equal(m2.state.days[0].weather, "rain");
    });
    it("fog appears from day three, and seven right of ten wins together", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'fs' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      for (let i = 0; i < 5; i++) {
        m = await match(id);
        if (m.state.phase === "reveal") {
          await h.rpc(m.player_a, "fs_next", id);
          m = await match(id);
        }
        const day = m.state.round;
        const w = (await db.query(`select weather from public.fs_secrets where match_id = $1`, [id])).rows[0].weather;
        if (day >= 3) {
          const clues = [await h.rpc(m.player_a, "fs_clue", id), await h.rpc(m.player_b, "fs_clue", id)];
          assert.equal(clues.flatMap((c) => Object.values(c)).filter((v) => v === "?").length, 1);
        }
        await h.rpc(m.player_a, "fs_pick", id, w);
        await h.rpc(m.player_b, "fs_pick", id, w);
        if (day === 5) break;
      }
      m = await match(id);
      assert.equal(m.state.round, 5);
      assert.equal(m.state.phase, "reveal");
      await h.rpc(m.player_b, "fs_next", id);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, true);
      assert.equal(m.winner, null);
      assert.ok(m.state.xp);
    });
  });

  describe("Four Seasons", () => {
    it("spring plants anywhere, summer must grow beside your own", async () => {
      const id = await newMatch("sn");
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      await rejects(h.rpc(q, "sn_move", id, 0), /not_your_turn/);
      await rejects(h.rpc(p, "sn_move", id, 49), /bad_cell/);
      await h.rpc(p, "sn_move", id, 24);
      await rejects(h.rpc(q, "sn_move", id, 24), /cell_taken/);
      await h.rpc(q, "sn_move", id, 0);
      m = await match(id);
      assert.equal(m.state.ply, 2);
      assert.equal(m.state.board[24], m.state.marks[p]);
      assert.equal(m.turn, p);
      // summer: p's plant is at 24, so 0 is far
      await rejects(h.rpc(p, "sn_move", id, 10), /too_far/);
      await h.rpc(p, "sn_move", id, 25);
      await h.rpc(q, "sn_move", id, 1);
      m = await match(id);
      assert.equal(m.state.ply, 4);
    });
    it("autumn pulls up an opponent plant and winter's frost removes the lonely", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'sn' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      const mp = m.state.marks[p], mq = m.state.marks[q];
      await rejects(h.rpc(p, "sn_move", id, 30), /cell_taken/); // autumn needs one of theirs
      // p pulls up q's plant at 0
      await h.rpc(p, "sn_move", id, 0);
      m = await match(id);
      assert.equal(m.state.board[0], ".");
      assert.equal(m.state.last.kind, "harvest");
      await h.rpc(q, "sn_move", id, 25);
      m = await match(id);
      assert.equal(m.state.board[25], "."); // q pulled up p's plant
      assert.equal(m.state.ply, 6);
      // winter: place a lonely plant for each; then frost clears singletons
      await h.rpc(p, "sn_move", id, 48);
      await h.rpc(q, "sn_move", id, 42);
      m = await match(id);
      assert.equal(m.state.ply, 8);
      assert.equal(m.state.board[48], ".");
      assert.equal(m.state.board[42], ".");
      assert.equal(m.state.last.frozen, 4); // 24, 1, 48 and 42 are all alone
      assert.equal(m.state.board, ".".repeat(49));
      assert.ok(mp && mq);
    });
    it("runs 32 plies and the bigger garden wins", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'sn' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      let guard = 0;
      while (m.status === "active" && guard++ < 80) {
        const sea = Math.floor(m.state.ply / 2) % 4;
        const mark = m.state.marks[m.turn];
        const board = m.state.board;
        let cell = -1;
        for (let i = 0; i < 49 && cell < 0; i++) {
          if (sea === 2 ? board[i] !== "." && board[i] !== mark : board[i] === ".") {
            try { await h.rpc(m.turn, "sn_move", id, i); cell = i; } catch { /* summer rule or similar: try the next */ }
          }
        }
        assert.ok(cell >= 0 || m.status !== "active", "some move exists");
        m = await match(id);
      }
      assert.equal(m.status, "finished");
      assert.equal(m.state.ply, 32);
      const count = (ch) => [...m.state.board].filter((c) => c === ch).length;
      const mine = (u) => count(m.state.marks[u]);
      const pa = mine(m.player_a), pb = mine(m.player_b);
      if (pa === pb) assert.equal(m.winner, null);
      else assert.equal(m.winner, pa > pb ? m.player_a : m.player_b);
      assert.ok(m.state.xp);
    });
  });

  describe("Under the Cushion", () => {
    it("only the hider hides, with a note", async () => {
      const id = await newMatch("uc");
      const m = await match(id);
      const hider = m.state.hider, seeker = other(m, hider);
      await rejects(h.rpc(seeker, "uc_hide", id, 3, "hello"), /not_your_turn/);
      await rejects(h.rpc(hider, "uc_hide", id, 12, "hello"), /bad_cell/);
      await rejects(h.rpc(hider, "uc_hide", id, 3, "   "), /bad_note/);
      await rejects(h.rpc(seeker, "uc_seek", id, 3), /wrong_phase/);
      await h.rpc(hider, "uc_hide", id, 5, "you are my favourite person");
      const m2 = await match(id);
      assert.equal(m2.state.phase, "seek");
      assert.equal(JSON.stringify(m2.state).includes("favourite"), false);
      await rejects(h.rpc(hider, "uc_seek", id, 1), /not_your_turn/);
    });
    it("hot and cold hints, three tries, the note is read when found", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'uc' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const seeker = other(m, m.state.hider);
      await h.rpc(seeker, "uc_seek", id, 7); // spot 5: (1,1) vs (3,1) = 2 -> warm
      await rejects(h.rpc(seeker, "uc_seek", id, 7), /cell_taken/);
      await h.rpc(seeker, "uc_seek", id, 6); // (2,1) -> 1 -> hot
      await h.rpc(seeker, "uc_seek", id, 5);
      m = await match(id);
      assert.deepEqual(m.state.guesses.map((g) => g.heat), ["warm", "hot", "found"]);
      assert.equal(m.state.phase, "found");
      assert.equal(m.state.note, "you are my favourite person");
      assert.equal(m.state.found, 1);
    });
    it("swaps the hider each round; a miss reveals the spot; three finds of four is a win", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'uc' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const first = m.state.hider;
      await rejects(h.rpc(first, "uc_hide", id, 1, "x"), /not_your_turn|wrong_phase/);
      await h.rpc(first, "uc_next", id);
      m = await match(id);
      assert.equal(m.state.round, 2);
      assert.equal(m.state.hider, other(m, first));
      assert.equal(m.state.note, undefined);
      // round 2: miss (spot 0, guess the far corner 11 then 8, 3)
      await h.rpc(m.state.hider, "uc_hide", id, 0, "second note");
      const sk = other(m, m.state.hider);
      await h.rpc(sk, "uc_seek", id, 11);
      await h.rpc(sk, "uc_seek", id, 10);
      await h.rpc(sk, "uc_seek", id, 9);
      m = await match(id);
      assert.equal(m.state.phase, "missed");
      assert.equal(m.state.spot, 0);
      assert.equal(m.state.found, 1);
      await h.rpc(sk, "uc_next", id);
      for (const r of [3, 4]) {
        m = await match(id);
        const hd = m.state.hider, s2 = other(m, hd);
        await h.rpc(hd, "uc_hide", id, 4, "n" + r);
        await h.rpc(s2, "uc_seek", id, 4);
        await h.rpc(s2, "uc_next", id);
      }
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.found, 3);
      assert.equal(m.state.ok, true);
    });
  });
});
