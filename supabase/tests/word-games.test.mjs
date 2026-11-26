import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Meet in the Middle and Real or Rumor (0014)", () => {
  let db, h, a, b;
  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Meet in the Middle", () => {
    let g;
    it("words stay secret until both are in; different words move to the next round", async () => {
      g = await h.rpc(a, "mim_start");
      assert.equal(await h.rpc(b, "mim_start"), g);
      await h.rpc(a, "mim_submit", g, "  Toast ");
      let s = await h.rpc(b, "mim_state", g);
      assert.equal(s.current.theirsSealed, true);
      assert.equal(s.current.mine, null);
      assert.equal(JSON.stringify(s).includes("Toast"), false);
      await rejects(h.rpc(a, "mim_submit", g, "again"), /already_sealed/);
      await h.rpc(b, "mim_submit", g, "volcano");
      s = await h.rpc(a, "mim_state", g);
      assert.equal(s.game.round, 2);
      assert.equal(s.history.length, 1);
      assert.deepEqual(s.history[0].words, { [a]: "Toast", [b]: "volcano" });
      assert.equal(s.current.mine, null);
    });
    it("the same word (ignoring case and punctuation) ends the game and gives +12 XP each, once", async () => {
      await db.query(`delete from public.game_night_xp`);
      const before = (await db.query(`select xp from public.room_progression`)).rows[0].xp;
      await h.rpc(a, "mim_submit", g, "Hot");
      await h.rpc(b, "mim_submit", g, "hot!");
      const s = await h.rpc(a, "mim_state", g);
      assert.equal(s.game.status, "matched");
      assert.equal(s.game.xp[a].got, 12);
      assert.equal(s.history.length, 2);
      assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, before + 24);
      await rejects(h.rpc(a, "mim_submit", g, "more"), /game_over/);
      const o = await h.rpc(a, "mini_overview");
      assert.equal(o.mim.active, null);
      assert.equal(o.mim.last.status, "matched");
    });
    it("rejects empty and over-long words; eight rounds without a match ends it", async () => {
      g = await h.rpc(a, "mim_start");
      await rejects(h.rpc(a, "mim_submit", g, "   "), /write_something/);
      await rejects(h.rpc(a, "mim_submit", g, "x".repeat(25)), /too_long/);
      for (let i = 0; i < 8; i++) {
        await h.rpc(a, "mim_submit", g, "a" + i);
        await h.rpc(b, "mim_submit", g, "b" + i);
      }
      const s = await h.rpc(a, "mim_state", g);
      assert.equal(s.game.status, "ended");
      assert.equal(s.history.length, 8);
      assert.deepEqual(s.game.xp, {});
    });
    it("either of you can give up", async () => {
      g = await h.rpc(b, "mim_start");
      await h.rpc(b, "mim_end", g);
      assert.equal((await h.rpc(a, "mim_state", g)).game.status, "ended");
    });
  });

  describe("Real or Rumor", () => {
    let g, r1;
    it("the one who starts tells first; the story's truth is hidden from the guesser", async () => {
      g = await h.rpc(a, "ror_start");
      await rejects(h.rpc(b, "ror_tell", g, "I once met a goat", true), /not_your_turn/);
      await rejects(h.rpc(a, "ror_tell", g, "", true), /write_something/);
      await h.rpc(a, "ror_tell", g, "I once got locked in a lift with a goat", false);
      const mine = await h.rpc(a, "ror_state", g);
      assert.equal(mine.rounds[0].isTrue, false);
      const theirs = await h.rpc(b, "ror_state", g);
      assert.equal(theirs.rounds[0].isTrue, null);
      assert.equal(theirs.rounds[0].story.includes("goat"), true);
      assert.equal(JSON.stringify(theirs).includes('"isTrue":false'), false);
      r1 = theirs.rounds[0].id;
      await rejects(h.rpc(b, "ror_tell", g, "next", true), /round_open/);
      await rejects(h.rpc(a, "ror_guess", r1, "real"), /not_your_turn/);
    });
    it("a guess reveals the truth to both, then the other person tells", async () => {
      await rejects(h.rpc(b, "ror_guess", r1, "maybe"), /pick_one/);
      await h.rpc(b, "ror_guess", r1, "real");
      await rejects(h.rpc(b, "ror_guess", r1, "rumor"), /round_closed/);
      const s = await h.rpc(b, "ror_state", g);
      assert.equal(s.rounds[0].isTrue, false);
      assert.equal(s.rounds[0].guess, "real");
      await rejects(h.rpc(a, "ror_tell", g, "again me", true), /not_your_turn/);
      await h.rpc(b, "ror_tell", g, "I broke my arm falling off a swing", true);
    });
    it("only true, revealed stories can be kept; a game of four rounds ends with +12 XP each", async () => {
      let s = await h.rpc(a, "ror_state", g);
      const r2 = s.rounds[1].id;
      await h.rpc(a, "ror_guess", r2, "real");
      await h.rpc(a, "ror_keep", r2, true);
      await h.rpc(a, "ror_keep", r1, true);   // a made-up story: ignored
      s = await h.rpc(a, "ror_state", g);
      assert.equal(s.rounds[1].kept, true);
      assert.equal(s.rounds[0].kept, false);
      await h.rpc(a, "ror_tell", g, "third", true);
      await h.rpc(b, "ror_guess", (await h.rpc(b, "ror_state", g)).rounds[2].id, "real");
      await h.rpc(b, "ror_tell", g, "fourth", false);
      await h.rpc(a, "ror_guess", (await h.rpc(a, "ror_state", g)).rounds[3].id, "rumor");
      await db.query(`delete from public.game_night_xp`);
      const xp = await h.rpc(a, "ror_end", g);
      assert.equal(xp[a].got, 12);
      assert.equal(xp[b].got, 12);
      assert.deepEqual(await h.rpc(b, "ror_end", g), xp);
      await rejects(h.rpc(a, "ror_tell", g, "late", true), /game_over/);
    });
    it("a short game ends with no XP", async () => {
      const g2 = await h.rpc(b, "ror_start");
      assert.deepEqual(await h.rpc(b, "ror_end", g2), {});
    });
  });
});
