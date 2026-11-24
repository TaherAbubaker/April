import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("identity, invitations and RLS (0001 + 0002)", () => {
  let db, h, owner, guest, stranger, roomId;
  const rows = (uid, q, params = []) => h.as(uid, async () => (await db.query(q, params)).rows);

  before(async () => {
    db = await createDb();
    h = helpers(db);
  });

  it("first signup becomes owner with a seeded starter room", async () => {
    assert.equal((await h.anon(() => db.query(`select public.needs_owner_setup() v`))).rows[0].v, true);
    owner = await h.signup("o@t.dev", "Taher");
    assert.equal((await db.query(`select is_owner from public.profiles where id=$1`, [owner])).rows[0].is_owner, true);
    assert.equal((await db.query(`select count(*)::int c from public.room_furniture where area = 'home'`)).rows[0].c, 13);
    assert.equal((await db.query(`select count(*)::int c from public.room_furniture where area = 'arcade'`)).rows[0].c, 10);
    assert.equal((await db.query(`select level from public.room_progression`)).rows[0].level, 1);
    roomId = (await db.query(`select id from public.shared_rooms`)).rows[0].id;
  });

  it("signed-in users can actually read their data (regression: missing table grants)", async () => {
    for (const t of ["profiles", "user_settings", "shared_rooms", "room_members", "room_progression", "room_unlocks", "room_furniture", "furniture_catalog"]) {
      const r = await rows(owner, `select * from public.${t}`);
      assert.ok(r.length >= 1, `${t} readable`);
    }
  });

  it("signup without a valid invitation is rejected and rolled back", async () => {
    await rejects(h.signup("x@t.dev", "X", ""), /invalid_invitation/);
    await rejects(h.signup("x@t.dev", "X", "AAAAA-BBBBB"), /invalid_invitation/);
    assert.equal((await db.query(`select count(*)::int c from auth.users`)).rows[0].c, 1);
  });

  it("invitations: hashed, single-use, normalised, newest wins, room-full guard", async () => {
    await rejects(h.anon(() => db.query(`select public.create_invitation()`)), /permission denied/);
    const old = await h.rpc(owner, "create_invitation");
    const code = await h.rpc(owner, "create_invitation");
    assert.match(code, /^[0-9A-F]{5}-[0-9A-F]{5}$/);
    assert.equal((await h.anon(() => db.query(`select public.check_invitation($1) v`, [old]))).rows[0].v, false);
    assert.ok(!JSON.stringify((await db.query(`select code_hash from public.invitations`)).rows).includes(code.replace("-", "")));
    guest = await h.signup("g@t.dev", "Dua", code.toLowerCase().replace("-", " "));
    await rejects(h.signup("t@t.dev", "T", code), /invalid_invitation/);
    await rejects(h.rpc(owner, "create_invitation"), /room_full/);
    assert.equal((await db.query(`select count(*)::int c from public.room_members`)).rows[0].c, 2);
  });

  it("RLS isolates an outsider completely", async () => {
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    stranger = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'S')`, [stranger]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    for (const t of ["shared_rooms", "room_furniture", "room_members", "room_progression", "room_unlocks"]) {
      assert.equal((await rows(stranger, `select * from public.${t}`)).length, 0, t);
    }
    assert.equal((await rows(stranger, `select id from public.profiles`)).length, 1);
    assert.equal((await rows(owner, `select id from public.profiles`)).length, 2);
    assert.equal((await rows(guest, `select * from public.user_settings`)).length, 1);
  });

  it("users cannot escalate or tamper", async () => {
    await rejects(h.as(guest, () => db.query(`update public.profiles set is_owner = true where id = $1`, [guest])), /permission denied/);
    await rejects(h.as(owner, () => db.query(`select code_hash from public.invitations`)), /permission denied/);
    await rejects(h.as(guest, () => db.query(`update public.room_progression set xp = 99999`)), /permission denied/);
    assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, 0, "no XP writes");
    await rejects(h.as(guest, () => db.query(`update public.furniture_catalog set name='x'`)), /permission denied/);
  });

  it("furniture: only unlocked items, only in your room, only as yourself", async () => {
    const ins = (uid, key, x, placedBy) => h.as(uid, () => db.query(`insert into public.room_furniture (room_id, item_key, x, y, placed_by) values ($1,$2,$3,150,$4)`, [roomId, key, x, placedBy]));
    await ins(guest, "plant_fern", 50, guest);
    await rejects(ins(stranger, "plant_fern", 50, stranger), /row-level security/);
    await rejects(ins(guest, "plant_fern", 50, owner), /row-level security/);
    await rejects(ins(guest, "plant_fern", 999, guest), /check constraint/);
    await db.exec(`insert into public.furniture_catalog (key,name,category,placement,width,height,min_room_level) values ('throne','T','furniture','floor',20,30,50)`);
    await rejects(ins(owner, "throne", 50, owner), /row-level security/);
  });
});
