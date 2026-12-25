import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const dir = new URL("../../src/features/arcade/dungeon/stories/", import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith(".json"));
const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Dungeon Tales (0050)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async (story) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "dg", story });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
  };
  const start = async (story = "karrow-deep", ca = "knight", cb = "bard") => {
    await fresh(story);
    await h.rpc(a, "dg_class", id, ca);
    await h.rpc(b, "dg_class", id, cb);
  };
  const sceneOf = async () => {
    const m = await match();
    const d = (await q(`select data from public.dg_stories where key = $1`, [m.state.story]))[0].data;
    return { m, sc: d.scenes[m.state.scene], d };
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("seeds every story file exactly", async () => {
    const rows = await q(`select key, data from public.dg_stories`);
    assert.equal(rows.length, files.length);
    for (const f of files) {
      const st = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
      assert.deepEqual(rows.find((r) => r.key === st.key).data, st);
    }
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 32);
  });

  it("takes the story from the invite and waits for two classes", async () => {
    await fresh("ash-pass");
    let m = await match();
    assert.equal(m.game, "dg");
    assert.equal(m.state.story, "ash-pass");
    assert.equal(m.state.phase, "party");
    await h.rpc(a, "dg_class", id, "mage");
    await rejects(h.rpc(b, "dg_class", id, "mage"), /class_taken/);
    await rejects(h.rpc(b, "dg_class", id, "wizard"), /bad_class/);
    await rejects(h.rpc(a, "dg_choose", id, "x"), /bad_phase/);
    await h.rpc(b, "dg_class", id, "rogue");
    m = await match();
    assert.equal(m.state.phase, "play");
    assert.equal(m.state.scene, "hall");
    assert.equal(m.state.hp, 6);
  });

  it("an unknown story in the invite falls back to the first story", async () => {
    await fresh("nope");
    assert.equal((await match()).state.story, "karrow-deep");
  });

  it("keeps votes secret, agrees, and breaks ties with dice", async () => {
    await start();
    const { sc } = await sceneOf();
    const open = sc.choices.filter((c) => !c.need);
    assert.ok(open.length >= 2, "first scene has a real choice");
    const [x, y] = open;
    await h.rpc(a, "dg_choose", id, x.id);
    let m = await match();
    assert.equal(m.state.scene, "gate");
    assert.deepEqual(Object.keys(m.state.voted), [a]);
    assert.ok(!JSON.stringify(m.state).includes(`"choice"`));
    await h.as(b, async () => { await assert.rejects(db.query(`select * from public.dg_votes`), /permission denied/); });
    await h.rpc(b, "dg_choose", id, y.id);
    m = await match();
    assert.notEqual(m.state.scene, "gate");
    assert.ok(m.state.last.tie, "tie recorded");
    assert.notEqual(m.state.last.tie.ra, m.state.last.tie.rb);
    assert.equal((await q(`select count(*)::int n from public.dg_votes where match_id = $1`, [id]))[0].n, 0);
  });

  it("rejects bad and locked choices", async () => {
    await start();
    await rejects(h.rpc(a, "dg_choose", id, "nonsense"), /bad_choice/);
    // find any locked choice by walking until one exists
    for (let i = 0; i < 40; i++) {
      const { m, sc } = await sceneOf();
      if (m.state.phase !== "play") break;
      const locked = sc.choices.find((c) => c.need && c.need.class && !Object.values(m.state.cls).includes(c.need.class));
      if (locked) { await rejects(h.rpc(a, "dg_choose", id, locked.id), /locked/); return; }
      const open = sc.choices.filter((c) => !c.need);
      const c = open[0];
      if (sc.mode === "lead") await h.rpc(m.state.lead, "dg_choose", id, c.id);
      else { await h.rpc(a, "dg_choose", id, c.id); await h.rpc(b, "dg_choose", id, c.id); }
    }
    assert.fail("never met a locked choice");
  });

  it("lead scenes only listen to the leader, who then changes", async () => {
    await start("marrow-ship", "mage", "rogue");
    const walk = async (n) => {
      for (let i = 0; i < n; i++) {
        const { m, sc } = await sceneOf();
        const c = sc.choices.filter((x) => !x.need)[0];
        if (sc.mode === "lead" && sc.choices.filter((x) => !x.need).length > 1) return { m, c };
        const open = sc.choices.filter((x) => !x.need);
        if (sc.mode === "lead" || (open.length === 1 && sc.choices.length === 1 && !c.check)) await h.rpc(m.state.lead, "dg_choose", id, c.id);
        else { await h.rpc(a, "dg_choose", id, c.id); await h.rpc(b, "dg_choose", id, c.id); }
      }
    };
    const found = await walk(10);
    assert.ok(found, "found a lead scene");
    const other = found.m.state.lead === a ? b : a;
    await rejects(h.rpc(other, "dg_choose", id, found.c.id), /not_your_call/);
    await h.rpc(found.m.state.lead, "dg_choose", id, found.c.id);
    assert.equal((await match()).state.lead, other);
  });

  it("every story can be played to an ending at random, endings are saved", async () => {
    for (const f of files) {
      const st = JSON.parse(readFileSync(new URL(f, dir), "utf8"));
      const seen = new Set();
      for (let run = 0; run < 12; run++) {
        await start(st.key, ["knight", "rogue", "mage", "bard"][run % 4], ["bard", "mage", "rogue", "knight"][run % 4]);
        let steps = 0;
        for (; steps < 120; steps++) {
          const { m, sc } = await sceneOf();
          if (m.state.phase === "done") break;
          const avail = sc.choices.filter((c) => {
            const n = c.need;
            if (!n) return true;
            if (n.class) return Object.values(m.state.cls).includes(n.class);
            if (n.item) return m.state.items.includes(n.item);
            if (n.flag) return m.state.flags.includes(n.flag);
            return true;
          });
          const pick = () => avail[Math.floor(Math.random() * avail.length)].id;
          if (sc.mode === "lead" && avail.length > 1) await h.rpc(m.state.lead, "dg_choose", id, pick());
          else if (avail.length === 1 && !avail[0].check) await h.rpc(a, "dg_choose", id, avail[0].id);
          else { await h.rpc(a, "dg_choose", id, pick()); await h.rpc(b, "dg_choose", id, pick()); }
        }
        const m = await match();
        assert.equal(m.state.phase, "done", `${st.key} finished`);
        assert.equal(m.status, "finished");
        assert.ok(st.scenes[m.state.ending].end);
        assert.ok(m.state.xp, "xp granted");
        seen.add(m.state.ending);
        await rejects(h.rpc(a, "dg_choose", id, "x"), /game_over/);
      }
      const saved = await q(`select ending from public.dg_endings where story = $1`, [st.key]);
      assert.equal(saved.length, seen.size);
    }
  });

  it("endings are visible to room members only; votes and tables are locked", async () => {
    const stranger = await (async () => {
      await q(`alter table auth.users disable trigger on_auth_user_created`);
      const r = await q(`insert into auth.users (id, email) values (gen_random_uuid(), 's@t.dev') returning id`);
      await q(`insert into public.profiles (id, display_name) values ($1, 'S')`, [r[0].id]);
      await q(`alter table auth.users enable trigger on_auth_user_created`);
      return r[0].id;
    })();
    await h.as(a, async () => {
      assert.ok((await db.query(`select * from public.dg_endings`)).rows.length > 0);
      assert.ok((await db.query(`select * from public.dg_stories`)).rows.length >= 3);
      await assert.rejects(db.query(`select * from public.dg_votes`));
      await assert.rejects(db.query(`insert into public.dg_endings (room_id, story, ending, kind, title) select room_id, 'x', 'y', 'good', 'z' from public.dg_endings limit 1`));
    });
    await h.as(stranger, async () => {
      assert.equal((await db.query(`select * from public.dg_endings`)).rows.length, 0);
    });
    await h.as(a, async () => { await assert.rejects(db.query(`select public.dg_resolve('{}'::jsonb,'{}'::jsonb,'{}'::jsonb)`)); });
  });
});
