import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { randomUUID as uuid } from "node:crypto";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Home growth (0009)", () => {
  let db, h, owner, guest;
  const xp = async () => (await db.query(`select xp from public.room_progression`)).rows[0].xp;
  const room = (uid) => h.as(uid, async () => (await db.query(`select jukebox_track, jukebox_playing, jukebox_pos from public.shared_rooms`)).rows[0]);

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    guest = await h.signup("g@t.dev", "Dua", await h.rpc(owner, "create_invitation"));
  });

  it("chatting earns 2 XP a message, capped at 30 a day", async () => {
    assert.equal(await xp(), 0);
    await h.rpc(owner, "chat_send", "hi", uuid());
    assert.equal(await xp(), 2);
    // chat_send is rate limited, so write straight to the table to prove the daily cap.
    for (let i = 0; i < 25; i++) {
      await db.query(
        `insert into public.messages (room_id, sender_id, body, client_id) select room_id, user_id, $2, $3 from public.room_members where user_id = $1`,
        [guest, `m${i}`, uuid()],
      );
    }
    assert.equal(await xp(), 30);
  });

  it("watering the fern earns 15 XP once per cooldown", async () => {
    const before = await xp();
    await h.rpc(owner, "room_water_fern");
    assert.equal(await xp(), before + 15);
    await rejects(h.rpc(owner, "room_water_fern"), /already_watered/);
    assert.equal(await xp(), before + 15);
  });

  it("petting and playing with Lucky earn 5 XP each, capped at 30 a day", async () => {
    const c = (await db.query(`select * from public.room_actors where kind = 'cat'`)).rows[0];
    await db.query(`update public.room_actors set x = 300, y = 140, from_x = 300, from_y = 140, walk_ms = 0 where kind = 'person' and user_id = $1`, [owner]);
    await db.query(`update public.room_actors set x = 290, y = 142, from_x = 290, from_y = 142, walk_ms = 0 where id = $1`, [c.id]);
    const before = await xp();
    await h.rpc(owner, "world_pet_cat");
    await h.rpc(owner, "world_cat_play");
    assert.equal(await xp(), before + 10);
    for (let i = 0; i < 10; i++) await h.rpc(owner, "world_pet_cat");
    assert.equal(await xp(), before + 30);
  });

  it("clients cannot touch XP or the daily ledger", async () => {
    await rejects(h.as(owner, () => db.query(`update public.room_progression set xp = 99999`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`select * from public.xp_daily`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`select public.grant_home_xp(gen_random_uuid(), 'x', 5, 5)`)), /permission denied/);
  });

  it("the jukebox starts on our song and is shared by both of you", async () => {
    assert.deepEqual(await room(guest), { jukebox_track: "song_1", jukebox_playing: false, jukebox_pos: 0 });
    await h.rpc(owner, "room_jukebox_set", "song_1", true, 12.5);
    assert.deepEqual(await room(guest), { jukebox_track: "song_1", jukebox_playing: true, jukebox_pos: 12.5 });
    await h.rpc(guest, "room_jukebox_set", "song_1", false, 40);
    assert.equal((await room(owner)).jukebox_playing, false);
  });

  it("songs unlock with the room level", async () => {
    await db.query(`update public.room_progression set xp = 0`);
    await rejects(h.rpc(owner, "room_jukebox_set", "song_2", true, 0), /track_locked/);
    await rejects(h.rpc(owner, "room_jukebox_set", "nope", true, 0), /no_such_track/);
    await db.query(`update public.room_progression set xp = 100`); // level 2
    await h.rpc(owner, "room_jukebox_set", "song_2", true, 0);
    assert.equal((await room(guest)).jukebox_track, "song_2");
    await rejects(h.rpc(owner, "room_jukebox_set", "song_3", true, 0), /track_locked/);
  });

  it("rejects bad positions", async () => {
    await rejects(h.rpc(owner, "room_jukebox_set", "song_1", true, -1), /bad_value/);
    await rejects(h.rpc(owner, "room_jukebox_set", "song_1", true, 99999), /bad_value/);
  });

  it("two devices both saying 'the song ended' only advance it once", async () => {
    await h.rpc(owner, "room_jukebox_set", "song_1", true, 0);
    await h.rpc(owner, "room_jukebox_set", "song_2", true, 0, "song_1"); // first one wins
    await h.rpc(guest, "room_jukebox_set", "song_2", true, 0, "song_1"); // too late: ignored
    assert.equal((await room(guest)).jukebox_track, "song_2");
    await h.rpc(guest, "room_jukebox_set", "song_1", true, 0, "song_2"); // a real change from song_2 still works
    assert.equal((await room(owner)).jukebox_track, "song_1");
  });

  it("clients cannot write the playlist or the jukebox state directly", async () => {
    await rejects(h.as(owner, () => db.query(`update public.shared_rooms set jukebox_playing = true`)), /permission denied/);
    await rejects(h.as(owner, () => db.query(`update public.jukebox_tracks set min_room_level = 1`)), /permission denied/);
    const rows = await h.as(owner, async () => (await db.query(`select key from public.jukebox_tracks`)).rows);
    assert.equal(rows.length, 7);
  });
});
