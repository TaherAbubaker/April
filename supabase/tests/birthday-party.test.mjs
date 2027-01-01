import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const TEST_PW = "test-password-123";
const NIL = "00000000-0000-0000-0000-000000000000";

describe("Birthday party state (0061)", () => {
  let db, h, a, b, pa, pb;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await q(`update public.birthday_secret set hash = extensions.crypt($1, extensions.gen_salt('bf', 4)) where id = 1`, [TEST_PW]);
    pa = (await h.rpc(a, "birthday_unlock", TEST_PW)).token;
    pb = (await h.rpc(b, "birthday_unlock", TEST_PW)).token;
  });

  it("the state table is closed to clients and every function needs a live pass", async () => {
    await rejects(h.as(a, () => db.query(`select * from public.birthday_state`)), /permission/);
    for (const [fn, args] of [["birthday_party", [NIL]], ["birthday_music", [NIL, "ours", true]], ["birthday_candles", [NIL, true]], ["birthday_flag", [NIL, 1]]]) {
      await rejects(h.rpc(a, fn, ...args), /birthday_locked/);
    }
    await rejects(h.rpc(b, "birthday_party", pa), /birthday_locked/); // someone else's pass
    await rejects(h.anon(() => db.query(`select public.birthday_party($1)`, [pa])), /permission|not_signed|denied/);
  });

  it("starts empty and the server clock comes with it", async () => {
    const s = await h.rpc(a, "birthday_party", pa);
    assert.equal(s.playing, false);
    assert.equal(s.candles, false);
    assert.equal(s.song, null);
    assert.ok(Math.abs(s.now - Date.now()) < 60_000);
  });

  it("music is shared: one starts a song, the other sees it, and the same song does not restart", async () => {
    await h.rpc(a, "birthday_music", pa, "ours", true);
    const s1 = await h.rpc(b, "birthday_party", pb);
    assert.equal(s1.song, "ours");
    assert.equal(s1.playing, true);
    assert.ok(s1.started > 0);
    await h.rpc(b, "birthday_music", pb, "ours", true);
    assert.equal((await h.rpc(a, "birthday_party", pa)).started, s1.started);
    await h.rpc(b, "birthday_music", pb, "ours", true);
    const s2 = await h.rpc(a, "birthday_party", pa);
    assert.equal(s2.song, "ours");
    assert.equal(s2.started, s1.started);
    await h.rpc(a, "birthday_music", pa, "ours", false);
    assert.equal((await h.rpc(b, "birthday_party", pb)).playing, false);
  });

  it("only the one birthday song is accepted", async () => {
    await rejects(h.rpc(a, "birthday_music", pa, "happy", true), /unknown_song/);
    await rejects(h.rpc(a, "birthday_music", pa, "evil", true), /unknown_song/);
    await rejects(h.rpc(a, "birthday_music", pa, null, true), /unknown_song/);
  });

  it("candles: lit for both, blowing them out records the moment", async () => {
    await h.rpc(a, "birthday_candles", pa, true);
    assert.equal((await h.rpc(b, "birthday_party", pb)).candles, true);
    assert.equal((await h.rpc(b, "birthday_party", pb)).blownAt, null);
    await h.rpc(b, "birthday_candles", pb, false);
    const s = await h.rpc(a, "birthday_party", pa);
    assert.equal(s.candles, false);
    assert.ok(s.blownAt > 0);
    const at = s.blownAt;
    await h.rpc(a, "birthday_candles", pa, false); // already out: nothing changes
    assert.equal((await h.rpc(a, "birthday_party", pa)).blownAt, at);
  });

  it("banner flags: only 0 to 4, and the latest tap is shared", async () => {
    await rejects(h.rpc(a, "birthday_flag", pa, 5), /bad_flag/);
    await rejects(h.rpc(a, "birthday_flag", pa, -1), /bad_flag/);
    await h.rpc(a, "birthday_flag", pa, 3);
    const s = await h.rpc(b, "birthday_party", pb);
    assert.equal(s.flagIdx, 3);
    assert.ok(s.flagAt > 0);
  });

  it("a locked pass stops working", async () => {
    await h.rpc(b, "birthday_lock", pb);
    await rejects(h.rpc(b, "birthday_party", pb), /birthday_locked/);
    await rejects(h.rpc(b, "birthday_flag", pb, 1), /birthday_locked/);
  });

  it("the objects in the room carry the new interactions", async () => {
    const rows = await q(`select key, interaction from public.furniture_catalog where key like 'bd\\_%' and interaction is not null`);
    const m = Object.fromEntries(rows.map((r) => [r.key, r.interaction]));
    assert.equal(m.bd_door, "bd_door");
    assert.equal(m.bd_jukebox, "bd_music");
    assert.equal(m.bd_cake, "bd_cake");
    assert.equal(m.bd_flag_h, "bd_flag");
    assert.equal(m.bd_flag_y, "bd_flag");
  });

  it("an active pass is topped up by ping, but never beyond three hours", async () => {
    const pc = (await h.rpc(a, "birthday_unlock", TEST_PW)).token;
    await q(`update public.birthday_sessions set expires_at = now() + interval '1 minute' where token = $1`, [pc]);
    assert.ok((await h.rpc(a, "birthday_ping", pc)) > 1700);
    await q(`update public.birthday_sessions set created_at = now() - interval '2 hours 59 minutes' where token = $1`, [pc]);
    const left = await h.rpc(a, "birthday_ping", pc);
    assert.ok(left > 0 && left <= 61, `left ${left}`);
    await q(`update public.birthday_sessions set created_at = now() - interval '4 hours', expires_at = now() + interval '5 minutes' where token = $1`, [pc]);
    assert.equal(await h.rpc(a, "birthday_ping", pc), null); // past the three-hour cap
    await rejects(h.rpc(a, "birthday_party", pc), /birthday_locked/);
  });
});
