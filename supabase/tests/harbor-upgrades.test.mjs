import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Harbor Lights upgrades (0043)", () => {
  let db, h, a, b, c, room;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async (id) => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const plan = async (id) => (await q(`select plan from public.hl_secrets where match_id = $1`, [id]))[0].plan;
  const shift = (id, ms) => db.query(
    `update public.game_matches set state = state || jsonb_build_object('ship_at', (state->>'ship_at')::bigint - $2::bigint, 'deadline', (state->>'deadline')::bigint - $2::bigint, 'reveal_until', (state->>'reveal_until')::bigint - $2::bigint, 'lamp_until', coalesce((state->>'lamp_until')::bigint, 0) - $2::bigint) where id = $1`, [id, ms]);
  const create = async () => (await q(`select public.hl_create($1, $2, $3) as id`, [room, a, b]))[0].id;
  /** Pretend N nights are already cleared, so the next created night is N + 1. */
  const setNight = async (n) => {
    await q(`delete from public.game_matches where game = 'hl'`);
    for (let i = 0; i < n - 1; i++) {
      await q(`insert into public.game_matches (room_id, game, player_a, player_b, status, state, finished_at) values ($1, 'hl', $2, $3, 'finished', jsonb_build_object('ok', true, 'pilot', $4::text), now())`, [room, a, b, a]);
    }
  };
  const agree = async (n) => {
    await q(`delete from public.hl_codes`);
    for (let i = 0; i < n; i++) await q(`insert into public.hl_codes (room_id, signal, meaning, hits, misses) values ($1, $2, $3, 3, 0)`, [room, ["a", "r", "t", "aa", "rr", "tt"][i], `k${i % 3}`]);
  };
  const start = async (id) => {
    const m = await match(id);
    await h.rpc(a, "hl_ready", id);
    await h.rpc(b, "hl_ready", id);
    await shift(id, 3000);
    return m.state;
  };
  /** Plays every ship. `miss(i)` makes ship i a wrong call. */
  const playNight = async (id, miss = () => false) => {
    const s = await start(id);
    const pl = await plan(id);
    for (let i = 0; i < 8; i++) {
      let m = await match(id);
      if (m.state.ship !== i) { await shift(id, 5000); await h.rpc(s.pilot, "hl_tick", id); m = await match(id); }
      await shift(id, 3000);
      await h.rpc(s.watcher, "hl_signal", id, i % 2 ? "a" : "rr");
      await shift(id, 3000);
      const x = pl[i];
      const wrongKind = (x.kind + 1) % s.kinds;
      if (x.ghost) await h.rpc(s.pilot, "hl_act", id, i, miss(i) ? 0 : -1, false, false);
      else await h.rpc(s.pilot, "hl_act", id, i, miss(i) ? wrongKind : x.kind, x.trouble === 1, x.trouble === 2);
    }
    await shift(id, 5000);
    await h.rpc(s.pilot, "hl_tick", id);
    return match(id);
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    await db.exec(`alter table auth.users disable trigger on_auth_user_created`);
    c = (await q(`insert into auth.users (email) values ('s@t.dev') returning id`))[0].id;
    await q(`insert into public.profiles (id, display_name) values ($1,'Stranger')`, [c]);
    await db.exec(`alter table auth.users enable trigger on_auth_user_created`);
    room = (await q(`select room_id from public.room_members where user_id = $1`, [a]))[0].room_id;
  });

  it("night one is plain: no twist, no hearts, no passenger", async () => {
    await setNight(1);
    for (let i = 0; i < 10; i++) {
      const id = await create();
      const m = await match(id);
      assert.equal(m.state.mod, "none");
      assert.equal(m.state.beat, null);
      assert.equal(m.state.hearts, null);
      assert.ok((await plan(id)).every((x) => !x.passenger));
    }
  });

  it("the twists cycle one at a time: story, silent, trust, plain", async () => {
    await agree(4);
    const got = [];
    for (let n = 2; n <= 9; n++) {
      await setNight(n);
      const m = await match(await create());
      assert.equal(m.state.night, n);
      got.push(m.state.mod);
      assert.ok(["none", "beat", "silent", "trust"].includes(m.state.mod), "only one twist");
      assert.equal(m.state.beat !== null, m.state.mod === "beat");
      assert.equal(m.state.hearts, m.state.mod === "trust" ? 3 : null);
      // difficulty is the same as before the twists existed
      const cfg = (await q(`select public.hl_night_cfg($1) as c`, [n]))[0].c;
      assert.equal(m.state.kinds, cfg.kinds);
      assert.equal(m.state.secs, cfg.secs);
    }
    assert.deepEqual(got, ["beat", "silent", "trust", "none", "beat", "silent", "trust", "none"]);
  });

  it("Silent Night waits until the language has four agreed words", async () => {
    await setNight(3);
    await agree(3);
    assert.equal((await match(await create())).state.mod, "none");
    await agree(4);
    assert.equal((await match(await create())).state.mod, "silent");
    await q(`update public.hl_codes set misses = 5`);
    assert.equal((await match(await create())).state.mod, "none", "words that keep failing are not agreed");
  });

  describe("Trust Night", () => {
    it("a repeat costs a heart, not time, and three is the limit", async () => {
      await setNight(4);
      const id = await create();
      const s = await start(id);
      assert.equal(s.mod, "trust");
      await h.rpc(s.watcher, "hl_signal", id, "aa");
      const before = Number((await match(id)).state.deadline);
      await rejects(h.rpc(s.watcher, "hl_again", id), /not_pilot/);
      for (let i = 1; i <= 3; i++) {
        await h.rpc(s.pilot, "hl_again", id);
        const m = await match(id);
        assert.equal(m.state.hearts, 3 - i);
        assert.equal(Number(m.state.deadline), before, "no time lost");
        assert.equal(m.state.signal, null);
        await h.rpc(s.watcher, "hl_signal", id, "aa");
      }
      await rejects(h.rpc(s.pilot, "hl_again", id), /bad_signal/);
    });
    it("hearts last the whole night, not one ship", async () => {
      const m0 = (await q(`select id from public.game_matches where game = 'hl' and status = 'active'`))[0].id;
      const m = await match(m0);
      await shift(m0, 3000);
      await h.rpc(m.state.pilot, "hl_act", m0, 0, (await plan(m0))[0].kind, (await plan(m0))[0].trouble === 1, (await plan(m0))[0].trouble === 2);
      await shift(m0, 5000);
      await h.rpc(m.state.pilot, "hl_tick", m0);
      const n = await match(m0);
      assert.equal(n.state.ship, 1);
      assert.equal(n.state.hearts, 0);
    });
    it("a plain night keeps the old rule: two seconds, twice", async () => {
      await setNight(5);
      const id = await create();
      const s = await start(id);
      assert.equal(s.mod, "none");
      const before = Number((await match(id)).state.deadline);
      await h.rpc(s.pilot, "hl_again", id);
      assert.equal(Number((await match(id)).state.deadline), before - 2000);
      assert.equal((await match(id)).state.hearts, null);
    });
  });

  describe("passengers and the dawn", () => {
    it("a passenger rides a real middle ship, only some nights, never on a ghost", async () => {
      await setNight(6);
      let seen = 0, none = 0;
      for (let i = 0; i < 40; i++) {
        const pl = await plan(await create());
        const ps = pl.map((x, k) => [x, k]).filter(([x]) => x.passenger);
        assert.ok(ps.length <= 1, "at most one passenger");
        if (ps.length) {
          seen++;
          const [x, k] = ps[0];
          assert.ok(k >= 1 && k <= 6);
          assert.equal(x.ghost, false);
          assert.ok(x.passenger.name && x.passenger.gift);
        } else none++;
      }
      assert.ok(seen > 5 && none > 5, `seen ${seen}, none ${none}`);
    });
    it("only the Watcher's telescope knows who is aboard; everyone sees them at the reveal", async () => {
      await setNight(2);
      const id = await create();
      await q(`update public.hl_secrets set plan = jsonb_set((select jsonb_agg(x - 'passenger') from jsonb_array_elements(plan) x), '{0,passenger}', '{"name":"Captain Wren","gift":"A paper lantern from Captain Wren"}'::jsonb) where match_id = $1`, [id]);
      const s = await start(id);
      assert.equal((await h.rpc(s.watcher, "hl_view", id)).passenger.name, "Captain Wren");
      assert.equal((await h.rpc(s.pilot, "hl_view", id)).passenger, undefined);
      assert.equal(JSON.stringify((await match(id)).state).includes("Captain Wren"), false);
      await h.rpc(s.watcher, "hl_signal", id, "a");
      await shift(id, 3000);
      const x = (await plan(id))[0];
      await h.rpc(s.pilot, "hl_act", id, 0, x.kind, x.trouble === 1, x.trouble === 2);
      assert.equal((await match(id)).state.reveal.passenger.name, "Captain Wren");
    });
    it("docking the passenger writes a keepsake into the Scrapbook; the dawn and Logbook are written by the server", async () => {
      await setNight(2);
      await q(`delete from public.hl_nights`);
      const id = await create();
      await q(`update public.hl_secrets set plan = jsonb_set((select jsonb_agg(x - 'passenger') from jsonb_array_elements(plan) x), '{3,passenger}', '{"name":"Old Marlow","gift":"A knotted rope from Old Marlow"}'::jsonb) where match_id = $1`, [id]);
      const m = await playNight(id);
      assert.equal(m.status, "finished");
      assert.equal(m.state.ok, true);
      const d = m.state.dawn;
      assert.equal(d.home, 8);
      assert.equal(d.best_streak, 8);
      assert.equal(d.confused, null);
      assert.ok(d.saved.signal && d.saved.n >= 1);
      assert.equal(d.passenger.ok, true);
      const mem = (await q(`select * from public.memories where source_id = $1`, [id]))[0];
      assert.equal(mem.kind, "game");
      assert.equal(mem.title, "A knotted rope from Old Marlow");
      assert.equal(mem.snapshot.keepsake.name, "Old Marlow");
      assert.equal(mem.snapshot.game, "hl");
      assert.equal((await q(`select count(*)::int n from public.memory_suggestions where source_id = $1`, [id]))[0].n, 0);
      const night = (await q(`select * from public.hl_nights where match_id = $1`, [id]))[0];
      assert.equal(night.night, 2);
      assert.equal(night.ok, true);
      assert.equal(night.correct, 8);
      assert.equal(night.mod, "beat");
      assert.equal(night.dawn.passenger.gift, "A knotted rope from Old Marlow");
    });
    it("a passenger who is sent the wrong way leaves no keepsake, and the dawn names the mix-up", async () => {
      await setNight(2);
      const id = await create();
      await q(`update public.hl_secrets set plan = jsonb_set((select jsonb_agg(x - 'passenger') from jsonb_array_elements(plan) x), '{2,passenger}', '{"name":"Miss Pearl","gift":"A pearl button from Miss Pearl"}'::jsonb) where match_id = $1`, [id]);
      const m = await playNight(id, (i) => i === 2);
      assert.equal(m.state.ok, true, "seven of eight still clears");
      assert.equal(m.state.dawn.home, 7);
      assert.equal(m.state.dawn.best_streak, 5);
      assert.ok(m.state.dawn.confused.signal);
      assert.equal(m.state.dawn.passenger.ok, false);
      assert.equal((await q(`select count(*)::int n from public.memories where source_id = $1`, [id]))[0].n, 0);
      assert.equal((await q(`select ok, correct from public.hl_nights where match_id = $1`, [id]))[0].correct, 7);
    });
    it("a night the fog wins still gets a Logbook page", async () => {
      await setNight(2);
      const id = await create();
      const m = await playNight(id, (i) => i < 4);
      assert.equal(m.state.ok, false);
      const n = (await q(`select ok, correct from public.hl_nights where match_id = $1`, [id]))[0];
      assert.deepEqual(n, { ok: false, correct: 4 });
    });
    it("an abandoned night writes nothing", async () => {
      await setNight(2);
      const id = await create();
      await start(id);
      await create();
      assert.equal((await q(`select count(*)::int n from public.hl_nights where match_id = $1`, [id]))[0].n, 0);
    });
  });

  describe("who can see what", () => {
    it("members read the Logbook, strangers do not, and nobody writes it", async () => {
      await setNight(2);
      await playNight(await create());
      assert.ok((await h.as(a, async () => db.query(`select * from public.hl_nights`))).rows.length > 0);
      assert.equal((await h.as(c, async () => db.query(`select * from public.hl_nights`))).rows.length, 0);
      await rejects(h.as(a, async () => db.query(`insert into public.hl_nights (match_id, room_id, night, ok, correct) values (gen_random_uuid(), $1, 9, true, 8)`, [room])), /permission denied|violates/);
      await rejects(h.as(a, async () => db.query(`update public.hl_nights set correct = 8`)), /permission denied/);
      await rejects(h.rpc(a, "hl_dawn", {}), /permission denied|does not exist|function/);
      await rejects(h.rpc(a, "hl_create", room, a, b), /permission denied|does not exist|function/);
    });
  });
});
