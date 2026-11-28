import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Emote bubbles (0019)", () => {
  let db, h, a, b;
  const actor = async (uid) => (await db.query(`select * from public.room_actors where user_id = $1`, [uid])).rows[0];
  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("sets a bubble that lasts a few seconds and bumps seq", async () => {
    const before = await actor(a);
    await h.rpc(a, "world_bubble", "heart");
    const after = await actor(a);
    assert.equal(after.bubble, "heart");
    assert.ok(new Date(after.bubble_until) > new Date());
    assert.ok(Number(after.seq) > Number(before.seq));
  });

  it("only touches your own character and rejects unknown emotes", async () => {
    await h.rpc(b, "world_bubble", "laugh");
    assert.equal((await actor(a)).bubble, "heart");
    assert.equal((await actor(b)).bubble, "laugh");
    await rejects(h.rpc(a, "world_bubble", "skull"), /unknown_emote/);
  });

  it("works while sitting and does not change what you are doing", async () => {
    const f = (await db.query(`select id from public.room_furniture where item_key = 'sofa' limit 1`)).rows[0];
    await h.rpc(a, "world_sit", `${f.id}:0`);
    await h.rpc(a, "world_bubble", "sleep");
    const r = await actor(a);
    assert.equal(r.activity, "sit");
    assert.equal(r.bubble, "sleep");
  });
});
