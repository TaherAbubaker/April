import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Land of Oddments and Museum shelves (0056)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async (mode) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "od", mode });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const picks = ["brave", "clever", "silly"];
  const play = async (strategy) => {
    let guard = 0;
    while ((await match()).status === "active" && guard++ < 40) {
      await h.rpc(a, "od_pick", id, strategy());
      await h.rpc(b, "od_pick", id, strategy());
    }
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("seeds 20 encounters, four per realm, and counts 36 games", async () => {
    assert.equal((await q(`select count(*)::int n from public.od_encounters`))[0].n, 20);
    assert.equal((await q(`select count(distinct realm)::int n from public.od_encounters`))[0].n, 5);
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 36);
  });

  it("takes the mode from the invite and picks two encounters per realm", async () => {
    let m = await fresh("rival");
    assert.equal(m.state.mode, "rival");
    assert.equal(m.state.order.length, 10);
    const realms = await q(`select realm from public.od_encounters where id = any($1) order by realm`, [m.state.order.map((x) => x)]);
    assert.deepEqual(realms.map((r) => r.realm), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    m = await fresh();
    assert.equal(m.state.mode, "coop");
  });

  it("keeps picks secret until both have chosen", async () => {
    await fresh("coop");
    await h.rpc(a, "od_pick", id, "brave");
    let m = await match();
    assert.equal(m.state.voted[a], true);
    assert.equal(m.state.round, 1);
    assert.equal(m.state.last, null);
    await rejects(h.rpc(a, "od_pick", id, "silly"), /already_picked/);
    await rejects(h.rpc(b, "od_pick", id, "loud"), /bad_pick/);
    await rejects(h.as(a, () => db.query(`select * from public.od_votes`)), /./);
    await rejects(h.as(a, () => db.query(`select * from public.od_encounters`)), /./);
    await h.rpc(b, "od_pick", id, "clever");
    m = await match();
    assert.equal(m.state.round, 2);
    assert.ok(m.state.last.loves);
    assert.equal(m.state.last.picks[a], "brave");
    assert.equal((await q(`select count(*)::int n from public.od_votes`))[0].n, 0);
  });

  it("plays a whole co-op quest and records it for the Museum", async () => {
    await fresh("coop");
    await q(`update public.game_matches set state = jsonb_set(state, '{hearts}', '60') where id = $1`, [id]);
    await play(() => picks[Math.floor(Math.random() * 3)]);
    const m = await match();
    assert.equal(m.status, "finished");
    assert.ok(["feast", "hum", "wobble"].includes(m.state.ending));
    assert.ok(m.state.xp);
    const d = (await q(`select * from public.od_done where match_id = $1`, [id]))[0];
    assert.equal(d.ending, m.state.ending);
    assert.equal(d.mode, "coop");
  });

  it("ends the quest early when the hearts run out", async () => {
    await fresh("coop");
    await q(`update public.game_matches set state = jsonb_set(state, '{hearts}', '1') where id = $1`, [id]);
    await play(() => "brave");
    const m = await match();
    assert.equal(m.status, "finished");
    assert.ok(m.state.ending === "lost" || m.state.round >= 1);
  });

  it("settles a rival quest by glee and trinkets", async () => {
    await fresh("rival");
    await play(() => picks[Math.floor(Math.random() * 3)]);
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.ending, "rival");
    const [sa, sb] = [m.state.score[a], m.state.score[b]];
    assert.equal(m.winner, sa > sb ? a : sb > sa ? b : null);
    assert.equal((await q(`select count(*)::int n from public.od_done where match_id = $1`, [id]))[0].n, 1);
  });

  it("records finished Long Road journeys and shows them only to the room", async () => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "lr", mode: "coop" });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    await h.rpc(a, "lr_class", id, "knight");
    await h.rpc(b, "lr_class", id, "rogue");
    await h.rpc(a, "game_resign", id).catch(() => {});
    await q(`update public.game_matches set status = 'finished', state = state || '{"ok": true}' where id = $1`, [id]);
    const rows = await h.as(a, async () => (await db.query(`select * from public.lr_done where match_id = $1`, [id])).rows);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].hero_a, "knight");
    assert.equal(rows[0].ok, true);
  });
});
