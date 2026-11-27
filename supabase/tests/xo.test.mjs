import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("XO (0015)", () => {
  let db, h, a, b;
  const newMatch = async (from = a, to = b) => {
    await h.rpc(from, "request_send", "game_invite", { game: "xo" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(to, "game_accept_invite", req);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  // play a list of cells, alternating from whoever's turn it is
  const play = async (id, cells) => {
    for (const c of cells) {
      const m = await match(id);
      await h.rpc(m.turn, "xo_play", id, c);
    }
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("accepting an invite starts an empty board with one X and one O", async () => {
    const id = await newMatch();
    const m = await match(id);
    assert.equal(m.game, "xo");
    assert.equal(m.status, "active");
    assert.equal(m.state.board, ".........");
    assert.deepEqual(Object.values(m.state.marks).sort(), ["o", "x"]);
    assert.equal(m.state.marks[m.turn], "x");   // X goes first
  });

  it("only the player whose turn it is may place a mark, on an empty cell in range", async () => {
    const id = (await db.query(`select id from public.game_matches where status = 'active'`)).rows[0].id;
    const m = await match(id);
    const other = m.turn === a ? b : a;
    await rejects(h.rpc(other, "xo_play", id, 0), /not_your_turn/);
    await rejects(h.rpc(m.turn, "xo_play", id, 9), /bad_cell/);
    await rejects(h.rpc(m.turn, "xo_play", id, -1), /bad_cell/);
    await h.rpc(m.turn, "xo_play", id, 4);
    const after = await match(id);
    assert.equal(after.state.board[4], "x");
    assert.equal(after.turn, other);
    await rejects(h.rpc(other, "xo_play", id, 4), /cell_taken/);
  });

  it("three in a row wins: +1 scoreboard point, winner 28 XP, loser 8, and the line is recorded", async () => {
    await db.query(`delete from public.game_night_xp`);
    const id = await newMatch();
    const first = (await match(id)).turn;          // X: 0, 1, 2 across the top
    await play(id, [0, 3, 1, 4, 2]);
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, first);
    assert.deepEqual(m.state.lines, [0, 1, 2]);
    const loser = first === a ? b : a;
    assert.equal(m.state.xp[first].got, 28);
    assert.equal(m.state.xp[loser].got, 8);
    const board = await h.rpc(a, "game_scoreboard");
    assert.equal(board.wins[first], 1);
    await rejects(h.rpc(loser, "xo_play", id, 8), /game_over/);
  });

  it("a full board with no line is a draw: no point, +8 XP each", async () => {
    await db.query(`delete from public.game_night_xp`);
    const id = await newMatch();
    // x o x / x o o / o x x  (X always moves first)
    await play(id, [0, 1, 2, 4, 3, 5, 7, 6, 8]);
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, null);
    assert.equal(m.state.xp[a].got, 8);
    assert.equal(m.state.xp[b].got, 8);
  });

  it("giving up just ends the game: no winner, no point", async () => {
    const id = await newMatch();
    const m = await match(id);
    await h.rpc(m.turn, "xo_resign", id);
    const after = await match(id);
    assert.equal(after.status, "abandoned");
    assert.equal(after.winner, null);
  });

  it("UNO invites still work, and an XO match cannot be played with UNO rules", async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "uno" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    const id = await h.rpc(b, "game_accept_invite", req);
    assert.equal((await match(id)).game, "uno");
    await rejects(h.rpc(a, "xo_play", id, 0), /no_such_match/);
    await h.rpc(a, "request_send", "game_invite", { game: "chess" });
    const bad = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    await rejects(h.rpc(b, "game_accept_invite", bad), /unknown_game/);
  });
});
