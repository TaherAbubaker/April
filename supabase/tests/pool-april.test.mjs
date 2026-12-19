import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Pool, April's mode (0040)", () => {
  let db, h, a, b;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const newMatch = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "pl" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };
  const close = (id) => db.query(`update public.game_matches set status = 'abandoned' where id = $1`, [id]);
  /** A table set up for a shot by `who`: they are solids, the other player stripes, a few balls left. */
  const setup = async (id, who, patch = {}) => {
    const other = who === a ? b : a;
    const st = {
      mode: "april", shots: 5, inhand: false, balls: { 0: [200, 200], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] },
      groups: { [who]: "solid", [other]: "stripe" }, held: { [a]: [], [b]: [] }, streak: { [a]: 0, [b]: 0 }, orbs: [{ id: 1, x: 300, y: 150 }], orb_seq: 1,
      bomb: 9, slow: null, perks: [], ...patch,
    };
    await db.query(`update public.game_matches set turn = $2, state = state || $3::jsonb where id = $1`, [id, who, JSON.stringify(st)]);
  };
  const shoot = (id, who, balls, first, extra = {}) =>
    h.rpc(who, "pl_shoot", id, 600, 0, balls, first, null, extra.use ?? null, extra.sx ?? 0, extra.sy ?? 0, extra.got ?? [], extra.burst ?? 0);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("starts in Normal mode and either player can pick April's before the first shot", async () => {
    const id = await newMatch();
    assert.equal((await match(id)).state.mode, "normal");
    await h.rpc(b, "pl_set_mode", id, "april");
    const m = await match(id);
    assert.equal(m.state.mode, "april");
    assert.equal(m.state.orbs.length, 1);
    assert.ok(m.state.bomb >= 1 && m.state.bomb <= 15 && m.state.bomb !== 8);
    assert.deepEqual(m.state.held[a], []);
    await h.rpc(a, "pl_set_mode", id, "normal");
    assert.equal((await match(id)).state.orbs, undefined);
    await rejects(h.rpc(a, "pl_set_mode", id, "chaos"), /bad_mode/);
    await close(id);
  });

  it("achievements give perks: a starting power-up for each player and wider pockets", async () => {
    const room = (await db.query(`select room_id from public.game_matches limit 1`)).rows[0].room_id;
    for (const k of ["p1", "p2", "p3", "p4"]) await db.query(`insert into public.room_achievements (room_id, key) values ($1, $2) on conflict do nothing`, [room, k]);
    const id = await newMatch();
    await h.rpc(a, "pl_set_mode", id, "april");
    const m = await match(id);
    assert.ok(m.state.perks.includes("start") && m.state.perks.includes("wide"));
    assert.equal(m.state.held[a].length, 1);
    assert.equal(m.state.held[b].length, 1);
    await close(id);
    await db.query(`delete from public.room_achievements where key like 'p_'`);
  });

  it("the mode is locked once the first shot is taken", async () => {
    const id = await newMatch();
    await db.query(`update public.game_matches set state = state || '{"shots": 1}'::jsonb where id = $1`, [id]);
    await rejects(h.rpc(a, "pl_set_mode", id, "april"), /already_started/);
    await close(id);
  });

  it("rolling over an orb pays out a power-up the server picks, and the orb is gone", async () => {
    const id = await newMatch();
    await setup(id, a);
    await shoot(id, a, { 0: [250, 210], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1, { got: [1] });
    const m = await match(id);
    assert.equal(m.state.held[a].length, 1);
    assert.ok(["ghost", "magnet", "longaim", "shield", "second", "bouncer", "freeze"].includes(m.state.held[a][0]));
    assert.ok(!m.state.orbs.some((o) => o.id === 1));
    assert.deepEqual(m.state.last.fx.got, [1]);
    await close(id);
  });

  it("orbs that are not on the table, power-ups you do not hold, and April-only fields in Normal are all refused", async () => {
    const id = await newMatch();
    await setup(id, a);
    const t = { 0: [250, 210], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] };
    await rejects(shoot(id, a, t, 1, { got: [99] }), /bad_shot/);
    await rejects(shoot(id, a, t, 1, { use: "ghost" }), /no_such_power/);
    await rejects(shoot(id, a, t, 1, { sx: 2 }), /bad_shot/);
    await setup(id, a, { mode: "normal" });
    await rejects(shoot(id, a, t, 1, { got: [1] }), /bad_shot/);
    await rejects(shoot(id, a, t, 1, { burst: 9 }), /bad_shot/);
    await close(id);
  });

  it("a streak of three legal pots pays out a power-up, and a miss resets it", async () => {
    const id = await newMatch();
    await setup(id, a, { streak: { [a]: 2, [b]: 0 }, orbs: [] });
    await shoot(id, a, { 0: [250, 210], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1);
    let m = await match(id);
    assert.equal(m.state.streak[a], 3);
    assert.equal(m.state.held[a].length, 1);
    assert.equal(m.turn, a);
    assert.equal(m.state.last.fx.pb, 6, "two in a row already widened the pockets for this shot");
    await shoot(id, a, { 0: [250, 210], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 2);
    m = await match(id);
    assert.equal(m.state.streak[a], 0);
    assert.equal(m.turn, b);
    await close(id);
  });

  it("freeze weakens the other player's next shot, once", async () => {
    const id = await newMatch();
    await setup(id, a, { held: { [a]: ["freeze"], [b]: [] } });
    await shoot(id, a, { 0: [250, 210], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1, { use: "freeze" });
    let m = await match(id);
    assert.equal(m.state.slow, b);
    assert.deepEqual(m.state.held[a], []);
    await rejects(h.rpc(b, "pl_shoot", id, 1500, 0, m.state.balls, 9), /bad_shot/);
    await db.query(`update public.game_matches set state = jsonb_set(state, '{balls}', '{"0":[200,200],"9":[500,300],"8":[560,200],"1":[300,200],"2":[300,300]}') where id = $1`, [id]);
    await h.rpc(b, "pl_shoot", id, 1000, 0, { 0: [220, 200], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 9);
    m = await match(id);
    assert.equal(m.state.slow, null);
    await close(id);
  });

  it("shield saves you from ball in hand after a foul, and is only spent when it was needed", async () => {
    const id = await newMatch();
    await setup(id, a, { held: { [a]: ["shield"], [b]: [] } });
    // clean shot: shield not spent
    await shoot(id, a, { 0: [250, 210], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1, { use: "shield" });
    let m = await match(id);
    assert.deepEqual(m.state.held[a], ["shield"]);
    // foul (scratch): shield is used and the other player does not get ball in hand
    await setup(id, a, { held: { [a]: ["shield"], [b]: [] } });
    await shoot(id, a, { 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1, { use: "shield" });
    m = await match(id);
    assert.equal(m.state.inhand, false);
    assert.deepEqual(m.state.held[a], []);
    assert.equal(m.turn, b);
    await close(id);
  });

  it("second chance brings the turn back after a miss", async () => {
    const id = await newMatch();
    await setup(id, a, { held: { [a]: ["second"], [b]: [] } });
    await shoot(id, a, { 0: [250, 210], 1: [300, 200], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1, { use: "second" });
    const m = await match(id);
    assert.equal(m.turn, a);
    assert.deepEqual(m.state.held[a], []);
    assert.equal(m.state.streak[a], 0, "a retry is not a pot");
    await close(id);
  });

  it("a bomb that goes off is removed without counting as a pot, and a new ball is armed", async () => {
    const id = await newMatch();
    await setup(id, a, { bomb: 9 });
    await shoot(id, a, { 0: [250, 210], 1: [300, 200], 2: [300, 300], 8: [560, 200] }, 9, { burst: 9 });
    const m = await match(id);
    assert.deepEqual(m.state.potted[a], []);
    assert.ok(m.state.bomb !== 9 && m.state.bomb !== 8 && (m.state.bomb in { 1: 1, 2: 2, 0: 0 }));
    await close(id);
  });

  it("a bomb potted safely pays a bonus", async () => {
    const id = await newMatch();
    await setup(id, b, { bomb: 1, groups: { [b]: "solid", [a]: "stripe" } });
    await shoot(id, b, { 0: [250, 210], 2: [300, 300], 9: [500, 300], 8: [560, 200] }, 1);
    const m = await match(id);
    assert.equal(m.state.held[b].length, 1);
    assert.notEqual(m.state.bomb, 1);
    await close(id);
  });
});
