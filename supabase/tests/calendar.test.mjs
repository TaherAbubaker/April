import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Shared calendar (0021)", () => {
  let db, h, a, b, outsider;
  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });
  const rows = async () => (await db.query(`select * from public.calendar_events order by created_at`)).rows;

  it("either of us can add, and birthdays and anniversaries always repeat yearly", async () => {
    const id = await h.rpc(a, "calendar_save", null, "Dua's birthday", "birthday", "2000-03-14", null, false, "cake!", 7);
    await h.rpc(b, "calendar_save", null, "First date", "date", "2025-04-02", "19:30", false, null, 2);
    const r = await rows();
    assert.equal(r.length, 2);
    assert.equal(r.find((x) => x.id === id).yearly, true);
    assert.equal(r.find((x) => x.title === "First date").yearly, false);
    assert.equal(r.find((x) => x.title === "First date").remind_days, 2);
  });

  it("either of us can edit and delete any event", async () => {
    const [first] = await rows();
    await h.rpc(b, "calendar_save", first.id, "Dua's birthday!!", "birthday", "2000-03-14", null, true, null, 5);
    assert.equal((await rows()).find((x) => x.id === first.id).title, "Dua's birthday!!");
    await h.rpc(a, "calendar_delete", first.id);
    assert.equal((await rows()).length, 1);
    await rejects(h.rpc(a, "calendar_delete", first.id), /not_found/);
  });

  it("validates input", async () => {
    await rejects(h.rpc(a, "calendar_save", null, "  ", "event", "2026-01-01", null, false, null, 1), /bad_title/);
    await rejects(h.rpc(a, "calendar_save", null, "x", "party", "2026-01-01", null, false, null, 1), /bad_kind/);
    await rejects(h.rpc(a, "calendar_save", null, "x", "event", "1800-01-01", null, false, null, 1), /bad_date/);
    const id = await h.rpc(a, "calendar_save", null, "clamp", "event", "2026-01-01", null, false, null, 99);
    assert.equal((await rows()).find((x) => x.id === id).remind_days, 30);
  });
});
