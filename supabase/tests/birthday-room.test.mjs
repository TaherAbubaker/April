import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const TEST_PW = "test-password-123";

describe("Birthday Room world (0060)", () => {
  let db, h, a, b, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const actor = async (u) => (await q(`select area, seat_id from public.room_actors where user_id = $1`, [u]))[0];

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await q(`update public.birthday_secret set hash = extensions.crypt($1, extensions.gen_salt('bf', 4)) where id = 1`, [TEST_PW]);
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0]?.room_id
      ?? (await q(`select id from public.shared_rooms limit 1`))[0].id;
  });

  it("seeds the room from the sketch: door, window, five flags, couch, table, cake, jukebox, beanbag", async () => {
    const items = (await q(`select item_key from public.room_furniture where room_id = $1 and area = 'birthday'`, [room])).map((r) => r.item_key);
    for (const k of ["bd_door", "bd_window", "bd_banner", "bd_flag_h", "bd_flag_a", "bd_flag_p", "bd_flag_p2", "bd_flag_y", "bd_couch", "bd_table", "bd_cake", "bd_jukebox", "bd_beanbag"]) {
      assert.ok(items.includes(k), `missing ${k}`);
    }
    assert.equal(items.filter((k) => k === "bd_flag_h" || k === "bd_flag_a" || k === "bd_flag_p" || k === "bd_flag_p2" || k === "bd_flag_y").length, 5);
    // the couch sits in the middle, the cake table in front of it, the jukebox left, the beanbag right
    const pos = Object.fromEntries((await q(`select item_key, x, y from public.room_furniture where room_id = $1 and area = 'birthday'`, [room])).map((r) => [r.item_key, r]));
    assert.ok(pos.bd_jukebox.x < pos.bd_couch.x && pos.bd_couch.x < pos.bd_beanbag.x);
    assert.ok(pos.bd_door.x < pos.bd_window.x);
    assert.ok(pos.bd_table.y > pos.bd_couch.y);
  });

  it("the generic door refuses the Birthday Room", async () => {
    await rejects(h.rpc(a, "world_enter", "birthday"), /unknown_area/);
    assert.equal((await actor(a)).area, "home");
  });

  it("birthday_enter needs a live pass of your own", async () => {
    await rejects(h.rpc(a, "birthday_enter", "00000000-0000-0000-0000-000000000000"), /birthday_locked/);
    const pa = await h.rpc(a, "birthday_unlock", TEST_PW);
    await rejects(h.rpc(b, "birthday_enter", pa.token), /birthday_locked/); // someone else's pass
    await h.rpc(a, "birthday_enter", pa.token);
    assert.equal((await actor(a)).area, "birthday");
    assert.equal((await actor(b)).area, "home");
    await h.rpc(a, "birthday_lock", pa.token);
  });

  it("you can sit on the couch and the beanbag, and not on anything else in the room", async () => {
    const pa = await h.rpc(a, "birthday_unlock", TEST_PW);
    await h.rpc(a, "birthday_enter", pa.token);
    const [couch] = await q(`select id, x, y from public.room_furniture where room_id = $1 and area = 'birthday' and item_key = 'bd_couch'`, [room]);
    const [bean] = await q(`select id from public.room_furniture where room_id = $1 and area = 'birthday' and item_key = 'bd_beanbag'`, [room]);
    const [table] = await q(`select id from public.room_furniture where room_id = $1 and area = 'birthday' and item_key = 'bd_table'`, [room]);
    await rejects(h.rpc(a, "world_sit", `${table.id}:0`), /no_such_seat/);
    await h.rpc(a, "world_sit", `${couch.id}:1`);
    assert.equal((await actor(a)).seat_id, `${couch.id}:1`);
    await h.rpc(a, "world_stand");
    await h.rpc(a, "world_sit", `${bean.id}:0`);
    assert.equal((await actor(a)).seat_id, `${bean.id}:0`);
    await h.rpc(a, "birthday_lock", pa.token);
  });

  it("a seat in the Birthday Room cannot be used from Home", async () => {
    const [couch] = await q(`select id from public.room_furniture where room_id = $1 and area = 'birthday' and item_key = 'bd_couch'`, [room]);
    assert.equal((await actor(b)).area, "home");
    await rejects(h.rpc(b, "world_sit", `${couch.id}:0`), /./);
  });

  it("locking sends your avatar back Home and clears the seat", async () => {
    const pa = await h.rpc(a, "birthday_unlock", TEST_PW);
    await h.rpc(a, "birthday_enter", pa.token);
    const [couch] = await q(`select id from public.room_furniture where room_id = $1 and area = 'birthday' and item_key = 'bd_couch'`, [room]);
    await h.rpc(a, "world_sit", `${couch.id}:2`);
    await h.rpc(a, "birthday_lock", pa.token);
    const now = await actor(a);
    assert.equal(now.area, "home");
    assert.equal(now.seat_id, null);
    await rejects(h.rpc(a, "birthday_enter", pa.token), /birthday_locked/); // the pass is spent
  });

  it("a new room is seeded with a Birthday Room too", async () => {
    const rooms = await q(`select id from public.shared_rooms`);
    for (const r of rooms) {
      const [n] = await q(`select count(*)::int as n from public.room_furniture where room_id = $1 and area = 'birthday'`, [r.id]);
      assert.equal(n.n, 18);
    }
  });
});
