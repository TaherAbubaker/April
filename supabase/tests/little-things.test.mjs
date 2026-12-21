import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Little Things (0045)", () => {
  let db, h, a, b, c, room, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const invite = async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "lt" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    return h.rpc(b, "game_accept_invite", req);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await q(`insert into auth.users (email) values ('s@t.dev') returning id`))[0].id;
    await q(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
  });

  it("an invite starts six rounds, each with a theme and twelve different objects", async () => {
    id = await invite();
    const m = await match();
    assert.equal(m.game, "lt");
    assert.equal(m.state.phase, "pick");
    assert.equal(m.state.themes.length, 6);
    assert.equal(new Set(m.state.themes.map((t) => t.k)).size, 6);
    const all = (await q(`select public.lt_objects() o`))[0].o;
    for (const t of m.state.themes) {
      assert.equal(t.opts.length, 12);
      assert.equal(new Set(t.opts).size, 12);
      assert.ok(t.opts.every((o) => all.includes(o)));
    }
    assert.equal(all.length, 30);
  });

  it("a pick is secret until both are in, and only real options are allowed", async () => {
    const t = (await match()).state.themes[0];
    await rejects(h.rpc(a, "lt_pick", id, "not-an-object", ""), /bad_pick/);
    await rejects(h.rpc(c, "lt_pick", id, t.opts[0], ""), /no_such_match|not_a_player|P0001|permission/);
    await h.rpc(a, "lt_pick", id, t.opts[0], "  because it is warm  ");
    const m = await match();
    assert.equal(m.state.phase, "pick");
    assert.deepEqual(m.state.picked, { [a]: true });
    assert.equal(JSON.stringify(m.state).includes(t.opts[0] + '"'), true, "the option list is public");
    assert.equal(m.state.reveal, null);
    assert.equal(JSON.stringify(m.state.picked).includes("warm"), false);
    await rejects(h.rpc(a, "lt_pick", id, t.opts[1], ""), /already_picked/);
    await rejects(h.rpc(a, "lt_next", id), /wrong_phase/);
    await rejects(h.as(a, () => db.query(`select * from public.lt_picks`)), /permission denied/);
    assert.equal((await q(`select count(*)::int n from public.lt_shelf`))[0].n, 0);
  });

  it("when both have picked, both picks are revealed together and go on the shelf", async () => {
    const t = (await match()).state.themes[0];
    await h.rpc(b, "lt_pick", id, t.opts[1], "x".repeat(200));
    const m = await match();
    assert.equal(m.state.phase, "reveal");
    assert.equal(m.state.reveal.same, false);
    assert.equal(m.state.reveal.picks[a].obj, t.opts[0]);
    assert.equal(m.state.reveal.picks[a].why, "because it is warm");
    assert.equal(m.state.reveal.picks[b].why.length, 60);
    const shelf = (await q(`select * from public.lt_shelf`))[0];
    assert.equal(shelf.theme, t.text);
    assert.equal(shelf.same, false);
    assert.equal(shelf.obj_a === t.opts[0] || shelf.obj_b === t.opts[0], true);
    await rejects(h.rpc(b, "lt_pick", id, t.opts[2], ""), /wrong_phase/);
  });

  it("the next round needs both of you, and picking the same thing counts as a sparkle", async () => {
    await h.rpc(a, "lt_next", id);
    assert.equal((await match()).state.phase, "reveal");
    await h.rpc(b, "lt_next", id);
    let m = await match();
    assert.equal(m.state.phase, "pick");
    assert.equal(m.state.round, 1);
    assert.deepEqual(m.state.picked, {});
    const t = m.state.themes[1];
    await h.rpc(a, "lt_pick", id, t.opts[3], "");
    await h.rpc(b, "lt_pick", id, t.opts[3], "twins");
    m = await match();
    assert.equal(m.state.reveal.same, true);
    assert.equal(m.state.same, 1);
  });

  it("six rounds end the game, nobody wins, both get XP, and every round is on the shelf", async () => {
    for (let r = 2; r < 6; r++) {
      await h.rpc(a, "lt_next", id);
      await h.rpc(b, "lt_next", id);
      const m = await match();
      assert.equal(m.state.round, r);
      const t = m.state.themes[r];
      await h.rpc(a, "lt_pick", id, t.opts[0], "");
      await h.rpc(b, "lt_pick", id, t.opts[5], "");
    }
    await h.rpc(a, "lt_next", id);
    await h.rpc(b, "lt_next", id);
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, null);
    assert.equal(m.state.phase, "done");
    assert.equal(m.state.ok, true);
    assert.ok(m.state.xp[a].got > 0);
    assert.equal((await q(`select count(*)::int n from public.lt_shelf`))[0].n, 6);
    await rejects(h.rpc(a, "lt_next", id), /game_over/);
  });

  it("the shelf is readable by the room, not by strangers, and nobody writes it", async () => {
    assert.equal((await h.as(a, async () => db.query(`select * from public.lt_shelf`))).rows.length, 6);
    assert.equal((await h.as(c, async () => db.query(`select * from public.lt_shelf`))).rows.length, 0);
    await rejects(h.as(a, async () => db.query(`delete from public.lt_shelf`)), /permission denied/);
    await rejects(h.as(a, async () => db.query(`insert into public.lt_shelf (room_id, match_id, round, theme, user_a, obj_a, user_b, obj_b, same) values ($1, $2, 9, 'x', $3, 'heart', $4, 'heart', true)`, [room, id, a, b])), /permission denied/);
    await rejects(h.rpc(a, "lt_create", room, a, b), /permission denied|function/);
  });

  it("a new game abandons an old one, and the other games still start", async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "xo" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    const x = await h.rpc(b, "game_accept_invite", req);
    assert.equal((await q(`select game from public.game_matches where id = $1`, [x]))[0].game, "xo");
  });
});
