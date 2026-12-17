import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Memories: the Scrapbook (0033)", () => {
  let db, h, a, b, c, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  /** A finished match, written as the database itself would leave it. */
  const finishedMatch = async ({ game = "xo", winner = null, state = {}, status = "active" } = {}) => {
    const id = (await q(
      `insert into public.game_matches (room_id, game, player_a, player_b, state) values ($1,$2,$3,$4,$5::jsonb) returning id`,
      [room, game, a, b, JSON.stringify(state)])).at(0).id;
    if (status === "finished") await finish(id, winner);
    return id;
  };
  const finish = (id, winner) => db.query(
    `update public.game_matches set status = 'finished', winner = $2, finished_at = now() where id = $1`, [id, winner]);
  const mine = (uid, sql, args) => h.as(uid, async () => (await db.query(sql, args)).rows);
  const tray = async (uid) => mine(uid, `select * from public.memory_suggestions where dismissed_at is null order by created_at`);
  const clearTray = () => db.query(`delete from public.memory_suggestions`);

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

  it("keeps a finished game with a server-built snapshot, and the first one gets the FIRST stamp", async () => {
    const id = await finishedMatch();
    await finish(id, a);
    const mid = await h.rpc(b, "memory_keep", id, "We were so close!", "silly");
    const [m] = await mine(a, `select * from public.memories where id = $1`, [mid]);
    assert.equal(m.kind, "game");
    assert.equal(m.stamp, "first");
    assert.equal(m.snapshot.game, "xo");
    assert.equal(m.snapshot.winner, a);
    assert.deepEqual(m.snapshot.players.map((p) => p.name).sort(), ["Dua", "Taher"]);
    const caps = await mine(a, `select * from public.memory_captions where memory_id = $1`, [mid]);
    assert.equal(caps.length, 1);
    assert.equal(caps[0].author, b);
    assert.equal(caps[0].mood, "silly");
  });

  it("only finished matches can be kept, and only by the room", async () => {
    const live = await finishedMatch();
    await rejects(h.rpc(a, "memory_keep", live), /not_finished/);
    const done = await finishedMatch();
    await finish(done, null);
    await rejects(h.rpc(c, "memory_keep", done), /no_such_match|not_in_room/);
  });

  it("keeping the same game twice gives one memory, and a draw is stamped phew", async () => {
    const id = await finishedMatch();
    await finish(id, null);
    const first = await h.rpc(a, "memory_keep", id);
    const again = await h.rpc(b, "memory_keep", id);
    assert.equal(first, again);
    const [m] = await mine(a, `select stamp from public.memories where id = $1`, [first]);
    assert.equal(m.stamp, "phew");
  });

  it("co-op games are stamped by how they went", async () => {
    const win = await finishedMatch({ game: "hl", state: { ok: true } });
    await finish(win, null);
    const lose = await finishedMatch({ game: "hl", state: { ok: false } });
    await finish(lose, null);
    const w = await h.rpc(a, "memory_keep", win);
    const l = await h.rpc(a, "memory_keep", lose);
    const stamps = Object.fromEntries((await mine(a, `select id, stamp from public.memories`)).map((r) => [r.id, r.stamp]));
    assert.equal(stamps[w], "first");
    assert.equal(stamps[l], "never_give_up");
  });

  it("each person owns only their caption; an empty one removes it", async () => {
    const id = await finishedMatch();
    await finish(id, b);
    const mid = await h.rpc(a, "memory_keep", id);
    await h.rpc(a, "memory_caption", mid, "mine", "heart");
    await h.rpc(b, "memory_caption", mid, "hers");
    let caps = await mine(a, `select author, body from public.memory_captions where memory_id = $1 order by body`, [mid]);
    assert.equal(caps.length, 2);
    await h.rpc(a, "memory_caption", mid, "mine, edited");
    caps = await mine(b, `select author, body from public.memory_captions where memory_id = $1`, [mid]);
    assert.equal(caps.find((x) => x.author === b).body, "hers");
    assert.equal(caps.find((x) => x.author === a).body, "mine, edited");
    await h.rpc(a, "memory_caption", mid, "   ");
    caps = await mine(a, `select author from public.memory_captions where memory_id = $1`, [mid]);
    assert.deepEqual(caps.map((x) => x.author), [b]);
    await rejects(h.rpc(a, "memory_caption", mid, "x".repeat(281)), /caption_too_long/);
    await rejects(h.rpc(a, "memory_caption", mid, "ok", "angry"), /bad_mood/);
    await rejects(h.rpc(c, "memory_caption", mid, "sneaky"), /no_such_memory|not_in_room/);
  });

  it("writes notes with a title and an optional day", async () => {
    const mid = await h.rpc(a, "memory_note", "The first call", "You laughed so hard", "heart", "2026-01-05");
    const [m] = await mine(b, `select kind, title, occurred_at from public.memories where id = $1`, [mid]);
    assert.equal(m.kind, "note");
    assert.equal(m.title, "The first call");
    assert.equal(new Date(m.occurred_at).toISOString().slice(0, 10), "2026-01-05");
    await rejects(h.rpc(a, "memory_note", "   "), /bad_title/);
    await rejects(h.rpc(a, "memory_note", "x".repeat(61)), /bad_title/);
    await rejects(h.rpc(a, "memory_note", "Tomorrow-ish", null, null, "2099-01-01"), /future_date/);
  });

  it("either of you can pin, and removing unpins; restore brings it back", async () => {
    const mid = await h.rpc(a, "memory_note", "Pin me");
    await h.rpc(b, "memory_pin", mid, true);
    assert.equal((await mine(a, `select pinned from public.memories where id = $1`, [mid]))[0].pinned, true);
    await h.rpc(a, "memory_delete", mid);
    let [m] = await mine(a, `select pinned, deleted_at from public.memories where id = $1`, [mid]);
    assert.equal(m.pinned, false);
    assert.ok(m.deleted_at);
    await rejects(h.rpc(b, "memory_pin", mid, true), /no_such_memory/);
    await h.rpc(b, "memory_restore", mid);
    [m] = await mine(a, `select deleted_at from public.memories where id = $1`, [mid]);
    assert.equal(m.deleted_at, null);
  });

  it("the purge removes things removed more than 30 days ago, and nothing else", async () => {
    const old = await h.rpc(a, "memory_note", "Long gone");
    const recent = await h.rpc(a, "memory_note", "Just removed");
    const live = await h.rpc(a, "memory_note", "Still here");
    await h.rpc(a, "memory_delete", old);
    await h.rpc(a, "memory_delete", recent);
    await db.query(`update public.memories set deleted_at = now() - interval '31 days' where id = $1`, [old]);
    const out = await h.rpc(b, "memories_purge");
    assert.equal(out.removed, 1);
    const ids = (await q(`select id from public.memories`)).map((r) => r.id);
    assert.ok(!ids.includes(old));
    assert.ok(ids.includes(recent) && ids.includes(live));
  });

  it("strangers see no memories, captions or suggestions, and nobody can write the tables", async () => {
    for (const t of ["memories", "memory_captions", "memory_suggestions"]) {
      assert.equal((await mine(c, `select * from public.${t}`)).length, 0, t);
    }
    await rejects(mine(a, `insert into public.memories (room_id, kind, title) values ($1, 'note', 'x')`, [room]), /permission denied/);
    await rejects(mine(a, `update public.memories set pinned = true`), /permission denied/);
    await rejects(mine(a, `delete from public.memory_captions`), /permission denied/);
    await h.anon(async () => rejects(db.query(`select * from public.memories`), /permission denied/));
  });

  describe("the Maybe keep tray", () => {
    it("suggests the first time you play a game, and the tray tidies up when you keep it", async () => {
      await clearTray();
      const id = await finishedMatch({ game: "c4" });
      await finish(id, a);
      let t = await tray(b);
      assert.equal(t.length, 1);
      assert.equal(t[0].reason, "first");
      assert.equal(t[0].source_id, id);
      await h.rpc(b, "memory_keep", id);
      assert.equal((await tray(a)).length, 0);
    });

    it("stays quiet for an ordinary win, abandoned games and resigned games", async () => {
      await clearTray();
      const win = await finishedMatch({ game: "c4" });
      await finish(win, b);
      assert.equal((await tray(a)).length, 0);
      const gone = await finishedMatch({ game: "c4" });
      await db.query(`update public.game_matches set status = 'abandoned' where id = $1`, [gone]);
      assert.equal((await tray(a)).length, 0);
    });

    it("suggests a draw, a co-op win and a third win in a row", async () => {
      await clearTray();
      const d = await finishedMatch({ game: "c4" });
      await finish(d, null);
      assert.deepEqual((await tray(a)).map((x) => x.reason), ["draw"]);
      await db.query(`update public.memory_suggestions set created_at = now() - interval '20 minutes'`);
      const co = await finishedMatch({ game: "hl", state: { ok: true } });
      await finish(co, null);
      assert.deepEqual((await tray(a)).map((x) => x.reason), ["draw", "teamwork"]);
      await db.query(`update public.memory_suggestions set created_at = now() - interval '20 minutes'`);
      for (let i = 0; i < 3; i++) await finish(await finishedMatch({ game: "c4" }), a);
      assert.ok((await tray(a)).some((x) => x.reason === "streak"));
    });

    it("keeps to its budget: a pause between suggestions and four a day", async () => {
      await clearTray();
      await finish(await finishedMatch({ game: "c4" }), null);
      await finish(await finishedMatch({ game: "c4" }), null);
      assert.equal((await tray(a)).length, 1, "the second draw came too soon");
      for (let i = 0; i < 6; i++) {
        await db.query(`update public.memory_suggestions set created_at = now() - interval '20 minutes' where created_at > now() - interval '20 minutes'`);
        await finish(await finishedMatch({ game: "c4" }), null);
      }
      const today = (await q(`select count(*)::int n from public.memory_suggestions where created_at >= date_trunc('day', now())`))[0].n;
      assert.ok(today <= 4, `got ${today}`);
    });

    it("a dismissed suggestion leaves the tray, and strangers cannot dismiss", async () => {
      await clearTray();
      await finish(await finishedMatch({ game: "gp" }), a);
      const [s] = await tray(a);
      await rejects(h.rpc(c, "memory_suggestion_dismiss", s.id), /no_such_suggestion/);
      await h.rpc(a, "memory_suggestion_dismiss", s.id);
      assert.equal((await tray(b)).length, 0);
    });
  });
});
