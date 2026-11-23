import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { applyMigration, createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("shared world (0003)", () => {
  let db, h, owner, guest, sofaId, cat;
  const person = async (uid) => (await h.actors(uid)).find((a) => a.user_id === uid);
  const theCat = async (uid) => (await h.actors(uid)).find((a) => a.kind === "cat");
  const backdateCat = () => db.exec(`update public.room_actors set updated_at = now() - interval '1 minute', activity_until = null where kind = 'cat'`);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    const code = (await h.rpc(owner, "create_invitation"));
    guest = await h.signup("g@t.dev", "Dua", code);
    sofaId = (await db.query(`select id from public.room_furniture where item_key='sofa'`)).rows[0].id;
  });

  it("seeds one actor per person and one cat", async () => {
    const all = await h.actors(owner);
    assert.equal(all.filter((a) => a.kind === "person").length, 2);
    assert.equal(all.filter((a) => a.kind === "cat").length, 1);
    assert.equal(all.find((a) => a.kind === "cat").name, "Lucky");
  });

  it("clients cannot write actors directly", async () => {
    await rejects(h.as(owner, () => db.query(`update public.room_actors set x = 5`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`delete from public.room_actors`)), /permission denied/);
    await rejects(h.anon(() => db.query(`select * from public.room_actors`)), /permission denied/);
  });

  it("a stranger sees no actors and cannot act", async () => {
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    const stranger = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'S')`, [stranger]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    assert.equal((await h.actors(stranger)).length, 0);
    await rejects(h.rpc(stranger, "world_move", 100, 150), /no_actor/);
    await rejects(h.rpc(stranger, "world_cat_step"), /not_a_member/);
  });

  describe("moving", () => {
    it("starts a walk from the current position and records duration", async () => {
      const before = await person(owner);
      await h.rpc(owner, "world_move", 60, 140);
      const a = await person(owner);
      assert.equal(a.x, 60); assert.equal(a.y, 140);
      assert.equal(a.from_x, before.x); assert.equal(a.from_y, before.y);
      assert.ok(a.walk_ms > 1000, `walk_ms ${a.walk_ms}`);
      assert.equal(a.face_left, true);
      assert.equal(a.activity, "idle");
    });
    it("clamps targets to the walkable floor", async () => {
      await h.rpc(owner, "world_move", -500, 9999);
      const a = await person(owner);
      assert.equal(a.x, 12); assert.equal(a.y, 172);
    });
    it("rejects NaN and absurd coordinates", async () => {
      await rejects(h.as(owner, () => db.query(`select public.world_move('NaN'::real, 100)`)), /bad_coordinates/);
      await rejects(h.rpc(owner, "world_move", 1e9, 100), /bad_coordinates/);
    });
    it("each person only ever moves their own actor", async () => {
      const g = await person(guest);
      await h.rpc(owner, "world_move", 200, 140);
      assert.equal((await person(guest)).x, g.x);
    });
  });

  describe("sitting", () => {
    it("sits, and records the seat", async () => {
      await h.rpc(owner, "world_sit", `${sofaId}:0`);
      const a = await person(owner);
      assert.equal(a.activity, "sit");
      assert.equal(a.seat_id, `${sofaId}:0`);
      assert.equal(a.face_left, false);
    });
    it("refuses an occupied seat, accepts the free one", async () => {
      await rejects(h.rpc(guest, "world_sit", `${sofaId}:0`), /seat_taken/);
      await h.rpc(guest, "world_sit", `${sofaId}:1`);
      const g = await person(guest);
      assert.equal(g.seat_id, `${sofaId}:1`);
      assert.equal(g.face_left, true);
    });
    it("rejects malformed, unknown and out-of-range seats", async () => {
      for (const bad of ["x", `${sofaId}:9`, `${sofaId}`, "00000000-0000-0000-0000-000000000000:0", `${sofaId}:0;drop`]) {
        await rejects(h.rpc(guest, "world_sit", bad), /no_such_seat/);
      }
    });
    it("standing releases the seat for someone else", async () => {
      await h.rpc(owner, "world_stand");
      const a = await person(owner);
      assert.equal(a.seat_id, null); assert.equal(a.activity, "idle");
      await h.rpc(guest, "world_stand");
      await h.rpc(guest, "world_sit", `${sofaId}:0`);
      assert.equal((await person(guest)).seat_id, `${sofaId}:0`);
      await h.rpc(guest, "world_stand");
    });
    it("walking away from a seat releases it", async () => {
      await h.rpc(owner, "world_sit", `${sofaId}:0`);
      await h.rpc(owner, "world_move", 40, 150);
      assert.equal((await person(owner)).seat_id, null);
    });
  });

  describe("emotes", () => {
    it("wave and dance set a future end time", async () => {
      await h.rpc(owner, "world_emote", "wave");
      const a = await person(owner);
      assert.equal(a.activity, "wave");
      assert.ok(new Date(a.activity_until) > new Date(), "wave has not already expired");
      await h.rpc(owner, "world_emote", "dance");
      assert.equal((await person(owner)).activity, "dance");
    });
    it("an emote after a long-finished walk is still in the future", async () => {
      await db.exec(`update public.room_actors set walk_started_at = now() - interval '1 hour' where kind='person'`);
      await h.rpc(owner, "world_emote", "wave");
      assert.ok(new Date((await person(owner)).activity_until) > new Date());
    });
    it("rejects unknown emotes and emoting while seated", async () => {
      await rejects(h.rpc(owner, "world_emote", "explode"), /unknown_emote/);
      await h.rpc(owner, "world_sit", `${sofaId}:0`);
      await rejects(h.rpc(owner, "world_emote", "wave"), /stand_first/);
      await h.rpc(owner, "world_stand");
    });
  });

  describe("the cat", () => {
    it("is not due immediately after changing, so two phones asking is harmless", async () => {
      await backdateCat();
      assert.equal(await h.rpc(owner, "world_cat_step"), true);
      assert.equal(await h.rpc(guest, "world_cat_step"), false);
    });
    it("only ever does valid, in-bounds things over many steps (and never perches on an occupied sofa)", async () => {
      await h.rpc(owner, "world_sit", `${sofaId}:0`);
      const seen = new Set();
      for (let i = 0; i < 300; i++) {
        await backdateCat();
        await h.rpc(i % 2 ? owner : guest, "world_cat_step");
        const c = await theCat(owner);
        seen.add(c.activity);
        assert.ok(c.x >= 0 && c.x <= 320 && c.y >= 0 && c.y <= 180, `bounds ${c.x},${c.y}`);
        assert.ok(["idle", "sit", "sleep", "loaf", "stretch", "play", "purr", "groom"].includes(c.activity));
        assert.ok(new Date(c.activity_until) > new Date(), "behaviour has a future end");
        assert.equal(c.seat_id, null, "cat never lounges on a sofa someone is sitting on");
      }
      for (const a of ["sleep", "sit", "play", "idle", "stretch", "loaf"]) assert.ok(seen.has(a), `cat did '${a}' at least once`);
      await h.rpc(owner, "world_stand");
    });
    it("uses the sofa when it is free", async () => {
      let perched = false;
      for (let i = 0; i < 400 && !perched; i++) {
        await backdateCat();
        await h.rpc(owner, "world_cat_step");
        perched = (await theCat(owner)).seat_id === `${sofaId}:cat`;
      }
      assert.ok(perched, "cat eventually curls up on the empty sofa");
    });
    it("hops off the sofa when a person sits down", async () => {
      await db.exec(`update public.room_actors set seat_id = '${sofaId}:cat' where kind='cat'`);
      await h.rpc(guest, "world_sit", `${sofaId}:1`);
      assert.equal((await theCat(owner)).seat_id, null);
      await h.rpc(guest, "world_stand");
    });
    it("can only be petted when you are next to it", async () => {
      await db.exec(`update public.room_actors set x=250, y=140, from_x=250, from_y=140, walk_ms=0, seat_id=null where kind='cat'`);
      await db.exec(`update public.room_actors set x=40, y=160, from_x=40, from_y=160, walk_ms=0, seat_id=null where user_id='${owner}'`);
      await rejects(h.rpc(owner, "world_pet_cat"), /too_far/);
      await db.exec(`update public.room_actors set x=232, y=142, from_x=232, from_y=142, walk_ms=0 where user_id='${owner}'`);
      await h.rpc(owner, "world_pet_cat");
      const c = await theCat(owner);
      assert.equal(c.activity, "purr");
      assert.equal(c.face_left, true);
      assert.ok(new Date(c.activity_until) > new Date());
    });
  });

  describe("upgrading an existing database (what a real project does)", () => {
    it("backfills actors for a room created before 0003", async () => {
      const old = await createDb({ upTo: "0002_explicit_grants.sql" });
      const oh = helpers(old);
      const o = await oh.signup("o@t.dev", "Taher");
      const code = await oh.rpc(o, "create_invitation");
      const g = await oh.signup("g@t.dev", "Dua", code);
      await applyMigration(old, "0003_shared_world.sql");
      const rows = await oh.actors(o);
      assert.equal(rows.filter((a) => a.kind === "person").length, 2);
      assert.equal(rows.filter((a) => a.kind === "cat").length, 1);
      assert.ok(g);
      const sofa = (await old.query(`select seats from public.furniture_catalog where key='sofa'`)).rows[0].seats;
      assert.equal(sofa.length, 2);
    });
  });
});
