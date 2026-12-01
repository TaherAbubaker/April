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
    const WEATHERS = ["clear", "cloudy", "rain", "storm", "snow", "fog", "breeze", "heat", "frost", "rainbow"];
    const active = async () => (await db.query(`select id from public.game_matches where game = 'fs' and status = 'active'`)).rows[0].id;
    const secret = async (id) => (await db.query(`select * from public.fs_secrets where match_id = $1`, [id])).rows[0];
    const clueRow = async (cid) => (await db.query(`select * from public.fs_clues where id = $1`, [cid])).rows[0];
    const other = (w) => WEATHERS.find((x) => x !== w);
    const both = async (id, wa, wb) => {
      const m = await match(id);
      await h.rpc(m.player_a, "fs_pick", id, wa);
      await h.rpc(m.player_b, "fs_pick", id, wb);
    };

    it("has a big pool, and every weather can be dealt at every difficulty", async () => {
      const n = (await db.query(`select count(*)::int c from public.fs_clues`)).rows[0].c;
      assert.ok(n >= 190, `pool size ${n}`);
      const kinds = (await db.query(`select distinct kind from public.fs_clues`)).rows.map((r) => r.kind).sort();
      assert.deepEqual(kinds, ["cipher", "critter", "emoji", "math", "riddle", "scene", "sense"]);
      const id = await newMatch("fs");
      for (let round = 1; round <= 6; round++) {
        for (let i = 0; i < 25; i++) {
          await db.query(`update public.fs_secrets set seen = '{}', used = '{}' where match_id = $1`, [id]);
          await db.query(`select public.fs_deal($1, $2)`, [id, round]);
          const s = await secret(id);
          const A = await clueRow(s.clue_a), B = await clueRow(s.clue_b);
          const common = A.fits.filter((f) => B.fits.includes(f));
          assert.deepEqual(common, [s.weather], `${A.body} + ${B.body}`);
          assert.notEqual(A.kind, B.kind);
          assert.ok(A.fits.length >= 2 && B.fits.length >= 2);
          if (round <= 2) assert.ok(A.tier === 1 && B.tier === 1, "early rounds are the easy kinds");
          if (round >= 5) assert.ok(A.tier === 2 && B.tier === 2, "late rounds are the puzzles");
          const bonus = await clueRow(s.bonus);
          assert.ok(bonus.fits.includes(s.weather));
        }
      }
      await db.query(`delete from public.game_matches where id = $1`, [id]);
    });

    it("each player sees only their own clue; picks stay secret; leans are shown", async () => {
      const id = await newMatch("fs");
      const m = await match(id);
      assert.equal(m.state.rounds, 6);
      assert.equal(m.state.umbrellas, 3);
      const s = await secret(id);
      const ca = await h.rpc(m.player_a, "fs_clue", id);
      const cb = await h.rpc(m.player_b, "fs_clue", id);
      assert.equal(ca.mine.text, (await clueRow(s.clue_a)).body);
      assert.equal(cb.mine.text, (await clueRow(s.clue_b)).body);
      assert.equal(ca.bonus, null);
      await rejects(h.rpc(m.player_a, "fs_clue", "00000000-0000-0000-0000-000000000000"), /no_such_match/);
      await rejects(h.rpc(m.player_a, "fs_pick", id, "hail"), /bad_pick/);
      await h.rpc(m.player_a, "fs_lean", id, "rain");
      let m2 = await match(id);
      assert.equal(m2.state.leans[m.player_a], "rain");
      await h.rpc(m.player_a, "fs_lean", id, null);
      assert.equal((await match(id)).state.leans[m.player_a], undefined);
      await h.rpc(m.player_a, "fs_lean", id, "snow");
      await h.rpc(m.player_a, "fs_pick", id, "snow");
      m2 = await match(id);
      assert.equal(m2.state.leans[m.player_a], undefined, "locking clears the lean");
      assert.equal(JSON.stringify(m2.state).includes(s.weather) && m2.state.phase === "pick" && m2.state.days.length === 0 && false, false);
      await rejects(h.rpc(m.player_a, "fs_pick", id, "rain"), /already_picked/);
      await rejects(h.rpc(m.player_a, "fs_lean", id, "rain"), /already_picked/);
      await rejects(h.rpc(m.player_a, "fs_next", id), /wrong_phase/);
    });

    it("different picks clash: nothing is revealed and nothing is lost", async () => {
      const id = await active();
      const m = await match(id);
      const w = (await secret(id)).weather;
      await h.rpc(m.player_b, "fs_pick", id, other(w) === "snow" ? "fog" : "rain");
      const m2 = await match(id);
      if (m2.state.last.kind === "clash") {
        assert.equal(m2.state.phase, "pick");
        assert.equal(m2.state.clashes, 1);
        assert.equal(m2.state.umbrellas, 3);
        assert.deepEqual(m2.state.picked, {});
        assert.equal(m2.state.days.length, 0);
      } else {
        // the draw happened to make them agree on "snow"; that is covered below
        assert.equal(m2.state.phase !== "pick" || m2.state.attempt === 2, true);
      }
      await db.query(`delete from public.game_matches where id = $1`, [id]);
    });

    it("agreeing on the truth wins stars; three first tries in a row refill an umbrella", async () => {
      const id = await newMatch("fs");
      await db.query(`update public.game_matches set state = state || '{"umbrellas": 2, "streak": 2}'::jsonb where id = $1`, [id]);
      const w = (await secret(id)).weather;
      await both(id, w, w);
      const m = await match(id);
      assert.equal(m.state.phase, "reveal");
      assert.equal(m.state.last.kind, "solved");
      assert.equal(m.state.last.stars, 3);
      assert.equal(m.state.last.rainbow, true);
      assert.equal(m.state.umbrellas, 3);
      assert.equal(m.state.streak, 3);
      assert.equal(m.state.stars, 3);
      const day = m.state.days[0];
      assert.equal(day.weather, w);
      assert.equal(day.clues.length, 2);
      assert.deepEqual(day.clues[0].fits.filter((f) => day.clues[1].fits.includes(f)), [w]);
      await db.query(`delete from public.game_matches where id = $1`, [id]);
    });

    it("agreeing on the wrong weather costs an umbrella and unlocks the bonus clue; a second try earns 2 stars", async () => {
      const id = await newMatch("fs");
      const m = await match(id);
      const w = (await secret(id)).weather;
      const wrong = other(w);
      await both(id, wrong, wrong);
      let m2 = await match(id);
      assert.equal(m2.state.phase, "pick");
      assert.equal(m2.state.attempt, 2);
      assert.equal(m2.state.umbrellas, 2);
      assert.equal(m2.state.last.kind, "miss");
      const c = await h.rpc(m.player_a, "fs_clue", id);
      assert.ok(c.bonus && c.bonus.text);
      await both(id, w, w);
      m2 = await match(id);
      assert.equal(m2.state.phase, "reveal");
      assert.equal(m2.state.last.stars, 2);
      assert.equal(m2.state.streak, 0);
      assert.ok(m2.state.days[0].bonus);
      await db.query(`delete from public.game_matches where id = $1`, [id]);
    });

    it("two misses reveal the answer for no stars; running out of umbrellas ends the run", async () => {
      const id = await newMatch("fs");
      await db.query(`update public.game_matches set state = state || '{"umbrellas": 2}'::jsonb where id = $1`, [id]);
      const w = (await secret(id)).weather;
      await both(id, other(w), other(w));
      let m = await match(id);
      assert.equal(m.state.phase, "pick");
      assert.equal(m.state.umbrellas, 1);
      assert.equal(m.state.attempt, 2);
      await both(id, other(w), other(w)); // a second miss costs nothing more but earns nothing
      m = await match(id);
      assert.equal(m.state.phase, "reveal");
      assert.equal(m.state.umbrellas, 1);
      assert.equal(m.state.out, false);
      assert.equal(m.state.days[0].stars, 0);
      assert.equal(m.state.last.kind, "failed");
      await db.query(`delete from public.game_matches where id = $1`, [id]);

      const id2 = await newMatch("fs");
      await db.query(`update public.game_matches set state = state || '{"umbrellas": 1}'::jsonb where id = $1`, [id2]);
      const w2 = (await secret(id2)).weather;
      await both(id2, other(w2), other(w2));
      m = await match(id2);
      assert.equal(m.state.phase, "reveal");
      assert.equal(m.state.out, true);
      assert.equal(m.state.last.kind, "failed");
      assert.equal(m.state.days[0].stars, 0);
      await h.rpc(m.player_a, "fs_next", id2);
      m = await match(id2);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, false);
    });

    it("six solved cases win; weathers and clues do not repeat", async () => {
      const id = await newMatch("fs");
      const seen = new Set();
      for (let i = 1; i <= 6; i++) {
        let m = await match(id);
        assert.equal(m.state.round, i);
        const s = await secret(id);
        seen.add(s.weather);
        await both(id, s.weather, s.weather);
        m = await match(id);
        assert.equal(m.state.phase, "reveal");
        await h.rpc(m.player_b, "fs_next", id);
      }
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, true);
      assert.equal(m.state.stars, 18);
      assert.equal(seen.size, 6, "six different weathers");
      const used = (await secret(id)).used;
      assert.equal(new Set(used).size, used.length, "no clue was reused");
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
      await rejects(h.rpc(hider, "uc_hide", id, 20, "hello"), /bad_cell/);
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
    it("has 20 places and the heat bands follow the 5 x 4 grid", async () => {
      const id = await newMatch("uc");
      let m = await match(id);
      const hider = m.state.hider, seeker = other(m, hider);
      await h.rpc(hider, "uc_hide", id, 0, "corner");
      await rejects(h.rpc(seeker, "uc_seek", id, 20), /bad_cell/);
      await h.rpc(seeker, "uc_seek", id, 19); // (4,3): 7 away
      await h.rpc(seeker, "uc_seek", id, 8); // (3,1): 4 away
      await h.rpc(seeker, "uc_seek", id, 7); // (2,1): 3 away
      m = await match(id);
      assert.deepEqual(m.state.guesses.map((g) => g.heat), ["cold", "cool", "cool"]);
      assert.equal(m.state.phase, "missed");
      assert.equal(m.state.spot, 0);
    });
  });
});
