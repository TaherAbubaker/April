import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Dominoes, Block Blast Battle, Light Fingers (0018)", () => {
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

  describe("Dominoes", () => {
    const setHands = (id, p, q, hp, hq, yard) =>
      db.query(`update public.dom_secrets set hands = jsonb_build_object($2::text, $4::jsonb, $3::text, $5::jsonb), yard = $6::text[] where match_id = $1`, [id, p, q, JSON.stringify(hp), JSON.stringify(hq), yard]);
    it("deals 7 each, a 14 tile yard, and keeps hands private", async () => {
      const id = await newMatch("dom");
      const m = await match(id);
      assert.equal(m.state.counts[a], 7);
      assert.equal(m.state.yard, 14);
      const ha = await h.rpc(a, "dom_hand", id), hb = await h.rpc(b, "dom_hand", id);
      assert.equal(ha.length, 7);
      assert.equal(new Set([...ha, ...hb]).size, 14);
      assert.equal("hands" in m.state, false);
      assert.equal(Array.isArray(m.state.yard), false);
      assert.deepEqual(m.state.chain, []);
    });
    it("plays, draws, passes and a blocked game compares pips", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'dom' and status = 'active'`)).rows[0].id;
      const m0 = await match(id);
      const p = m0.turn, q = other(m0, p);
      await setHands(id, p, q, ["12", "23", "66"], ["34", "55"], ["02"]);
      await rejects(h.rpc(q, "dom_play", id, "34", "r"), /not_your_turn/);
      await rejects(h.rpc(p, "dom_play", id, "45", "r"), /not_in_hand/);
      await h.rpc(p, "dom_play", id, "23", "l");
      let m = await match(id);
      assert.deepEqual(m.state.chain, ["23"]);
      await rejects(h.rpc(q, "dom_play", id, "55", "r"), /no_fit/);
      await rejects(h.rpc(q, "dom_draw", id), /must_play/);
      await h.rpc(q, "dom_play", id, "34", "r");
      m = await match(id);
      assert.deepEqual(m.state.chain, ["23", "34"]);
      assert.equal(m.state.right, 4);
      await h.rpc(p, "dom_play", id, "12", "l");
      m = await match(id);
      assert.deepEqual(m.state.chain, ["12", "23", "34"]);
      assert.equal(m.state.left, 1);
      await rejects(h.rpc(q, "dom_pass", id), /must_draw/);
      await h.rpc(q, "dom_draw", id);
      assert.equal((await match(id)).state.yard, 0);
      assert.deepEqual(await h.rpc(q, "dom_hand", id), ["02", "55"]);
      await h.rpc(q, "dom_pass", id);
      await h.rpc(p, "dom_pass", id);                                   // 66 = 12 pips vs 02 + 55 = 12: a draw
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, null);
      assert.equal(m.state.blocked, true);
    });
    it("emptying your hand wins, pays XP and reveals the other hand", async () => {
      await db.query(`delete from public.game_night_xp`);
      const id = await newMatch("dom");
      const m0 = await match(id);
      const p = m0.turn, q = other(m0, p);
      await setHands(id, p, q, ["23"], ["34", "55"], ["02"]);
      await h.rpc(p, "dom_play", id, "23", "l");
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, p);
      assert.equal(m.state.xp[p].got, 28);
      assert.deepEqual(m.state.reveal[q], ["34", "55"]);
    });
    it("the lighter hand wins a block", async () => {
      const id = await newMatch("dom");
      const m0 = await match(id);
      const p = m0.turn, q = other(m0, p);
      await setHands(id, p, q, ["12", "66"], ["01", "00"], []);
      await db.query(`update public.game_matches set state = state || jsonb_build_object('chain', '["34"]'::jsonb, 'left', 3, 'right', 4) where id = $1`, [id]);
      await h.rpc(p, "dom_pass", id);
      await h.rpc(q, "dom_pass", id);
      // p cannot play 12/66 on 3|4? 12 and 66 do not touch 3 or 4: both pass; q holds 3 pips, p 15
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, q);
    });
  });

  describe("Block Blast Battle", () => {
    const row0 = "1111111.".padEnd(64, ".");
    const fresh = async () => {
      const id = await newMatch("bb");
      const m = await match(id);
      return { id, m, p: a, q: b };
    };
    const set = (id, patch) => db.query(`update public.game_matches set state = state || $2::jsonb where id = $1`, [id, JSON.stringify(patch)]);
    const piece = async (n) => (await db.query(`select public.bb_piece($1) p`, [n])).rows[0].p;
    it("both players get the same three pieces and empty boards", async () => {
      const { m } = await fresh();
      assert.equal(m.state.boards[a], ".".repeat(64));
      assert.deepEqual(m.state.pieces[a], m.state.pieces[b]);
      assert.equal(m.state.pieces[a].length, 3);
      assert.equal(m.turn, null);
    });
    it("a full row clears and scores; bad placements are refused", async () => {
      const { id } = await fresh();
      await set(id, { boards: { [a]: row0, [b]: ".".repeat(64) }, pieces: { [a]: [await piece(0), await piece(1), await piece(2)], [b]: [await piece(0), null, null] } });
      await rejects(h.rpc(a, "bb_place", id, 0, 0, 0), /cant_place/);
      await rejects(h.rpc(a, "bb_place", id, 0, 0, 8), /cant_place/);
      await rejects(h.rpc(a, "bb_place", id, 3, 0, 0), /bad_piece/);
      await h.rpc(a, "bb_place", id, 0, 0, 7);
      const m = await match(id);
      assert.equal(m.state.boards[a], ".".repeat(64));
      assert.equal(m.state.score[a], 1 + 10 + 50);                      // placed + one line + empty-board bonus
      assert.equal(m.state.pieces[a][0], null);
      await rejects(h.rpc(a, "bb_place", id, 0, 1, 1), /bad_piece/);
    });
    it("clearing two lines sends junk to the other board; the last piece refills the tray", async () => {
      const { id } = await fresh();
      const two = ("1111111.").repeat(2).padEnd(64, ".");
      await set(id, { boards: { [a]: two, [b]: ".".repeat(64) }, pieces: { [a]: [await piece(2), null, null], [b]: [await piece(0), null, null] }, idx: { [a]: 3, [b]: 3 } });
      await h.rpc(a, "bb_place", id, 0, 0, 7);                          // a vertical two completes rows 0 and 1
      const m = await match(id);
      assert.equal(m.state.score[a], 2 + 40 + 50);
      assert.equal((m.state.boards[b].match(/x/g) ?? []).length, 2);
      assert.equal(m.state.pieces[a].filter(Boolean).length, 3);
      assert.equal(m.state.idx[a], 6);
    });
    it("time up ends it: the higher score wins and gets XP", async () => {
      await db.query(`delete from public.game_night_xp`);
      const { id } = await fresh();
      await set(id, { score: { [a]: 5, [b]: 80 }, ends_at: 1 });
      await h.rpc(a, "bb_check", id);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, b);
      assert.equal(m.state.xp[b].got, 28);
    });
    it("both boards stuck also ends it", async () => {
      const { id } = await fresh();
      const board = Array.from({ length: 64 }, (_, i) => ((Math.floor(i / 8) + (i % 8)) % 2 === 0 ? "." : "1"));   // a checkerboard: no two empty cells touch
      await set(id, { boards: { [a]: board.join(""), [b]: "1".repeat(64) }, pieces: { [a]: [await piece(0), await piece(1), null], [b]: [await piece(3), null, null] }, stuck: { [a]: false, [b]: true }, score: { [a]: 9, [b]: 3 } });
      await h.rpc(a, "bb_place", id, 0, 0, 0);                          // the h2 left over has nowhere to go
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, a);
    });
  });

  describe("Light Fingers", () => {
    it("grabbing before the lid lifts loses the round", async () => {
      const id = await newMatch("lf");
      const m = await match(id);
      assert.equal(m.state.phase, "wait");
      assert.ok(Number(m.state.lift_at) > Date.now());
      assert.equal(await h.rpc(a, "lf_next", id), false);
      await h.rpc(a, "lf_grab", id);
      const r = await match(id);
      assert.equal(r.state.phase, "result");
      assert.equal(r.state.last.kind, "false");
      assert.equal(r.state.score[b], 1);
      await rejects(h.rpc(b, "lf_grab", id), /too_late/);
    });
    it("the next round starts after the result, and the first grab after the lift wins it", async () => {
      const id = (await db.query(`select id from public.game_matches where game = 'lf' and status = 'active'`)).rows[0].id;
      assert.equal(await h.rpc(b, "lf_next", id), false);                // still showing the result
      await db.query(`update public.game_matches set state = state || '{"next_at": 1}' where id = $1`, [id]);
      assert.equal(await h.rpc(b, "lf_next", id), true);
      assert.equal(await h.rpc(a, "lf_next", id), false);                // second caller is a no-op
      let m = await match(id);
      assert.equal(m.state.round, 2);
      await db.query(`update public.game_matches set state = state || jsonb_build_object('lift_at', $2::bigint) where id = $1`, [id, Date.now() - 200]);
      await h.rpc(a, "lf_grab", id);
      m = await match(id);
      assert.equal(m.state.last.kind, "grab");
      assert.equal(m.state.last.by, a);
      assert.ok(m.state.last.ms >= 200);
      assert.equal(m.state.score[a], 1);
    });
    it("first to three wins, with XP; a round nobody grabs is voided", async () => {
      await db.query(`delete from public.game_night_xp`);
      const id = (await db.query(`select id from public.game_matches where game = 'lf' and status = 'active'`)).rows[0].id;
      const again = async (who) => {
        await db.query(`update public.game_matches set state = state || jsonb_build_object('next_at', 1) where id = $1`, [id]);
        await h.rpc(a, "lf_next", id);
        await db.query(`update public.game_matches set state = state || jsonb_build_object('lift_at', $2::bigint) where id = $1`, [id, Date.now() - 100]);
        await h.rpc(who, "lf_grab", id);
      };
      await again(a);
      let m = await match(id);
      assert.equal(m.state.score[a], 2);
      // a void round
      await db.query(`update public.game_matches set state = state || jsonb_build_object('next_at', 1) where id = $1`, [id]);
      await h.rpc(a, "lf_next", id);
      await db.query(`update public.game_matches set state = state || jsonb_build_object('lift_at', $2::bigint) where id = $1`, [id, Date.now() - 9000]);
      assert.equal(await h.rpc(b, "lf_next", id), true);
      assert.equal((await match(id)).state.last.kind, "void");
      assert.equal((await match(id)).state.score[a], 2);
      await db.query(`update public.game_matches set state = state || jsonb_build_object('lift_at', $2::bigint) where id = $1`, [id, Date.now() - 100]);
      await h.rpc(a, "lf_grab", id);
      m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, a);
      assert.equal(m.state.xp[a].got, 28);
    });
    it("server time is available, and giving up ends any of them with no winner", async () => {
      assert.ok(Math.abs(Number(await h.rpc(a, "server_time_ms")) - Date.now()) < 5000);
      for (const g of ["dom", "bb", "lf"]) {
        const id = await newMatch(g);
        await h.rpc(b, "game_resign", id);
        assert.equal((await match(id)).status, "abandoned");
      }
    });
  });
});
