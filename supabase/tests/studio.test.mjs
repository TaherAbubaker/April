import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const art = (w, ch = "1") => ({ w, h: w, px: ch.repeat(w * w) });

describe("Studio (0039)", () => {
  let db, h, a, b, c;
  const sees = (uid) => h.as(uid, async () => (await db.query(`select id, title, kind, status, data from public.creations order by created_at`)).rows);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
  });

  it("checks pictures on the server", async () => {
    await rejects(h.rpc(a, "creation_save", null, "pixel", "Bad size", art(16), false, true), /bad_art/);
    await rejects(h.rpc(a, "creation_save", null, "sticker", "Bad chars", { w: 16, h: 16, px: "z".repeat(256) }, false, true), /bad_art/);
    await rejects(h.rpc(a, "creation_save", null, "sticker", "Short", { w: 16, h: 16, px: "1".repeat(255) }, false, true), /bad_art/);
    await rejects(h.rpc(a, "creation_save", null, "sticker", " ", art(16), false, true), /bad_title/);
    await rejects(h.rpc(a, "creation_save", null, "video", "x", art(16), false, true), /bad_kind/);
  });

  it("keeps what you make private until you gift it and it is opened", async () => {
    const id = await h.rpc(a, "creation_save", null, "sticker", "Little heart", art(16, "3"), false, true);
    assert.equal((await sees(a)).length, 1);
    assert.equal((await sees(b)).length, 0);
    assert.equal((await sees(c)).length, 0);
    const gift = await h.rpc(a, "creation_gift", id, "For you");
    assert.equal((await sees(b)).length, 0, "an unopened envelope shows nothing inside");
    const seenGift = await h.as(b, async () => (await db.query(`select note, opened_at from public.creation_gifts`)).rows);
    assert.equal(seenGift[0].note, "For you");
    await rejects(h.rpc(a, "creation_gift_open", gift), /no_such_gift/);
    await h.rpc(b, "creation_gift_open", gift);
    assert.equal((await sees(b)).length, 1);
    assert.equal((await sees(c)).length, 0);
    await rejects(h.rpc(a, "creation_gift", id, "again"), /already_gifted/);
  });

  it("only lets you gift your own finished work", async () => {
    const draft = await h.rpc(a, "creation_save", null, "pixel", "Unfinished", art(32), false, false);
    await rejects(h.rpc(a, "creation_gift", draft, ""), /not_finished/);
    const fin = await h.rpc(b, "creation_save", null, "sticker", "Hers", art(16), false, true);
    await rejects(h.rpc(a, "creation_gift", fin, ""), /not_yours/);
    await rejects(h.rpc(a, "creation_save", draft, null, "Edited", art(32, "2"), false, false).then(() => h.rpc(b, "creation_save", draft, null, "Mine now", art(32), false, false)), /not_yours/);
    await h.rpc(a, "creation_save", draft, null, "Done", art(32, "5"), false, true);
    await rejects(h.rpc(a, "creation_save", draft, null, "Again", art(32), false, true), /already_finished/);
  });

  it("passes a shared drawing back and forth, one turn at a time", async () => {
    const id = await h.rpc(a, "creation_save", null, "pixel", "Our sunset", art(32, "7"), true, false);
    assert.ok((await sees(b)).some((r) => r.id === id), "ours is visible to both");
    await rejects(h.rpc(a, "creation_save", id, null, "Our sunset", art(32), true, false), /not_your_turn/);
    await h.rpc(b, "creation_save", id, null, "Our sunset", art(32, "8"), true, false);
    await rejects(h.rpc(b, "creation_save", id, null, "Our sunset", art(32), true, false), /not_your_turn/);
    await h.rpc(a, "creation_save", id, null, "Our sunset", art(32, "9"), true, true);
    const row = (await sees(a)).find((r) => r.id === id);
    assert.equal(row.status, "finished");
    assert.equal(row.data.px[0], "9");
    await rejects(h.rpc(c, "creation_save", id, null, "x", art(32), true, false), /not_a_member/);
  });

  it("builds postcards and pages from frozen copies the caller may use", async () => {
    const st = await h.rpc(a, "creation_save", null, "sticker", "Star", art(16, "a"), false, true);
    const card = await h.rpc(a, "creation_save", null, "postcard", "Hi from far away", { art_id: st, message: "Miss you", stamp: "heart" }, false, true);
    const row = (await sees(a)).find((r) => r.id === card);
    assert.equal(row.data.art.px[0], "a");
    await rejects(h.rpc(a, "creation_save", null, "postcard", "x", { art_id: st, message: "Hi", stamp: "bomb" }, false, true), /bad_stamp/);
    // b cannot use a's private sticker
    await rejects(h.rpc(b, "creation_save", null, "postcard", "x", { art_id: st, message: "Hi", stamp: "star" }, false, true), /no_such_picture/);
    const page = await h.rpc(a, "creation_save", null, "page", "Our page", { bg: "e", items: [{ id: st, x: 20, y: 30, s: 2 }], notes: [{ t: "us", x: 50, y: 60 }] }, false, true);
    const pr = (await sees(a)).find((r) => r.id === page);
    assert.equal(pr.data.items[0].art.px[0], "a");
    await rejects(h.rpc(a, "creation_save", null, "page", "x", { bg: "e", items: [{ id: st, x: 120, y: 30, s: 2 }] }, false, true), /bad_page/);
  });

  it("keeps a finished creation as a memory (once), and deletes", async () => {
    const st = (await sees(a)).find((r) => r.title === "Star").id;
    const m1 = await h.rpc(a, "creation_keep", st);
    const m2 = await h.rpc(a, "creation_keep", st);
    assert.equal(m1, m2);
    const mem = await h.as(b, async () => (await db.query(`select kind, title, snapshot from public.memories where id = $1`, [m1])).rows);
    assert.equal(mem[0].snapshot.art.w, 16);
    await h.rpc(a, "creation_delete", st);
    assert.ok(!(await sees(a)).some((r) => r.id === st));
    await rejects(h.as(a, () => db.query(`insert into public.creations (room_id, kind, title, data) select room_id, 'pixel','x','{}' from public.room_members limit 1`)), /permission/);
  });
});
