import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const uuid = () => crypto.randomUUID();

describe("chat (0004)", () => {
  let db, h, owner, guest, stranger;
  const msgs = (uid) => h.as(uid, async () => (await db.query(`select * from public.messages order by created_at, id`)).rows);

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

  it("both people see a sent message; a stranger sees nothing", async () => {
    await h.rpc(owner, "chat_send", "  hello Dua  ", uuid());
    assert.equal((await msgs(owner))[0].body, "hello Dua");
    assert.equal((await msgs(guest)).length, 1);
    assert.equal((await msgs(stranger)).length, 0);
  });

  it("sending is idempotent per client_id", async () => {
    const id = uuid();
    const a = await h.rpc(owner, "chat_send", "once", id);
    const b = await h.rpc(owner, "chat_send", "once", id);
    assert.equal(a, b);
    assert.equal((await msgs(owner)).filter((m) => m.body === "once").length, 1);
  });

  it("validates input", async () => {
    await rejects(h.rpc(owner, "chat_send", "   ", uuid()), /empty_message/);
    await rejects(h.rpc(owner, "chat_send", "x".repeat(2001), uuid()), /message_too_long/);
    await rejects(h.rpc(owner, "chat_send", "hi", null), /bad_message/);
    await rejects(h.rpc(stranger, "chat_send", "hi", uuid()), /not_in_room/);
  });

  it("clients cannot write or edit messages directly", async () => {
    await rejects(h.as(owner, () => db.query(`insert into public.messages (room_id, sender_id, body, client_id) select room_id, user_id, 'x', gen_random_uuid() from public.room_members limit 1`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`update public.messages set body = 'edited'`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`delete from public.messages`)), /permission denied/);
    await rejects(h.anon(() => db.query(`select * from public.messages`)), /permission denied/);
  });

  it("tracks unread per person and clears on mark_read", async () => {
    await h.rpc(guest, "chat_mark_read");
    assert.equal(await h.rpc(guest, "chat_unread"), 0);
    await new Promise((r) => setTimeout(r, 5));
    await h.rpc(owner, "chat_send", "ping 1", uuid());
    await new Promise((r) => setTimeout(r, 5));
    await h.rpc(owner, "chat_send", "ping 2", uuid());
    assert.equal(await h.rpc(guest, "chat_unread"), 2);
    assert.equal(await h.rpc(owner, "chat_unread"), 0, "own messages are never unread");
    await h.rpc(guest, "chat_mark_read");
    assert.equal(await h.rpc(guest, "chat_unread"), 0);
  });

  it("each person can see when the other last read (for 'Seen')", async () => {
    const rows = await h.as(owner, async () => (await db.query(`select user_id, chat_read_at from public.room_members`)).rows);
    assert.equal(rows.length, 2);
    await rejects(h.as(owner, () => db.query(`update public.room_members set chat_read_at = now()`)), /permission denied/);
  });

  it("flood guard stops bursts", async () => {
    let err;
    for (let i = 0; i < 25; i++) {
      try { await h.rpc(guest, "chat_send", `spam ${i}`, uuid()); } catch (e) { err = e; break; }
    }
    assert.match(String(err?.message), /slow_down/);
  });
});
