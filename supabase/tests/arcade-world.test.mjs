import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Arcade room (0011)", () => {
  let db, h, a, b, room;
  const actor = async (uid) => (await db.query(`select * from public.room_actors where user_id = $1`, [uid])).rows[0];
  const seatId = async (area, key, idx) => {
    const f = (await db.query(`select id from public.room_furniture where room_id = $1 and area = $2 and item_key = $3`, [room, area, key])).rows[0];
    return `${f.id}:${idx}`;
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await db.query(`select id from public.shared_rooms`)).rows[0].id;
  });

  it("every room has an arcade with a door, a card table and the UNO cabinet", async () => {
    const keys = (await db.query(`select item_key from public.room_furniture where room_id = $1 and area = 'arcade'`, [room])).rows.map((r) => r.item_key);
    for (const k of ["arc_door", "arc_table", "arc_cabinet", "arc_board", "jukebox", "window_day"]) assert.ok(keys.includes(k), k);
    const home = (await db.query(`select count(*)::int n from public.room_furniture where room_id = $1 and area = 'home'`, [room])).rows[0].n;
    assert.equal(home, 13);
  });

  it("walking through the door moves you to the other room and keeps you there on reload", async () => {
    assert.equal((await actor(a)).area, "home");
    await h.rpc(a, "world_enter", "arcade");
    const first = await actor(a);
    assert.equal(first.area, "arcade");
    await h.rpc(a, "world_enter", "arcade"); // a reload does not teleport you again
    const again = await actor(a);
    assert.equal(again.x, first.x);
    assert.equal(again.seq, first.seq);
    await rejects(h.rpc(a, "world_enter", "attic"), /unknown_area/);
  });

  it("you can sit at the arcade table, but not on Home furniture from the arcade", async () => {
    await h.rpc(a, "world_sit", await seatId("arcade", "arc_table", 0));
    assert.equal((await actor(a)).activity, "sit");
    await h.rpc(a, "world_stand");
    const sofa = await seatId("home", "sofa", 0);
    await rejects(h.rpc(a, "world_sit", sofa), /no_such_seat/);
  });

  it("two people can share the table, and a taken seat is refused", async () => {
    await h.rpc(b, "world_enter", "arcade");
    await h.rpc(a, "world_sit", await seatId("arcade", "arc_table", 0));
    await rejects(h.rpc(b, "world_sit", await seatId("arcade", "arc_table", 0)), /seat_taken/);
    await h.rpc(b, "world_sit", await seatId("arcade", "arc_table", 1));
    assert.equal((await actor(b)).seat_id.endsWith(":1"), true);
  });

  it("Lucky never perches on arcade furniture", async () => {
    await h.rpc(a, "world_stand");
    await h.rpc(b, "world_stand");
    for (let i = 0; i < 25; i++) {
      await db.query(`update public.room_actors set updated_at = now() - interval '1 minute', activity_until = null where kind = 'cat'`);
      await h.rpc(a, "world_cat_step").catch(() => {});
    }
    const cat = (await db.query(`select seat_id from public.room_actors where kind = 'cat'`)).rows[0];
    if (cat.seat_id) {
      const f = (await db.query(`select area from public.room_furniture where id = $1`, [cat.seat_id.split(":")[0]])).rows[0];
      assert.equal(f.area, "home");
    }
  });

  it("going home puts you back at Home, standing", async () => {
    await h.rpc(a, "world_enter", "home");
    const x = await actor(a);
    assert.equal(x.area, "home");
    assert.equal(x.seat_id, null);
  });
});
