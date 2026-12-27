import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });
const TEST_PW = "test-password-123"; // the real password is not stored in the repo; the tests swap in their own hash

describe("Birthday Room lock (0059)", () => {
  let db, h, a, b, c;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const unlock = (u, pw) => h.rpc(u, "birthday_unlock", pw);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    await q(`update public.birthday_secret set hash = extensions.crypt($1, extensions.gen_salt('bf', 4)) where id = 1`, [TEST_PW]);
  });

  const reset = async () => {
    await q(`delete from public.birthday_attempts`);
    await q(`delete from public.birthday_sessions`);
  };

  it("stores a bcrypt hash and no plain password, and no client can read the tables", async () => {
    const [r] = await q(`select hash from public.birthday_secret`);
    assert.match(r.hash, /^\$2[aby]\$/);
    for (const t of ["birthday_secret", "birthday_attempts", "birthday_sessions"]) {
      await rejects(h.as(a, () => db.query(`select * from public.${t}`)), /permission/);
    }
    await rejects(h.as(a, () => db.query(`select public.birthday_session_ok(gen_random_uuid())`)), /permission/);
  });

  it("opens with the right password and refuses a wrong one", async () => {
    await reset();
    const bad = await unlock(a, "wrong");
    assert.equal(bad.ok, false);
    assert.equal(bad.left, 4);
    assert.equal(bad.token, undefined);
    const good = await unlock(a, TEST_PW);
    assert.equal(good.ok, true);
    assert.match(good.token, /^[0-9a-f-]{36}$/);
    assert.ok((await h.rpc(a, "birthday_ping", good.token)) > 1700);
    assert.equal((await q(`select fails from public.birthday_attempts where user_id = $1`, [a]))[0].fails, 0);
  });

  it("locks out after five wrong tries, even for the right password, then reopens", async () => {
    await reset();
    for (let i = 0; i < 4; i++) assert.equal((await unlock(a, "nope")).locked, false);
    const fifth = await unlock(a, "nope");
    assert.equal(fifth.locked, true);
    const during = await unlock(a, TEST_PW);
    assert.equal(during.ok, false);
    assert.equal(during.locked, true);
    assert.ok(during.wait > 500 && during.wait <= 600);
    // the other person is not locked by this
    assert.equal((await unlock(b, TEST_PW)).ok, true);
    await q(`update public.birthday_attempts set locked_until = now() - interval '1 second' where user_id = $1`, [a]);
    assert.equal((await unlock(a, TEST_PW)).ok, true);
  });

  it("gives a pass that only its owner can use and that ends when locked", async () => {
    await reset();
    const { token } = await unlock(a, TEST_PW);
    assert.equal(await h.rpc(b, "birthday_ping", token), null);
    await h.rpc(b, "birthday_lock", token); // someone else cannot end it
    assert.ok((await h.rpc(a, "birthday_ping", token)) > 0);
    await h.rpc(a, "birthday_lock", token);
    assert.equal(await h.rpc(a, "birthday_ping", token), null);
  });

  it("makes every new unlock end the earlier pass, and passes expire", async () => {
    await reset();
    const first = await unlock(a, TEST_PW);
    const second = await unlock(a, TEST_PW);
    assert.equal(await h.rpc(a, "birthday_ping", first.token), null);
    assert.ok((await h.rpc(a, "birthday_ping", second.token)) > 0);
    await q(`update public.birthday_sessions set expires_at = now() - interval '1 second' where token = $1`, [second.token]);
    assert.equal(await h.rpc(a, "birthday_ping", second.token), null);
  });

  it("keeps out signed-out visitors and people who are not in the room", async () => {
    await reset();
    await rejects(h.anon(() => db.query(`select public.birthday_unlock($1)`, [TEST_PW])), /permission/);
    await rejects(unlock(c, TEST_PW), /not_in_room/);
  });

  it("copes with odd input without opening", async () => {
    await reset();
    for (const pw of ["", null, "x".repeat(500), "' or 1=1 --", TEST_PW + "x"]) {
      assert.equal((await unlock(a, pw)).ok, false);
      await q(`update public.birthday_attempts set fails = 0, locked_until = null`);
    }
  });
});
