import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

describe("Mode chosen in the invite (0046)", () => {
  let db, h, a, b;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const play = async (payload) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", payload);
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    const id = await h.rpc(b, "game_accept_invite", req);
    return (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("pool starts in April's mode when the invite says so", async () => {
    const m = await play({ game: "pl", mode: "april" });
    assert.equal(m.game, "pl");
    assert.equal(m.state.mode, "april");
    assert.ok(Array.isArray(m.state.orbs));
  });
  it("pool without a mode stays normal", async () => {
    const m = await play({ game: "pl" });
    assert.notEqual(m.state.mode, "april");
  });
  it("other side starts in rival mode when the invite says so", async () => {
    const m = await play({ game: "os", mode: "rival" });
    assert.equal(m.state.mode, "rival");
    assert.equal(m.state.max, 2);
  });
  it("other side defaults to co-op, and a junk mode is ignored", async () => {
    const m = await play({ game: "os", mode: "banana" });
    assert.notEqual(m.state.mode, "rival");
    assert.equal(m.state.max, 3);
  });
  it("minefield duel/co-op and other games still route", async () => {
    const m = await play({ game: "ms", mode: "coop" });
    assert.equal(m.state.mode, "coop");
    assert.equal((await play({ game: "lt" })).game, "lt");
  });
});
