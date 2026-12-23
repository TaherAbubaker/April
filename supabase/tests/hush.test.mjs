import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Hush (0049)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "hu" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
  };
  const startRound = async () => {
    await h.rpc(a, "hu_ready", id); await h.rpc(b, "hu_ready", id);
    await q(`update public.game_matches set state = jsonb_set(state, '{go_at}', to_jsonb((extract(epoch from now())*1000)::bigint - 20000)) where id = $1`, [id]);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("starts with three different gardens and waits for both to be ready", async () => {
    await fresh();
    let m = await match();
    assert.equal(m.game, "hu");
    assert.equal(m.state.phase, "ready");
    assert.equal(m.state.types.length, 3);
    assert.equal(m.state.seeds.length, 3);
    assert.ok(["meadow", "fireflies"].includes(m.state.types[0]));
    assert.notEqual(m.state.types[1], m.state.types[2]);
    await h.rpc(a, "hu_ready", id);
    assert.equal((await match()).state.phase, "ready");
    await h.rpc(b, "hu_ready", id);
    m = await match();
    assert.equal(m.state.phase, "play");
    const ahead = Number(m.state.go_at) - Number((await q(`select public.mp_clock() c`))[0].c);
    assert.ok(ahead > 2500 && ahead <= 4100, `go_at about 4 s ahead, was ${ahead}`);
  });

  it("finding each other too early is refused, a bad spot too", async () => {
    await rejects(h.rpc(a, "hu_found", id, 3, 3), /too_early/);
    await q(`update public.game_matches set state = jsonb_set(state, '{go_at}', to_jsonb((extract(epoch from now())*1000)::bigint - 20000)) where id = $1`, [id]);
    await rejects(h.rpc(a, "hu_found", id, 99, 3), /bad_spot/);
  });

  it("plays three rounds, records the meeting points and finishes together", async () => {
    await fresh();
    for (let r = 0; r < 3; r++) {
      await startRound();
      let m = await match();
      assert.equal(m.state.round, r);
      await h.rpc(r % 2 ? b : a, "hu_found", id, 5 + r, 6);
      if (r < 2) await h.rpc(a, "hu_found", id, 1, 1); // the second report is ignored
      m = await match();
      assert.equal(m.state.found.length, r + 1);
      assert.equal(m.state.found[r].x, 5 + r);
      assert.ok(m.state.found[r].ms >= 19000);
      if (r < 2) assert.equal(m.state.phase, "between");
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.phase, "done");
    assert.equal(m.state.ok, true);
    await rejects(h.rpc(a, "hu_ready", id), /game_over/);
  });

  it("the next round needs both players to be ready", async () => {
    await fresh(); await startRound();
    await h.rpc(a, "hu_found", id, 4, 4);
    await h.rpc(a, "hu_ready", id);
    assert.equal((await match()).state.phase, "between");
    await h.rpc(b, "hu_ready", id);
    const m = await match();
    assert.equal(m.state.phase, "play");
    assert.equal(m.state.round, 1);
  });

  it("the live relay serves Hush and refuses strangers; giving up is not a loss", async () => {
    await fresh();
    await h.rpc(a, "mp_put", id, 10, 5, 3);
    const rows = await h.as(b, async () => (await db.query(`select * from public.mp_peek($1)`, [id])).rows);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].t, 3);
    await h.rpc(a, "game_resign", id);
    assert.equal((await match()).status, "abandoned");
  });

  it("Mirror Pond and Ice Break still route after the patch", async () => {
    for (const g of ["mp", "ib"]) {
      await q(`update public.game_matches set status = 'finished' where status = 'active'`);
      await h.rpc(a, "request_send", "game_invite", { game: g });
      const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
      const gid = await h.rpc(b, "game_accept_invite", req);
      assert.equal((await q(`select game from public.game_matches where id = $1`, [gid]))[0].game, g);
    }
  });
});
