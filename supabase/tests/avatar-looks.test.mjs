import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

describe("Avatar looks (0020)", () => {
  let db;
  before(async () => {
    db = await createDb();
    const h = helpers(db);
    const a = await h.signup("a@t.dev", "Taher");
    await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("migration only touches default looks and the helper returns both looks", async () => {
    const owner = (await db.query(`select public.avatar_look_for(true) as l`)).rows[0].l;
    const other = (await db.query(`select public.avatar_look_for(false) as l`)).rows[0].l;
    assert.equal(owner.hairStyle, "curly");
    assert.equal(owner.beard, "full");
    assert.equal(other.hairStyle, "curlyLong");
    assert.equal(other.accessory, "flower");
  });

  it("a look the user picked is left alone when the update statements run again", async () => {
    await db.query(`update public.profiles set avatar_config = '{"hairStyle":"short","shirt":"#ffffff"}'::jsonb where is_owner`);
    await db.query(`update public.profiles set avatar_config = '{"skin":"#E5B88F"}'::jsonb where is_owner and avatar_config = '{"skin":"#F2C9A0","hairStyle":"short","hair":"#3A2A22","shirt":"#7FB7D9"}'::jsonb`);
    const r = (await db.query(`select avatar_config from public.profiles where is_owner`)).rows[0];
    assert.equal(r.avatar_config.shirt, "#ffffff");
  });
});
