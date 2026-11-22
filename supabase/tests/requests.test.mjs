import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("requests (0006)", () => {
  let db, h, owner, guest, lonely;
  const rows = (uid) => h.as(uid, async () => (await db.query(`select * from public.requests order by created_at, id`)).rows);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    guest = await h.signup("g@t.dev", "Dua", await h.rpc(owner, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    lonely = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'S')`, [lonely]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
  });

  it("needs a partner", async () => {
    const solo = await createDb();
    const hs = helpers(solo);
    const only = await hs.signup("solo@t.dev", "Solo");
    await rejects(hs.rpc(only, "request_send", "nudge", "{}"), /no_partner/);
    await rejects(h.rpc(lonely, "request_send", "nudge", "{}"), /not_in_room/);
  });

  it("a nudge reaches the other person, who can answer it; the sender cannot", async () => {
    const id = await h.rpc(owner, "request_send", "nudge", "{}");
    const seen = (await rows(guest))[0];
    assert.equal(seen.from_user, owner); assert.equal(seen.status, "pending");
    await rejects(h.rpc(owner, "request_respond", id, true), /request_closed/);
    await h.rpc(guest, "request_respond", id, true);
    assert.equal((await rows(owner))[0].status, "accepted");
    await rejects(h.rpc(guest, "request_respond", id, true), /request_closed/);
  });

  it("nudges are rate limited", async () => {
    await rejects(h.rpc(owner, "request_send", "nudge", "{}"), /slow_down/);
  });

  it("game invites validate the game and a new one replaces the old", async () => {
    await rejects(h.rpc(owner, "request_send", "game_invite", '{}'), /bad_payload/);
    await rejects(h.rpc(owner, "request_send", "game_invite", '{"game":"No Spaces!"}'), /bad_payload/);
    const a = await h.rpc(owner, "request_send", "game_invite", '{"game":"uno"}');
    const b = await h.rpc(owner, "request_send", "game_invite", '{"game":"uno"}');
    const all = await rows(guest);
    assert.equal(all.find((r) => r.id === a).status, "cancelled");
    assert.equal(all.find((r) => r.id === b).status, "pending");
    await h.rpc(guest, "request_respond", b, false);
    assert.equal((await rows(owner)).find((r) => r.id === b).status, "declined");
  });

  it("only the sender can cancel, and only while pending", async () => {
    const id = await h.rpc(guest, "request_send", "game_invite", '{"game":"uno"}');
    await rejects(h.rpc(owner, "request_cancel", id), /request_closed/);
    await h.rpc(guest, "request_cancel", id);
    await rejects(h.rpc(guest, "request_cancel", id), /request_closed/);
  });

  it("expired requests cannot be answered", async () => {
    const id = await h.rpc(guest, "request_send", "game_invite", '{"game":"uno"}');
    await db.query(`update public.requests set expires_at = now() - interval '1 second' where id = $1`, [id]);
    await rejects(h.rpc(owner, "request_respond", id, true), /request_closed/);
  });

  it("rejects unknown kinds and direct writes; strangers see nothing", async () => {
    await rejects(h.rpc(owner, "request_send", "poke", "{}"), /bad_request_kind/);
    await rejects(h.as(owner, () => db.query(`update public.requests set status = 'accepted'`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`delete from public.requests`)), /permission denied/);
    await rejects(h.anon(() => db.query(`select * from public.requests`)), /permission denied/);
    assert.equal((await rows(lonely)).length, 0);
  });
});
