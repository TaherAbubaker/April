import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

describe("Trophies with stories (0036)", () => {
  let db, h, a, b, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const play = async (game, winner) => {
    const [m] = await q(`insert into public.game_matches (room_id, game, player_a, player_b) values ($1,$2,$3,$4) returning id`, [room, game, a, b]);
    await db.query(`update public.game_matches set status = 'finished', winner = $2, finished_at = now() where id = $1`, [m.id, winner]);
    return m.id;
  };
  const trophy = async (key) => (await q(`select * from public.room_achievements where room_id = $1 and key = $2`, [room, key]))[0];

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
  });

  it("has a catalog entry for every trophy, readable by signed-in people and writable by nobody", async () => {
    const rows = await h.as(a, async () => (await db.query(`select * from public.trophy_catalog order by sort`)).rows);
    assert.equal(rows.length, 14);
    assert.ok(rows.every((r) => ["common", "uncommon", "rare", "legendary"].includes(r.rarity)));
    assert.equal(rows.find((r) => r.key === "variety-all").rarity, "legendary");
    assert.equal(rows.find((r) => r.key === "draw").hidden, true);
    await assert.rejects(h.as(a, () => db.query(`update public.trophy_catalog set rarity = 'common'`)), /permission denied/);
    await h.anon(() => assert.rejects(db.query(`select * from public.trophy_catalog`), /permission denied/));
  });

  it("remembers which game and match earned a trophy, and who earned a personal one", async () => {
    const m1 = await play("xo", a);
    const first = await trophy("first-game");
    assert.equal(first.match_id, m1);
    assert.equal(first.context.game, "xo");
    assert.equal(first.earned_by, null, "together trophies belong to both");
    const win = await trophy("first-win");
    assert.equal(win.earned_by, a);
    assert.equal(win.match_id, m1);
  });

  it("a trophy keeps the story of its first earning", async () => {
    await play("c4", b);
    assert.equal((await trophy("first-game")).context.game, "xo");
    assert.equal((await trophy("first-win")).earned_by, a);
  });

  it("a draw earns the hidden trophy and the chat card uses the catalog name", async () => {
    await play("rps", null);
    const t = await trophy("draw");
    assert.equal(t.context.game, "rps");
    const msg = (await q(`select body, meta from public.messages where kind = 'achievement' and meta ->> 'key' = 'draw'`))[0];
    assert.equal(msg.body, "Achievement unlocked: Great minds");
    assert.equal(msg.meta.title, "Great minds");
  });

  it("the full arcade needs every game, and the count matches the games the database accepts", async () => {
    const def = (await q(`select pg_get_constraintdef(oid) d from pg_constraint where conname = 'game_matches_game_check'`))[0].d;
    const games = def.match(/'[a-z0-9]+'/g).map((s) => s.slice(1, -1));
    assert.equal((await q(`select public.arcade_game_count() n`))[0].n, games.length, "bump arcade_game_count() when a game is added");
    for (const g of games.slice(0, games.length - 1)) await play(g, a);
    assert.equal(await trophy("variety-all"), undefined, "one game short");
    const last = await play(games.at(-1), b);
    const all = await trophy("variety-all");
    assert.ok(all);
    assert.equal(all.match_id, last);
  });
});
