import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("room life (0007)", () => {
  let db, h, owner, guest, stranger;
  const room = (uid) => h.as(uid, async () => (await db.query(`select lamp_on, fern_watered_at, fern_waterings from public.shared_rooms`)).rows[0]);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    guest = await h.signup("g@t.dev", "Dua", await h.rpc(owner, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    stranger = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'S')`, [stranger]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
  });

  it("starts lit, with an unwatered fern", async () => {
    const r = await room(owner);
    assert.equal(r.lamp_on, true); assert.equal(r.fern_waterings, 0); assert.equal(r.fern_watered_at, null);
  });

  it("either person can switch the lamp and both see it", async () => {
    await h.rpc(owner, "room_set_lamp", false);
    assert.equal((await room(guest)).lamp_on, false);
    await h.rpc(guest, "room_set_lamp", true);
    assert.equal((await room(owner)).lamp_on, true);
  });

  it("watering counts, then asks for patience", async () => {
    await h.rpc(guest, "room_water_fern");
    assert.equal((await room(owner)).fern_waterings, 1);
    await rejects(h.rpc(owner, "room_water_fern"), /already_watered/);
    await db.query(`update public.shared_rooms set fern_watered_at = now() - interval '21 minutes'`);
    await h.rpc(owner, "room_water_fern");
    assert.equal((await room(guest)).fern_waterings, 2);
  });

  it("the lamp and fern are catalog interactions", async () => {
    const rows = (await db.query(`select key, interaction from public.furniture_catalog where key in ('floor_lamp','plant_fern') order by key`)).rows;
    assert.deepEqual(rows.map((r) => r.interaction), ["lamp", "plant"]);
  });

  it("outsiders and direct writes are rejected", async () => {
    await rejects(h.rpc(stranger, "room_set_lamp", false), /not_in_room/);
    await rejects(h.rpc(stranger, "room_water_fern"), /not_in_room/);
    await rejects(h.rpc(owner, "room_set_lamp", null), /bad_value/);
    await rejects(h.as(owner, () => db.query(`update public.shared_rooms set lamp_on = false`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`update public.shared_rooms set fern_waterings = 999`)), /permission denied/);
  });
});
