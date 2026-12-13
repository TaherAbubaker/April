import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const GIF = "https://media2.giphy.com/media/abc123/200.gif";

describe("Under the Cushion hint, chat GIFs and stickers (0030)", () => {
  let db, h, a, b;
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("the hider's hint is optional, shows to the seeker, and clears next round", async () => {
    await h.rpc(a, "request_send", "game_invite", { game: "uc" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    const id = await h.rpc(b, "game_accept_invite", req);
    let m = await match(id);
    const hider = m.state.hider, seeker = hider === a ? b : a;
    await rejects(h.rpc(hider, "uc_hide", id, 3, "note", "x".repeat(81)), /bad_note/);
    await h.rpc(hider, "uc_hide", id, 3, "I love you", "somewhere soft");
    m = await match(id);
    assert.equal(m.state.hint, "somewhere soft");
    assert.equal(m.state.phase, "seek");
    for (const s of [0, 1, 2]) { if ((await match(id)).state.phase === "seek") await h.rpc(seeker, "uc_seek", id, s + 10); }
    await h.rpc(hider, "uc_next", id).catch(() => h.rpc(seeker, "uc_next", id));
    m = await match(id);
    assert.equal(m.state.hint, undefined);
    const hider2 = m.state.hider;
    await h.rpc(hider2, "uc_hide", id, 4, "again");
    assert.equal((await match(id)).state.hint, null);
  });

  it("GIFs and stickers send as GIPHY links only, once per client id", async () => {
    const cid = crypto.randomUUID();
    const first = await h.rpc(a, "chat_send_media", "gif", GIF, "hello", cid);
    assert.equal(await h.rpc(a, "chat_send_media", "gif", GIF, "hello", cid), first);
    await h.rpc(b, "chat_send_media", "sticker", "https://media0.giphy.com/media/xyz/giphy.gif", "", crypto.randomUUID());
    const rows = (await db.query(`select kind, body from public.messages where kind in ('gif','sticker') order by created_at`)).rows;
    assert.deepEqual(rows.map((r) => r.kind), ["gif", "sticker"]);
    await rejects(h.rpc(a, "chat_send_media", "gif", "https://evil.example/x.gif", "", crypto.randomUUID()), /bad_message/);
    await rejects(h.rpc(a, "chat_send_media", "gif", "http://media.giphy.com/x.gif", "", crypto.randomUUID()), /bad_message/);
    await rejects(h.rpc(a, "chat_send_media", "text", GIF, "", crypto.randomUUID()), /bad_message/);
    await rejects(h.rpc(a, "chat_send_media", "gif", "https://media.giphy.com.evil.com/x.gif", "", crypto.randomUUID()), /bad_message/);
  });
});
