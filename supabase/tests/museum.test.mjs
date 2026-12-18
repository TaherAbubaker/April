import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("The Museum (0037)", () => {
  let db, h, a, b, c, room, frames, mem;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const ex = (uid) => h.as(uid, async () => (await db.query(`select * from public.exhibits order by slot`)).rows);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
    frames = (await q(`select id from public.room_furniture where room_id = $1 and area = 'museum' and item_key = 'museum_frame' order by x, y`, [room])).map((r) => r.id);
    mem = await h.rpc(a, "memory_note", "The first call", "You laughed", "heart", "2026-01-05");
  });

  it("seeds a museum room with six frames, a cabinet and a door", async () => {
    assert.equal(frames.length, 6);
    const items = (await q(`select item_key from public.room_furniture where room_id = $1 and area = 'museum'`, [room])).map((r) => r.item_key);
    for (const k of ["museum_cabinet", "museum_door", "museum_bench", "museum_cushion"]) assert.ok(items.includes(k), k);
    const unlocked = await q(`select 1 from public.room_unlocks where room_id = $1 and item_key = 'museum_frame'`, [room]);
    assert.equal(unlocked.length, 1);
  });

  it("lets you walk in through world_enter", async () => {
    await h.rpc(a, "world_enter", "museum");
    const [me] = await q(`select area, x from public.room_actors where user_id = $1`, [a]);
    assert.equal(me.area, "museum");
    assert.ok(me.x >= 38 && me.x <= 46);
    await h.rpc(a, "world_enter", "home");
  });

  it("hangs a memory in a frame, moves it, and either person can clear it", async () => {
    await h.rpc(a, "exhibit_set", frames[0], "memory", mem);
    await h.rpc(b, "exhibit_set", frames[1], "memory", mem); // moves, never duplicates
    let rows = await ex(a);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].slot, frames[1]);
    await h.rpc(a, "exhibit_clear", frames[1]);
    assert.equal((await ex(b)).length, 0);
  });

  it("refuses bad slots, other rooms' memories and unearned trophies", async () => {
    await rejects(h.rpc(a, "exhibit_set", "cabinet-1", "memory", mem), /bad_exhibit/);
    await rejects(h.rpc(a, "exhibit_set", frames[0], "trophy", "first-game"), /bad_exhibit/);
    await rejects(h.rpc(a, "exhibit_set", "cabinet-9", "trophy", "first-game"), /no_such_slot/);
    const [rug] = await q(`select id from public.room_furniture where room_id = $1 and item_key = 'museum_rug'`, [room]);
    await rejects(h.rpc(a, "exhibit_set", rug.id, "memory", mem), /no_such_slot/);
    await rejects(h.rpc(a, "exhibit_set", frames[0], "memory", "00000000-0000-0000-0000-000000000000"), /no_such_memory/);
    await rejects(h.rpc(a, "exhibit_set", "cabinet-1", "trophy", "first-game"), /not_earned/);
  });

  it("puts earned trophies in the cabinet", async () => {
    await db.query(`insert into public.room_achievements (room_id, key) values ($1, 'first-game')`, [room]);
    await h.rpc(a, "exhibit_set", "cabinet-1", "trophy", "first-game");
    await h.rpc(b, "exhibit_set", "cabinet-3", "trophy", "first-game"); // moves
    const rows = await ex(b);
    assert.deepEqual(rows.map((r) => r.slot), ["cabinet-3"]);
  });

  it("keeps strangers out and clients from writing directly", async () => {
    assert.equal((await ex(c)).length, 0);
    await rejects(h.rpc(c, "exhibit_set", "cabinet-2", "trophy", "first-game"), /not_a_member|permission|violates/);
    await rejects(h.as(a, () => db.query(`insert into public.exhibits (room_id, slot, kind, trophy_key) values ($1,'cabinet-2','trophy','first-game')`, [room])), /permission/);
  });

  it("takes a deleted memory off the wall", async () => {
    await h.rpc(a, "exhibit_set", frames[2], "memory", mem);
    await h.rpc(a, "memory_delete", mem);
    const rows = (await ex(a)).filter((r) => r.kind === "memory");
    assert.equal(rows.length, 0);
    await h.rpc(a, "memory_restore", mem);
    assert.equal((await ex(a)).filter((r) => r.kind === "memory").length, 0);
  });
});
