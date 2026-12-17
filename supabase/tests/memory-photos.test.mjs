import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Memory photos (0034)", () => {
  let db, h, a, b, c, room, mem, other;
  const as = (uid, sql, args = []) => h.as(uid, async () => (await db.query(sql, args)).rows);
  const upload = (uid, name) => as(uid, `insert into storage.objects (bucket_id, name) values ('memory-photos', $1)`, [name]);
  const file = (n, m = mem, r = room) => `${r}/${m}/${n}`;
  const photo = async (uid, n) => {
    await upload(uid, file(`${n}.jpg`));
    await upload(uid, file(`${n}_t.jpg`));
    return h.rpc(uid, "memory_add_photo", mem, file(`${n}.jpg`), file(`${n}_t.jpg`), 1600, 1200);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    room = (await db.query(`select room_id from public.room_members where user_id = $1`, [a])).rows[0].room_id;
    mem = await h.rpc(a, "memory_note", "Photo day");
    other = await h.rpc(b, "memory_note", "Second");
  });

  it("the bucket exists and is private", async () => {
    const [bk] = (await db.query(`select public, file_size_limit from storage.buckets where id = 'memory-photos'`)).rows;
    assert.equal(bk.public, false);
    assert.equal(Number(bk.file_size_limit), 8 * 1024 * 1024);
  });

  it("either of you can upload into the memory's folder, and both can see the files", async () => {
    await upload(a, file("x.jpg"));
    await upload(b, file("y.jpg"));
    const seen = await as(b, `select name from storage.objects where bucket_id = 'memory-photos' order by name`);
    assert.deepEqual(seen.map((r) => r.name), [file("x.jpg"), file("y.jpg")]);
  });

  it("strangers cannot read or upload, and nobody uploads outside a real memory folder", async () => {
    assert.equal((await as(c, `select * from storage.objects`)).length, 0);
    await rejects(upload(c, file("evil.jpg")), /row-level security/);
    await rejects(upload(a, `${room}/${"00000000-0000-0000-0000-000000000000"}/x.jpg`), /row-level security/);
    await rejects(upload(a, `${"00000000-0000-0000-0000-000000000000"}/${mem}/x.jpg`), /row-level security/);
    await rejects(upload(a, `${room}/${mem}/../x.jpg`), /row-level security/);
    await rejects(upload(a, `${room}/${mem}/sub/x.jpg`), /row-level security/);
    await rejects(upload(a, "loose.jpg"), /row-level security/);
  });

  it("adds a photo only when both files exist, and numbers them", async () => {
    await rejects(h.rpc(a, "memory_add_photo", mem, file("nope.jpg"), file("nope_t.jpg"), 10, 10), /file_missing/);
    const id1 = await photo(a, "p1");
    const id2 = await photo(b, "p2");
    const rows = await as(b, `select id, position, added_by from public.memory_photos where memory_id = $1 order by position`, [mem]);
    assert.deepEqual(rows.map((r) => r.id), [id1, id2]);
    assert.deepEqual(rows.map((r) => r.position), [0, 1]);
    assert.equal(rows[1].added_by, b);
  });

  it("checks the paths belong to the memory", async () => {
    await upload(a, file("q.jpg", other));
    await upload(a, file("q_t.jpg", other));
    await rejects(h.rpc(a, "memory_add_photo", mem, file("q.jpg", other), file("q_t.jpg", other), 10, 10), /bad_path/);
    await rejects(h.rpc(a, "memory_add_photo", mem, file("p1.jpg"), file("p1.jpg"), 10, 10), /bad_path/);
    await rejects(h.rpc(c, "memory_add_photo", mem, file("p1.jpg"), file("p1_t.jpg"), 10, 10), /no_such_memory/);
    await rejects(h.rpc(a, "memory_add_photo", mem, file("p1.jpg"), file("p1_t.jpg"), 0, 10), /check constraint/);
  });

  it("allows four photos and no more", async () => {
    await photo(a, "p3");
    await photo(a, "p4");
    await upload(a, file("p5.jpg"));
    await upload(a, file("p5_t.jpg"));
    await rejects(h.rpc(a, "memory_add_photo", mem, file("p5.jpg"), file("p5_t.jpg"), 10, 10), /photo_limit/);
  });

  it("removing a photo returns its files, closes the gap, and frees a slot", async () => {
    const rows = await as(a, `select id, path from public.memory_photos where memory_id = $1 order by position`, [mem]);
    const paths = await h.rpc(b, "memory_remove_photo", rows[0].id);
    assert.deepEqual(paths, [rows[0].path, rows[0].path.replace(".jpg", "_t.jpg")]);
    const left = await as(a, `select position from public.memory_photos where memory_id = $1 order by position`, [mem]);
    assert.deepEqual(left.map((r) => r.position), [0, 1, 2]);
    await rejects(h.rpc(c, "memory_remove_photo", rows[1].id), /no_such_photo/);
    await h.as(a, () => db.query(`delete from storage.objects where bucket_id = 'memory-photos' and name = any($1)`, [paths]));
    assert.equal((await as(a, `select * from storage.objects where name = any($1)`, [paths])).length, 0);
    await photo(a, "p6");
  });

  it("files can only be deleted by the room", async () => {
    await h.as(c, async () => {
      const r = await db.query(`delete from storage.objects where bucket_id = 'memory-photos' returning name`);
      assert.equal(r.rows.length, 0);
    });
  });

  it("strangers see no photo rows and nobody writes the table directly", async () => {
    assert.equal((await as(c, `select * from public.memory_photos`)).length, 0);
    await rejects(as(a, `insert into public.memory_photos (memory_id, room_id, path, thumb_path, width, height) values ($1,$2,'a','b',1,1)`, [mem, room]), /permission denied/);
    await h.anon(() => rejects(db.query(`select * from public.memory_photos`), /permission denied/));
  });

  it("a removed memory hides its photos' add slot, and the purge lists the files to delete", async () => {
    await h.rpc(a, "memory_delete", mem);
    await upload(a, file("late.jpg"));
    await upload(a, file("late_t.jpg"));
    await rejects(h.rpc(a, "memory_add_photo", mem, file("late.jpg"), file("late_t.jpg"), 10, 10), /no_such_memory/);
    const files = (await as(a, `select path, thumb_path from public.memory_photos where memory_id = $1`, [mem]));
    await db.query(`update public.memories set deleted_at = now() - interval '31 days' where id = $1`, [mem]);
    const out = await h.rpc(b, "memories_purge");
    assert.equal(out.removed, 1);
    assert.deepEqual([...out.paths].sort(), files.flatMap((f) => [f.path, f.thumb_path]).sort());
    assert.equal((await db.query(`select * from public.memory_photos where memory_id = $1`, [mem])).rows.length, 0);
  });
});
