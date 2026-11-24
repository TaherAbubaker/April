import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Lucky and the jukebox (0008)", () => {
  let db, h, owner, guest;
  const cat = async () => (await db.query(`select * from public.room_actors where kind = 'cat'`)).rows[0];
  const room = (uid) => h.as(uid, async () => (await db.query(`select cat_accessory from public.shared_rooms`)).rows[0]);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    guest = await h.signup("g@t.dev", "Dua", await h.rpc(owner, "create_invitation"));
  });

  it("new rooms have a jukebox and a cat bed, both unlocked", async () => {
    const f = (await db.query(`select item_key, x, y, layer from public.room_furniture where item_key in ('jukebox','cat_bed') and area = 'home' order by item_key`)).rows;
    assert.deepEqual(f.map((r) => r.item_key), ["cat_bed", "jukebox"]);
    assert.equal(f.find((r) => r.item_key === "cat_bed").layer, -1);
    const u = (await db.query(`select item_key from public.room_unlocks where item_key in ('jukebox','cat_bed')`)).rows;
    assert.equal(u.length, 2);
  });

  it("the cat can groom, and only the cat", async () => {
    await db.query(`update public.room_actors set activity = 'groom' where kind = 'cat'`);
    await assert.rejects(db.query(`update public.room_actors set activity = 'groom' where kind = 'person'`));
  });

  it("playing with Lucky needs you to be beside her, then both see her play", async () => {
    const c = await cat();
    await db.query(`update public.room_actors set x = 300, y = 140, from_x = 300, from_y = 140, walk_ms = 0 where kind = 'person' and user_id = $1`, [owner]);
    await db.query(`update public.room_actors set x = 20, y = 160, from_x = 20, from_y = 160, walk_ms = 0 where id = $1`, [c.id]);
    await rejects(h.rpc(owner, "world_cat_play"), /too_far/);
    await db.query(`update public.room_actors set x = 290, y = 142, from_x = 290, from_y = 142, walk_ms = 0 where id = $1`, [c.id]);
    await h.rpc(owner, "world_cat_play");
    const after = await cat();
    assert.equal(after.activity, "play");
    assert.ok(after.seq > c.seq);
  });

  it("accessories are validated against the room level", async () => {
    await h.rpc(owner, "room_set_cat_accessory", "collar_red");
    assert.equal((await room(guest)).cat_accessory, "collar_red");
    await rejects(h.rpc(owner, "room_set_cat_accessory", "crown_gold"), /accessory_locked/);
    await rejects(h.rpc(owner, "room_set_cat_accessory", "top_hat_of_doom"), /no_such_accessory/);
    await db.query(`update public.room_progression set xp = 1500`); // level 6
    await h.rpc(guest, "room_set_cat_accessory", "crown_gold");
    assert.equal((await room(owner)).cat_accessory, "crown_gold");
    await h.rpc(owner, "room_set_cat_accessory", "");
    assert.equal((await room(guest)).cat_accessory, null);
  });

  it("clients cannot write accessories or the catalog directly", async () => {
    await rejects(h.as(owner, () => db.query(`update public.shared_rooms set cat_accessory = 'party_hat'`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`insert into public.cat_accessories values ('x','x',1)`)), /permission denied/);
    const list = await h.as(owner, async () => (await db.query(`select key from public.cat_accessories order by min_room_level`)).rows);
    assert.equal(list.length, 9); // 6 from 0008 + 3 from 0009
  });

  it("over many steps Lucky grooms, and naps in her bed", async () => {
    const seen = new Set();
    let bedNaps = 0;
    const bed = (await db.query(`select x, y from public.room_furniture where item_key = 'cat_bed'`)).rows[0];
    for (let i = 0; i < 300; i++) {
      await db.query(`update public.room_actors set activity_until = null, updated_at = now() - interval '10 seconds' where kind = 'cat'`);
      await h.rpc(owner, "world_cat_step");
      const c = await cat();
      seen.add(c.activity);
      if (c.activity === "sleep" && Math.abs(c.x - bed.x) < 1 && Math.abs(c.y - (bed.y - 2)) < 1) bedNaps++;
    }
    for (const a of ["groom", "sleep", "play", "idle", "loaf", "stretch", "sit"]) assert.ok(seen.has(a), `expected to see ${a}`);
    assert.ok(bedNaps > 10, `expected bed naps, saw ${bedNaps}`);
  });
});
