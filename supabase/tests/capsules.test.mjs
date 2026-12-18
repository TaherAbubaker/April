import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Time capsules (0038)", () => {
  let db, h, a, b, c, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const day = async (offset) => (await q(`select ((now() at time zone 'utc')::date + $1::int)::text d`, [offset]))[0].d;
  const list = (uid) => h.rpc(uid, "capsule_list");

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
  });

  it("has no client access to the tables, and a shelf on the museum wall", async () => {
    await rejects(h.as(a, () => db.query(`select * from public.capsule_items`)), /permission/);
    await rejects(h.as(a, () => db.query(`select * from public.capsules`)), /permission/);
    const shelf = await q(`select 1 from public.room_furniture where room_id = $1 and area = 'museum' and item_key = 'museum_shelf'`, [room]);
    assert.equal(shelf.length, 1);
  });

  it("creates a capsule only for a future date, within five years", async () => {
    await rejects(h.rpc(a, "capsule_create", "Too soon", await day(0)), /date_must_be_later/);
    await rejects(h.rpc(a, "capsule_create", "Far away", await day(2000)), /date_too_far/);
    await rejects(h.rpc(a, "capsule_create", "   ", await day(5)), /bad_title/);
    const id = await h.rpc(a, "capsule_create", "Letters for our anniversary", await day(30));
    const [cap] = await list(b);
    assert.equal(cap.id, id);
    assert.equal(cap.state, "sealed");
    assert.equal(cap.days_left, 30);
  });

  it("keeps what is inside unreadable by both of you while it is sealed", async () => {
    const [cap] = await list(a);
    await h.rpc(a, "capsule_add", cap.id, "Dear Dua, by now we have…");
    await h.rpc(b, "capsule_add", cap.id, "Dear Taher, I hope you still…");
    for (const uid of [a, b]) {
      const [x] = await list(uid);
      assert.equal(x.notes, 2);
      assert.deepEqual(x.items, []);
      assert.ok(!JSON.stringify(x).includes("Dear"));
    }
    const [mine] = await list(a);
    assert.equal(mine.mine, 1);
  });

  it("refuses strangers, bad notes and opening early", async () => {
    const [cap] = await list(a);
    await rejects(h.rpc(c, "capsule_list"), /not_a_member/);
    await rejects(h.rpc(c, "capsule_add", cap.id, "hello"), /not_a_member/);
    await rejects(h.rpc(a, "capsule_add", cap.id, "  "), /bad_body/);
    await rejects(h.rpc(a, "capsule_add", "00000000-0000-0000-0000-000000000000", "hi"), /no_such_capsule/);
    await rejects(h.rpc(b, "capsule_open", cap.id), /not_yet/);
  });

  it("opens on the day, shows both voices, and leaves a memory behind", async () => {
    const [cap] = await list(a);
    await db.query(`update public.capsules set unlock_on = public.capsule_today() where id = $1`, [cap.id]);
    assert.equal((await list(a))[0].state, "ready");
    await rejects(h.rpc(a, "capsule_add", cap.id, "one more"), /already_sealed_shut/); // the day has come
    await h.rpc(b, "capsule_open", cap.id);
    await h.rpc(a, "capsule_open", cap.id); // already open: harmless
    const [opened] = await list(a);
    assert.equal(opened.state, "opened");
    assert.equal(opened.items.length, 2);
    assert.deepEqual(opened.items.map((i) => i.author).sort(), [a, b].sort());
    const mems = await h.as(a, async () => (await db.query(`select kind, title, snapshot from public.memories where id = $1`, [opened.memory_id])).rows);
    assert.equal(mems.length, 1);
    assert.equal(mems[0].kind, "note");
    assert.equal(mems[0].title, "Letters for our anniversary");
    assert.equal(mems[0].snapshot.capsule, opened.id);
    assert.equal(mems[0].snapshot.notes, 2);
  });

  it("limits notes per capsule and sealed capsules per room", async () => {
    const id = await h.rpc(a, "capsule_create", "Full one", await day(10));
    for (let i = 0; i < 30; i++) await h.rpc(a, "capsule_add", id, `note ${i}`);
    await rejects(h.rpc(a, "capsule_add", id, "one too many"), /capsule_full/);
    for (let i = 0; i < 11; i++) await h.rpc(a, "capsule_create", `c${i}`, await day(20 + i));
    await rejects(h.rpc(a, "capsule_create", "thirteenth", await day(50)), /too_many_sealed/);
  });
});
