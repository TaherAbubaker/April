import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

describe("More trophies (0044)", () => {
  let db, h, a, b, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const have = async (key) => (await q(`select 1 from public.room_achievements where room_id = $1 and key = $2`, [room, key])).length === 1;
  const play = async (game, winner, state = "{}") => {
    const [m] = await q(`insert into public.game_matches (room_id, game, player_a, player_b) values ($1,$2,$3,$4) returning id`, [room, game, a, b]);
    await db.query(`update public.game_matches set status = 'finished', winner = $2, state = $3::jsonb, finished_at = now() where id = $1`, [m.id, winner, state]);
    return m.id;
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
  });

  it("co-op wins, per-game counts and wins come from the finished games", async () => {
    await play("lm", null, '{"ok": true}');
    assert.ok(await have("coop-1"));
    assert.equal(await have("coop-10"), false);
    for (let i = 0; i < 4; i++) await play("uno", a);
    assert.equal(await have("uno-10"), false);
    for (let i = 0; i < 6; i++) await play("uno", a);
    assert.ok(await have("uno-10"));
    assert.ok(await have("wins-10"));
    assert.equal(await have("wins-25"), false);
  });

  it("a failed co-op game does not count as a co-op win", async () => {
    const before = (await q(`select count(*)::int n from public.game_matches where state @> '{"ok": true}'`))[0].n;
    await play("lm", null, '{"ok": false}');
    assert.equal((await q(`select count(*)::int n from public.game_matches where state @> '{"ok": true}'`))[0].n, before);
    assert.equal(await have("coop-10"), false);
  });

  it("keeping a memory, a note, a capsule and a drawing each earn their trophy at once", async () => {
    const m = await play("xo", a);
    await h.rpc(a, "memory_keep", m);
    assert.ok(await have("keep-1"));
    await h.rpc(a, "memory_note", "Our first night", "hello", null, null);
    assert.ok(await have("note-1"));
    await h.rpc(a, "capsule_create", "For later", new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10));
    assert.ok(await have("capsule-1"));
    assert.equal(await have("capsule-open"), false);
    await q(`insert into public.creations (room_id, kind, title, created_by, data, status, finished_at) values ($1,'pixel','Fern',$2,'{}'::jsonb,'finished',now())`, [room, a]);
    assert.ok(await have("studio-1"));
  });

  it("Harbor Lights nights and the keepsake trophy come when the Logbook page is written", async () => {
    const m = await play("hl", null, '{"ok": true}');
    await q(`insert into public.hl_nights (match_id, room_id, night, ok, correct) values ($1,$2,1,true,8)`, [m, room]);
    assert.ok(await have("harbor-1"));
    assert.equal(await have("harbor-gift"), false);
    const m2 = await play("hl", null, '{"ok": true}');
    await q(`insert into public.memories (room_id, kind, source_id, title, snapshot, stamp) values ($1,'game',$2,'A rope','{"game":"hl","keepsake":{"name":"X","gift":"A rope"}}','teamwork')`, [room, m2]);
    assert.ok(await have("harbor-gift"));
  });

  it("chat trophies fire at 100 messages and the chat card is posted", async () => {
    for (let i = 0; i < 100; i++) await q(`insert into public.messages (room_id, sender_id, body, client_id) values ($1,$2,'hi',gen_random_uuid())`, [room, a]);
    assert.ok(await have("chat-100"));
    assert.equal(await have("chat-1000"), false);
    assert.equal((await q(`select count(*)::int n from public.messages where kind = 'achievement' and meta ->> 'key' = 'chat-100'`))[0].n, 1);
  });
});
