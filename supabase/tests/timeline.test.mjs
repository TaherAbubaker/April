import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Timeline (0035)", () => {
  let db, h, a, b, c, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async (game, winner, at, status = "finished") => {
    const [m] = await q(`insert into public.game_matches (room_id, game, player_a, player_b, status, winner, finished_at) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [room, game, a, b, status, winner, at]);
    return m.id;
  };
  const tl = () => h.rpc(a, "timeline_get");

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await db.query(`insert into auth.users (email) values ('s@t.dev') returning id`)).rows[0].id;
    await db.query(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
  });

  it("always starts with the day April began", async () => {
    const t = await tl();
    assert.deepEqual(t.map((e) => e.kind), ["room"]);
  });

  it("groups finished games into nights and marks the first time of each game", async () => {
    await match("xo", a, "2026-03-01T19:00:00Z");
    await match("xo", b, "2026-03-01T20:00:00Z");
    await match("xo", a, "2026-03-01T21:00:00Z");
    await match("c4", null, "2026-03-01T21:30:00Z");
    await match("c4", a, "2026-03-05T20:00:00Z");
    await match("xo", a, "2026-03-06T20:00:00Z", "abandoned");
    const t = await tl();
    const nights = t.filter((e) => e.kind === "night");
    assert.equal(nights.length, 2);
    const first = nights.find((n) => n.at.startsWith("2026-03-01"));
    assert.equal(first.data.count, 4);
    assert.deepEqual([...first.data.games].sort(), ["c4", "xo"]);
    assert.deepEqual(first.data.wins, { [a]: 2, [b]: 1 });
    const firsts = t.filter((e) => e.kind === "first_game");
    assert.deepEqual(firsts.map((f) => f.data.game).sort(), ["c4", "xo"]);
    assert.ok(firsts.find((f) => f.data.game === "xo").at.startsWith("2026-03-01T19"));
    assert.equal(t.find((e) => e.at.startsWith("2026-03-06")), undefined, "abandoned games are not history");
  });

  it("includes trophies, kept memories and past calendar days, newest first", async () => {
    await q(`insert into public.room_achievements (room_id, key, unlocked_at) values ($1, 'first-game', '2026-03-01T19:00:01Z')`, [room]);
    const kept = await h.rpc(a, "memory_note", "The picnic", null, null, "2026-04-10");
    const gone = await h.rpc(a, "memory_note", "Tucked away", null, null, "2026-04-11");
    await h.rpc(a, "memory_delete", gone);
    await q(`insert into public.calendar_events (room_id, title, kind, on_date) values ($1,'Her birthday','birthday','2026-05-02'), ($1,'Far future','event','2999-01-01')`, [room]);
    const t = await tl();
    const kinds = t.map((e) => e.kind);
    assert.ok(kinds.includes("trophy") && kinds.includes("event"));
    const mem = t.filter((e) => e.kind === "memory");
    assert.equal(mem.length, 1);
    assert.equal(mem[0].ref, kept);
    assert.equal(mem[0].data.title, "The picnic");
    assert.ok(!t.some((e) => e.data.title === "Far future"), "future days are not history yet");
    const times = t.map((e) => Date.parse(e.at));
    assert.deepEqual(times, [...times].sort((x, y) => y - x));
  });

  it("is only for the room", async () => {
    await rejects(h.rpc(c, "timeline_get"), /not_in_room/);
    await h.anon(() => rejects(db.query(`select public.timeline_get()`), /permission denied/));
  });
});
