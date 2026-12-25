import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Puzzle Nook (0054)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async (game, mode, diff) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game, mode, diff });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const solOf = async (puzzle) => (await q(`select sol from public.pz_puzzles where id = $1`, [puzzle]))[0].sol;

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("seeds the puzzles and counts 32 games", async () => {
    assert.equal((await q(`select count(*)::int n from public.pz_puzzles`))[0].n, 134);
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 32);
  });

  it("takes mode and difficulty from the invite", async () => {
    let m = await fresh("tt", "race", "medium");
    assert.equal(m.game, "tt");
    assert.equal(m.state.mode, "race");
    assert.equal(m.state.diff, "medium");
    assert.equal(m.state.n, 8);
    assert.deepEqual(Object.keys(m.state.grids).sort(), [a, b].sort());
    assert.equal(m.state.hints, 0);
    m = await fresh("sd", undefined, "mini");
    assert.equal(m.state.mode, "split");
    assert.equal(m.state.n, 6);
    m = await fresh("sd", "split", "bogus");
    assert.equal(m.state.diff, "easy");
    assert.equal(m.state.parity[a], "odd");
    assert.equal(m.state.parity[b], "even");
  });

  it("Tents split mode: each player gets only their half of the clues", async () => {
    const m = await fresh("tt", "split", "easy");
    assert.equal(m.state.rows, undefined);
    assert.equal(m.state.cols, undefined);
    const mineA = await h.rpc(a, "pz_mine", id);
    const mineB = await h.rpc(b, "pz_mine", id);
    assert.ok(Array.isArray(mineA.rows) && mineA.cols === undefined);
    assert.ok(Array.isArray(mineB.cols) && mineB.rows === undefined);
    assert.equal(mineA.rows.length, 6);
  });

  it("Tents: trees are locked, the shared grid solves, both get XP, the solve is recorded", async () => {
    const m = await fresh("tt", "split", "easy");
    const sol = await solOf(m.state.puzzle);
    const tree = m.state.start.indexOf("R");
    await rejects(h.rpc(a, "pz_set", id, tree, "T"), /locked_cell/);
    await rejects(h.rpc(a, "pz_set", id, 0, "X"), /bad_value/);
    await rejects(h.rpc(a, "pz_set", id, 99, "T"), /bad_cell/);
    const tents = [...sol].map((c, i) => (c === "T" ? i : -1)).filter((i) => i >= 0);
    // grass marks do not count, and the other player can place too
    const empty = [...sol].findIndex((c, i) => c === "." && m.state.start[i] === ".");
    await h.rpc(b, "pz_set", id, empty, "g");
    for (let i = 0; i < tents.length; i++) await h.rpc(i % 2 ? b : a, "pz_set", id, tents[i], "T");
    const done = await match();
    assert.equal(done.state.phase, "done");
    assert.equal(done.status, "finished");
    assert.ok(done.state.xp);
    assert.ok(done.state.secs >= 1);
    await rejects(h.rpc(a, "pz_set", id, empty, "."), /game_over/);
    const rows = await q(`select * from public.pz_done where puzzle_id = $1`, [m.state.puzzle]);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].mode, "split");
    const all = await h.rpc(a, "pz_mine", id);
    assert.ok(all.rows && all.cols);
  });

  it("Tents race: each has their own grid, first to finish wins", async () => {
    const m = await fresh("tt", "race", "easy");
    const sol = await solOf(m.state.puzzle);
    const tents = [...sol].map((c, i) => (c === "T" ? i : -1)).filter((i) => i >= 0);
    await h.rpc(b, "pz_set", id, tents[0], "T");
    let cur = await match();
    assert.equal(cur.state.grids[a][tents[0]], ".", "the other grid is untouched");
    const mineB = await h.rpc(b, "pz_mine", id);
    assert.ok(mineB.rows && mineB.cols);
    await rejects(h.rpc(a, "pz_hint", id), /bad_phase/);
    for (const t of tents) await h.rpc(a, "pz_set", id, t, "T");
    cur = await match();
    assert.equal(cur.state.phase, "done");
    assert.equal(cur.winner, a);
  });

  it("Sudoku Odd and Even: you may only place and clear your own parity", async () => {
    const m = await fresh("sd", "split", "easy");
    const sol = await solOf(m.state.puzzle);
    const empties = [...m.state.start].map((c, i) => (c === "." ? i : -1)).filter((i) => i >= 0);
    const given = [...m.state.start].findIndex((c) => c !== ".");
    await rejects(h.rpc(a, "pz_set", id, given, "5"), /locked_cell/);
    const oddCell = empties.find((i) => Number(sol[i]) % 2 === 1);
    const evenCell = empties.find((i) => Number(sol[i]) % 2 === 0);
    await rejects(h.rpc(a, "pz_set", id, evenCell, sol[evenCell]), /wrong_parity/);
    await rejects(h.rpc(b, "pz_set", id, oddCell, sol[oddCell]), /wrong_parity/);
    await h.rpc(a, "pz_set", id, oddCell, sol[oddCell]);
    await rejects(h.rpc(b, "pz_set", id, oddCell, "."), /wrong_parity/);
    await h.rpc(a, "pz_set", id, oddCell, ".");
    // solve it together
    for (const i of empties) await h.rpc(Number(sol[i]) % 2 ? a : b, "pz_set", id, i, sol[i]);
    const done = await match();
    assert.equal(done.state.phase, "done");
    assert.ok(done.state.xp);
  });

  it("Sudoku: a full but wrong grid is flagged, and hints fix it (three at most)", async () => {
    const m = await fresh("sd", "split", "mini");
    const sol = await solOf(m.state.puzzle);
    const empties = [...m.state.start].map((c, i) => (c === "." ? i : -1)).filter((i) => i >= 0);
    // fill every empty cell with the right digit except the first, which gets a wrong one of the right parity
    const wrongFor = (d) => String(((Number(d) + 1) % 6) + 1 === Number(d) ? ((Number(d) + 3) % 6) + 1 : ((Number(d) + 1) % 6) + 1);
    const w = empties[0];
    let wrong = wrongFor(sol[w]);
    if (Number(wrong) % 2 !== Number(sol[w]) % 2) wrong = String(((Number(sol[w]) + 1) % 6) + 1);
    if (Number(wrong) % 2 !== Number(sol[w]) % 2) wrong = String(((Number(sol[w]) + 3) % 6) + 1);
    assert.notEqual(wrong, sol[w]);
    for (const i of empties) await h.rpc(Number(sol[i]) % 2 ? a : b, "pz_set", id, i, i === w ? wrong : sol[i]);
    let cur = await match();
    assert.equal(cur.state.phase, "play");
    assert.equal(cur.state.full, true);
    await h.rpc(a, "pz_hint", id);
    cur = await match();
    assert.equal(cur.state.phase, "done");
    assert.equal(cur.state.hints, 2);
  });

  it("hints run out after three", async () => {
    const m = await fresh("sd", "split", "hard");
    for (let i = 0; i < 3; i++) await h.rpc(i % 2 ? a : b, "pz_hint", id);
    await rejects(h.rpc(a, "pz_hint", id), /no_hints/);
    assert.equal((await match()).state.hints, 0);
    assert.equal(m.state.hints, 3);
  });

  it("a Tents hint takes back a wrong tent before placing a right one", async () => {
    const m = await fresh("tt", "split", "easy");
    const sol = await solOf(m.state.puzzle);
    const wrongCell = [...sol].findIndex((c, i) => c === "." && m.state.start[i] === ".");
    await h.rpc(a, "pz_set", id, wrongCell, "T");
    await h.rpc(b, "pz_hint", id);
    assert.equal((await match()).state.grids.shared[wrongCell], ".");
    await h.rpc(b, "pz_hint", id);
    const g = (await match()).state.grids.shared;
    assert.equal([...g].filter((c) => c === "T").length, 1);
  });

  it("the room meets every mini puzzle once before any repeats", async () => {
    const before = (await q(`select count(*)::int n from public.pz_seen where puzzle_id like 'sd-mi-%'`))[0].n;
    const picks = [];
    for (let i = 0; i < 16 - before; i++) picks.push((await fresh("sd", "split", "mini")).state.puzzle);
    assert.equal(new Set(picks).size, picks.length, "no repeats while unseen puzzles remain");
    assert.equal((await q(`select count(*)::int n from public.pz_seen where puzzle_id like 'sd-mi-%'`))[0].n, 16);
  });

  it("answers and the puzzle table are locked; solves are visible to room members only", async () => {
    await q(`alter table auth.users disable trigger on_auth_user_created`);
    const stranger = (await q(`insert into auth.users (id, email) values (gen_random_uuid(), 's@t.dev') returning id`))[0].id;
    await q(`insert into public.profiles (id, display_name) values ($1, 'S')`, [stranger]);
    await q(`alter table auth.users enable trigger on_auth_user_created`);
    await h.as(a, async () => {
      await assert.rejects(db.query(`select * from public.pz_puzzles`), /permission denied/);
      await assert.rejects(db.query(`select * from public.pz_seen`), /permission denied/);
      assert.ok((await db.query(`select * from public.pz_done`)).rows.length > 0);
      await assert.rejects(db.query(`insert into public.pz_done (room_id, kind, diff, mode, secs, puzzle_id) select room_id, 'tt', 'easy', 'split', 1, 'x' from public.pz_done limit 1`));
    });
    await h.as(stranger, async () => {
      assert.equal((await db.query(`select * from public.pz_done`)).rows.length, 0);
    });
    await rejects(h.rpc(stranger, "pz_mine", id), /no_such_match|not/);
  });
});
