import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Classics: Rock Paper Scissors, 4 in a Row, Dots and Boxes (0016)", () => {
  let db, h, a, b;
  const newMatch = async (game, from = a, to = b) => {
    await h.rpc(from, "request_send", "game_invite", { game });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(to, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const other = (u) => (u === a ? b : a);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  describe("Rock Paper Scissors", () => {
    it("starts best of three with nobody's turn; picks stay sealed until both are in", async () => {
      const id = await newMatch("rps");
      const m = await match(id);
      assert.equal(m.game, "rps");
      assert.equal(m.turn, null);
      await h.rpc(a, "rps_pick", id, "r");
      const s = (await match(id)).state;
      assert.deepEqual(s.locked, { [a]: true });
      assert.equal(JSON.stringify(s).includes('"r"'), false);          // the pick itself is not in public state
      await rejects(h.rpc(a, "rps_pick", id, "p"), /already_picked/);
      await rejects(h.rpc(b, "rps_pick", id, "x"), /bad_pick/);
      await rejects(db.query(`select * from public.rps_picks`).then(async () => { await db.exec(`set role authenticated`); await db.query(`select * from public.rps_picks`); }), /permission denied/);
      await db.exec(`reset role`);
    });
    it("rock beats scissors, a draw replays the round, two round wins take the match with XP and a point", async () => {
      const id = (await db.query(`select id from public.game_matches where status = 'active'`)).rows[0].id;
      await h.rpc(b, "rps_pick", id, "s");                              // a: rock vs b: scissors -> a wins round 1
      let s = (await match(id)).state;
      assert.equal(s.score[a], 1);
      assert.equal(s.round, 2);
      assert.deepEqual(s.rounds[0].picks, { [a]: "r", [b]: "s" });
      await h.rpc(a, "rps_pick", id, "p"); await h.rpc(b, "rps_pick", id, "p");   // draw
      s = (await match(id)).state;
      assert.equal(s.round, 3);
      assert.equal(s.rounds[1].winner, null);
      assert.equal(s.score[a], 1);
      await db.query(`delete from public.game_night_xp`);
      await h.rpc(a, "rps_pick", id, "p"); await h.rpc(b, "rps_pick", id, "r");   // paper beats rock -> a wins
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, a);
      assert.equal(m.state.xp[a].got, 28);
      assert.equal(m.state.xp[b].got, 8);
      await rejects(h.rpc(a, "rps_pick", id, "r"), /game_over/);
    });
    it("giving up just ends the game: nobody wins, nobody loses, no XP", async () => {
      await db.query(`delete from public.game_night_xp`);
      const before = (await db.query(`select count(*)::int n from public.game_matches where status = 'finished' and winner is not null`)).rows[0].n;
      const id = await newMatch("rps");
      await h.rpc(a, "game_resign", id);
      const m = await match(id);
      assert.equal(m.status, "abandoned");
      assert.equal(m.winner, null);
      assert.equal(m.state.last.kind, "resign");
      assert.equal((await db.query(`select count(*)::int n from public.game_night_xp`)).rows[0].n, 0);
      assert.equal((await db.query(`select count(*)::int n from public.game_matches where status = 'finished' and winner is not null`)).rows[0].n, before);
    });
    it("the same goes for XO and UNO", async () => {
      const x = await newMatch("xo");
      await h.rpc(b, "xo_resign", x);
      assert.equal((await match(x)).status, "abandoned");
      assert.equal((await match(x)).winner, null);
      const u = await newMatch("uno");
      await h.rpc(a, "uno_resign", u);
      assert.equal((await match(u)).status, "abandoned");
      assert.equal((await match(u)).winner, null);
    });
  });

  describe("4 in a Row", () => {
    const drop = async (id, cols) => { for (const c of cols) await h.rpc((await match(id)).turn, "c4_drop", id, c); };
    it("discs fall to the lowest free row, turns alternate, bad moves are refused", async () => {
      const id = await newMatch("c4");
      const m = await match(id);
      assert.equal(m.state.board.length, 42);
      assert.equal(m.state.marks[m.turn], "r");
      await rejects(h.rpc(other(m.turn), "c4_drop", id, 3), /not_your_turn/);
      await rejects(h.rpc(m.turn, "c4_drop", id, 7), /bad_column/);
      await h.rpc(m.turn, "c4_drop", id, 3);
      await h.rpc(other(m.turn), "c4_drop", id, 3);
      const s = (await match(id)).state;
      assert.equal(s.board[5 * 7 + 3], "r");
      assert.equal(s.board[4 * 7 + 3], "y");
    });
    it("a full column refuses more discs", async () => {
      const id = await newMatch("c4");
      await drop(id, [0, 0, 0, 0, 0, 0]);
      await rejects(h.rpc((await match(id)).turn, "c4_drop", id, 0), /column_full/);
    });
    it("four across wins and records the line", async () => {
      await db.query(`delete from public.game_night_xp`);
      const id = await newMatch("c4");
      const first = (await match(id)).turn;
      await drop(id, [0, 0, 1, 1, 2, 2, 3]);                              // red along the bottom: 0 1 2 3
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, first);
      assert.deepEqual([...m.state.lines].sort((x, y) => x - y), [35, 36, 37, 38]);
      assert.equal(m.state.xp[first].got, 28);
    });
    it("four up and four on a diagonal win too", async () => {
      let id = await newMatch("c4");
      let first = (await match(id)).turn;
      await drop(id, [0, 1, 0, 1, 0, 1, 0]);                              // red stacks column 0
      assert.equal((await match(id)).winner, first);
      id = await newMatch("c4");
      first = (await match(id)).turn;
      // red: col0 (r5), col1 (r4 after one y), col2 (r3), col3 (r2)  -> rising diagonal
      await drop(id, [0, 1, 1, 2, 3, 2, 2, 3, 6, 3, 3]);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, first);
    });
    it("a full board with no four is a draw", async () => {
      const id = await newMatch("c4");
      const first = (await match(id)).turn;                               // first plays red
      let b2 = "";
      for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) b2 += r === 0 && c === 6 ? "." : (c + Math.floor(r / 2)) % 2 === 0 ? "r" : "y";
      await db.query(`update public.game_matches set state = state || jsonb_build_object('board', $2::text) where id = $1`, [id, b2]);
      await h.rpc(first, "c4_drop", id, 6);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, null);
    });
  });

  describe("Dots and Boxes (6x6 boxes)", () => {
    it("starts as 7x7 dots; a line that closes no box passes the turn; closing a box scores and keeps the turn", async () => {
      const id = await newMatch("dab");
      const m = await match(id);
      const p = m.turn, q = other(p);
      assert.equal(m.state.edges.length, 84);
      assert.equal(m.state.boxes.length, 36);
      await rejects(h.rpc(q, "dab_line", id, 0), /not_your_turn/);
      await rejects(h.rpc(p, "dab_line", id, 84), /bad_edge/);
      // box 0 sides: top 0, bottom 6, left 42, right 43
      await h.rpc(p, "dab_line", id, 0);
      await h.rpc(q, "dab_line", id, 6);
      await h.rpc(p, "dab_line", id, 42);
      await rejects(h.rpc(p, "dab_line", id, 1), /not_your_turn/);
      await h.rpc(q, "dab_line", id, 43);                                 // q closes box 0
      const s = await match(id);
      assert.equal(s.state.boxes[0], s.state.marks[q]);
      assert.equal(s.state.score[q], 1);
      assert.equal(s.turn, q);
      await rejects(h.rpc(q, "dab_line", id, 43), /edge_taken/);
    });
    it("one line can close two boxes; more boxes wins when the grid is full", async () => {
      await db.query(`delete from public.game_night_xp`);
      const id = await newMatch("dab");
      const first = (await match(id)).turn;
      const second = other(first);
      const marks = (await match(id)).state.marks;
      const edges = Array(84).fill("a");
      edges[43] = ".";                                                    // shared by boxes 0 and 1
      const boxes = Array(36).fill(".");
      for (let i = 2; i < 36; i++) boxes[i] = i < 19 ? marks[second] : marks[first];   // 17 vs 17
      await db.query(`update public.game_matches set state = state || jsonb_build_object('edges', $2::text, 'boxes', $3::text, 'score', jsonb_build_object($4::text, 17, $5::text, 17)) where id = $1`, [
        id, edges.join(""), boxes.join(""), first, second,
      ]);
      const before = (await db.query(`select xp from public.room_progression`)).rows[0].xp;
      await h.rpc(first, "dab_line", id, 43);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, first);
      assert.equal(m.state.score[first], 19);
      assert.equal(m.state.xp[first].got, 28);
      assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, before + 36);
    });
    it("an equal split of boxes is a draw", async () => {
      const id = await newMatch("dab");
      const first = (await match(id)).turn;
      const second = other(first);
      const marks = (await match(id)).state.marks;
      const edges = Array(84).fill("a"); edges[0] = ".";
      const boxes = Array(36).fill(".");
      for (let i = 1; i < 36; i++) boxes[i] = i <= 18 ? marks[second] : marks[first];  // second 18, first 17
      await db.query(`update public.game_matches set state = state || jsonb_build_object('edges', $2::text, 'boxes', $3::text, 'score', jsonb_build_object($4::text, 17, $5::text, 18)) where id = $1`, [
        id, edges.join(""), boxes.join(""), first, second,
      ]);
      await h.rpc(first, "dab_line", id, 0);
      const m = await match(id);
      assert.equal(m.status, "finished");
      assert.equal(m.winner, null);
    });
    it("a 4x4 match that was already open still plays by its own size", async () => {
      const id = await newMatch("dab");
      const p = (await match(id)).turn;
      await db.query(`update public.game_matches set state = state - 'n' || jsonb_build_object('edges', repeat('.', 40), 'boxes', repeat('.', 16)) where id = $1`, [id]);
      await h.rpc(p, "dab_line", id, 39);
      assert.equal((await match(id)).state.edges[39], (await match(id)).state.marks[p]);
      await rejects(h.rpc((await match(id)).turn, "dab_line", id, 40), /bad_edge/);
    });
  });

  it("every old game still accepts invites, and unknown games are refused", async () => {
    assert.equal((await match(await newMatch("xo"))).game, "xo");
    assert.equal((await match(await newMatch("uno"))).game, "uno");
    await h.rpc(a, "request_send", "game_invite", { game: "chess" });
    const bad = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    await rejects(h.rpc(b, "game_accept_invite", bad), /unknown_game/);
  });
});
