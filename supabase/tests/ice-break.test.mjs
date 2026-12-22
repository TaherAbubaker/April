import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Ice Break (0047)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async (loose = ["......", "......", "......"]) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "ib" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    await q(`update public.ib_secrets set loose = $2::text[] where match_id = $1`, [id, loose]);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("starts with a full platform, three secret loose blocks, and the inviter's turn", async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "ib" });
    const req = (await q(`select id from public.requests where status = 'pending' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    const m = await match();
    assert.equal(m.game, "ib");
    assert.deepEqual(m.state.grid, ["222222", "222222", "222222"]);
    assert.equal(m.turn, a);
    assert.equal(m.state.loose, null);
    const sec = (await q(`select loose from public.ib_secrets where match_id = $1`, [id]))[0].loose;
    assert.equal(sec.join("").split("L").length - 1, 3);
    assert.equal(JSON.stringify(m.state).includes("L"), false, "loose blocks must not be in the public state");
  });

  it("the secrets table is closed to the players", async () => {
    await assert.rejects(h.as(a, async () => db.query(`select * from public.ib_secrets`)));
  });

  it("a first hit cracks, a second breaks, and the turn passes", async () => {
    await fresh();
    await h.rpc(a, "ib_hit", id, 0, 2);
    let m = await match();
    assert.equal(m.state.grid[2], "122222");
    assert.equal(m.state.last.kind, "crack");
    assert.equal(m.turn, b);
    await rejects(h.rpc(a, "ib_hit", id, 0, 2), /not_your_turn/);
    await h.rpc(b, "ib_hit", id, 0, 2);
    m = await match();
    assert.equal(m.state.grid[2], ".22222");
    assert.equal(m.state.last.kind, "break");
    assert.equal(m.turn, a);
  });

  it("breaking a lower block drops what was above it", async () => {
    await fresh();
    for (const [p, n] of [[a, 1], [b, 1]]) await h.rpc(p, "ib_hit", id, 0, 0);
    const m = await match();
    assert.deepEqual(m.state.grid, ["222222", "222222", "222222".replace("2", ".")].map((r, i) => (i === 2 ? ".22222" : r)));
    assert.deepEqual(m.state.grid[0], "222222");
    assert.equal(m.state.last.drops.length, 2);
  });

  it("rejects an empty square, a bad square and a stranger", async () => {
    await fresh();
    await h.rpc(a, "ib_hit", id, 0, 2); await h.rpc(b, "ib_hit", id, 0, 2);
    await rejects(h.rpc(a, "ib_hit", id, 0, 2), /bad_block/);
    await rejects(h.rpc(a, "ib_hit", id, 9, 0), /bad_block/);
  });

  it("a loose block takes the blocks above and beside it, and the chain is reported", async () => {
    await fresh(["..L...", "......", "......"]);
    await h.rpc(a, "ib_hit", id, 2, 0); await h.rpc(b, "ib_hit", id, 2, 0);
    const m = await match();
    assert.equal(m.state.last.kind, "chain");
    // (2,0) broke, the block above it and the two beside it too
    assert.equal(m.state.last.broke.length, 4);
    // the blocks above the gaps dropped to fill them
    assert.deepEqual(m.state.grid, ["222222", "22.222", "2...22"]);
  });

  it("the penguin falls when the middle is gone, and whoever hit last loses", async () => {
    await fresh();
    // break columns 2 and 3 from the top until they hold two blocks
    const seq = [[2, 2], [2, 2], [3, 2], [3, 2], [2, 1], [2, 1], [3, 1], [3, 1]];
    let who = [a, b];
    let i = 0;
    for (const [c, r] of seq) {
      const m = await match();
      if (m.status !== "active") break;
      await h.rpc(who[i % 2], "ib_hit", id, c, r);
      i++;
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.fallen, true);
    assert.equal(m.state.last.kind, "fall");
    const loser = who[(i - 1) % 2];
    assert.notEqual(m.winner, loser);
    assert.ok(m.winner);
    assert.notEqual(m.state.loose, null, "loose blocks are shown after the end");
    await rejects(h.rpc(a, "ib_hit", id, 0, 0), /game_over/);
  });

  it("after ten hits the ice is warm and every block breaks in one hit", async () => {
    await fresh();
    const order = [[0, 2], [0, 2], [1, 2], [1, 2], [4, 2], [4, 2], [5, 2], [5, 2], [0, 1], [0, 1]];
    let i = 0;
    for (const [c, r] of order) { await h.rpc([a, b][i % 2], "ib_hit", id, c, r); i++; }
    let m = await match();
    assert.equal(m.state.warm, true);
    const before = m.state.grid[1];
    await h.rpc([a, b][i % 2], "ib_hit", id, 1, 1);
    m = await match();
    assert.equal(m.state.last.kind, "break");
    assert.notEqual(m.state.grid[1], before);
  });

  it("giving up is not a loss for either player", async () => {
    await fresh();
    await h.rpc(a, "game_resign", id);
    const m = await match();
    assert.equal(m.status, "abandoned");
  });

  it("only the two players can hit", async () => {
    await fresh();
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    const c = (await q(`insert into auth.users (email) values ('s@t.dev') returning id`))[0].id;
    await q(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    await rejects(h.rpc(c, "ib_hit", id, 0, 0), /no_such_match/);
  });
});
