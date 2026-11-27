import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const FLEET = [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [40, 41]];
const FLEET_B = [[5, 15, 25, 35, 45], [6, 16, 26, 36], [7, 17, 27], [8, 18, 28], [9, 19]];

describe("Sea Battle and Guess the Person (0017)", () => {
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

  describe("Sea Battle", () => {
    it("refuses bad fleets", async () => {
      const id = await newMatch("sb");
      const bad = [
        FLEET.slice(0, 4),                                              // four ships
        [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [40, 41, 42]],   // wrong lengths
        [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [3, 13]],         // overlaps
        [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [40, 51]],        // gap
        [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [9, 10]],         // bends round the edge
        [[0, 1, 2, 3, 4], [10, 11, 12, 13], [20, 21, 22], [30, 31, 32], [99, 100]],       // off the grid
      ];
      for (const f of bad) await rejects(h.rpc(a, "sb_ready", id, f), /bad_fleet/);
      await rejects(h.rpc(a, "sb_fire", id, 0), /wrong_phase/);
    });
    it("both ready starts the battle; fleets are private; one shot each turn", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'sb' and status = 'active'`)).rows[0].id;
      await h.rpc(a, "sb_ready", id, FLEET);
      let m = await match(id);
      assert.equal(m.state.phase, "place");
      assert.equal(m.turn, null);
      await rejects(h.rpc(a, "sb_ready", id, FLEET), /already_ready/);
      assert.equal(JSON.stringify(m.state).includes("[0,1,2"), false);
      await h.rpc(b, "sb_ready", id, FLEET_B);
      m = await match(id);
      assert.equal(m.state.phase, "battle");
      assert.ok(m.turn);
      assert.deepEqual(await h.rpc(a, "sb_mine", id), FLEET);
      assert.deepEqual(await h.rpc(b, "sb_mine", id), FLEET_B);
      const p = m.turn, q = other(m, p);
      const target = p === a ? FLEET_B : FLEET;                         // what p is shooting at
      await rejects(h.rpc(q, "sb_fire", id, 50), /not_your_turn/);
      await h.rpc(p, "sb_fire", id, 99);                                 // a miss on empty water
      m = await match(id);
      assert.equal(m.state.shots[p][99], "m");
      assert.equal(m.state.last.res, "miss");
      assert.equal(m.turn, q);
      await h.rpc(q, "sb_fire", id, 99);
      await rejects(h.rpc(p, "sb_fire", id, 99), /cell_taken/);
      await rejects(h.rpc(p, "sb_fire", id, 100), /bad_cell/);
      // p hits the two-ship (the last in the list) of the target
      const small = target[4];
      await h.rpc(p, "sb_fire", id, small[0]);
      m = await match(id);
      assert.equal(m.state.last.res, "hit");
      assert.equal(m.state.sunk[p].length, 0);
      await h.rpc(q, "sb_fire", id, 98);
      await h.rpc(p, "sb_fire", id, small[1]);
      m = await match(id);
      assert.equal(m.state.last.res, "sunk");
      assert.deepEqual(m.state.sunk[p], [small]);
    });
    it("sinking the whole fleet wins, reveals both fleets and pays XP", async () => {
      await db.query(`delete from public.game_night_xp`);
      const id = (await db.query(`select id from public.game_matches where game = 'sb' and status = 'active'`)).rows[0].id;
      let m = await match(id);
      const p = m.turn === a ? a : b;
      // whoever's turn it is wins by clearing every remaining cell; the other player fires at water
      const target = (p === a ? FLEET_B : FLEET).flat();
      const already = m.state.shots[p];
      const water = [90, 91, 92, 93, 94, 95, 96, 97, 80, 81, 82, 83, 84, 85, 86, 87, 70, 71, 72];
      let w = 0;
      for (const cell of target) {
        m = await match(id);
        if (m.status !== "active") break;
        if (already[cell] !== ".") continue;
        if (m.turn !== p) {
          const theirShots = m.state.shots[m.turn];
          while (theirShots[water[w]] !== ".") w++;
          await h.rpc(m.turn, "sb_fire", id, water[w++]);
        }
        await h.rpc(p, "sb_fire", id, cell);
      }
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, p);
      assert.equal(m.state.sunk[p].length, 5);
      assert.equal(Object.keys(m.state.fleets).length, 2);
      assert.equal(m.state.xp[p].got, 28);
      await rejects(h.rpc(p, "sb_fire", id, 55), /game_over/);
    });
    it("giving up ends it with no winner", async () => {
      const id = await newMatch("sb");
      await h.rpc(b, "game_resign", id);
      const m = await match(id);
      assert.equal(m.status, "abandoned");
      assert.equal(m.winner, null);
    });
  });

  describe("Guess the Person", () => {
    const traitsOf = async (id, u) => (await db.query(`select c.traits from public.gp_secrets s join public.gp_chars c on c.id = s.person where s.match_id = $1 and s.user_id = $2`, [id, u])).rows[0].traits;
    let id;
    it("each player picks in secret; the game starts when both have", async () => {
      id = await newMatch("gp");
      await rejects(h.rpc(a, "gp_pick", id, 24), /bad_person/);
      await h.rpc(a, "gp_pick", id, 3);
      await rejects(h.rpc(a, "gp_pick", id, 4), /already_picked/);
      let m = await match(id);
      assert.equal(m.state.phase, "pick");
      assert.deepEqual(m.state.picked, { [a]: true });
      await rejects(h.rpc(a, "gp_ask", id, "glasses"), /wrong_phase/);
      assert.equal(await h.rpc(a, "gp_mine", id), 3);
      assert.equal(await h.rpc(b, "gp_mine", id), null);
      await h.rpc(b, "gp_pick", id, 14);                               // Tariq: bald, blue eyes, glasses, smile
      m = await match(id);
      assert.equal(m.state.phase, "play");
      assert.ok(m.turn);
      assert.equal(JSON.stringify(m.state).includes('"person"'), false);
    });
    it("trait questions are answered truthfully by the server, once each, and the turn passes", async () => {
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      const theirs = await traitsOf(id, q);
      await rejects(h.rpc(q, "gp_ask", id, "glasses"), /not_your_turn/);
      await rejects(h.rpc(p, "gp_ask", id, "wings"), /bad_trait/);
      const yesTrait = theirs[0];
      const noTrait = ["hat", "scarf", "bow", "earrings", "freckles", "beard", "mustache", "glasses", "smile"].find((t) => !theirs.includes(t));
      await h.rpc(p, "gp_ask", id, yesTrait);
      m = await match(id);
      assert.deepEqual(m.state.log.at(-1), { by: p, kind: "trait", trait: yesTrait, yes: true });
      assert.equal(m.turn, q);
      await h.rpc(q, "gp_ask", id, "hair_black");
      await h.rpc(p, "gp_ask", id, noTrait);
      assert.equal((await match(id)).state.log.at(-1).yes, false);
      await h.rpc(q, "gp_ask", id, "glasses");
      await rejects(h.rpc(p, "gp_ask", id, noTrait), /already_asked/);
    });
    it("your own question waits for the other player's yes or no, then it is their turn", async () => {
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      await rejects(h.rpc(p, "gp_ask_custom", id, "x"), /bad_question/);
      await h.rpc(p, "gp_ask_custom", id, "Would they like pizza?");
      m = await match(id);
      assert.equal(m.state.pending, true);
      assert.equal(m.turn, q);
      await rejects(h.rpc(q, "gp_ask", id, "hat"), /wrong_phase/);
      await rejects(h.rpc(q, "gp_guess", id, 1), /wrong_phase/);
      await rejects(h.rpc(p, "gp_answer", id, true), /wrong_phase/);
      await h.rpc(q, "gp_answer", id, true);
      m = await match(id);
      assert.equal(m.state.pending, false);
      assert.equal(m.state.log.at(-1).yes, true);
      assert.equal(m.turn, q);
    });
    it("a wrong guess loses, and shows who they really were", async () => {
      await db.query(`delete from public.game_night_xp`);
      let m = await match(id);
      const p = m.turn, q = other(m, p);
      const real = (await db.query(`select person from public.gp_secrets where match_id = $1 and user_id = $2`, [id, q])).rows[0].person;
      await h.rpc(p, "gp_guess", id, (real + 1) % 24);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, q);
      assert.equal(m.state.log.at(-1).right, false);
      assert.equal(m.state.reveal[q], real);
      assert.equal(m.state.xp[q].got, 28);
    });
    it("a right guess wins", async () => {
      const id2 = await newMatch("gp");
      await h.rpc(a, "gp_pick", id2, 0);
      await h.rpc(b, "gp_pick", id2, 23);
      const m = await match(id2);
      const p = m.turn;
      await h.rpc(p, "gp_guess", id2, p === a ? 23 : 0);
      const e = await match(id2);
      assert.equal(e.winner, p);
    });
    it("giving up ends it with no winner", async () => {
      const id3 = await newMatch("gp");
      await h.rpc(a, "game_resign", id3);
      assert.equal((await match(id3)).status, "abandoned");
    });
  });
});
