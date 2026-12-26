import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("The Long Road (0055)", () => {
  let db, h, a, b, id;
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const match = async () => (await q(`select * from public.game_matches where id = $1`, [id]))[0];
  const fresh = async (mode) => {
    await q(`update public.game_matches set status = 'finished' where status = 'active'`);
    await h.rpc(a, "request_send", "game_invite", { game: "lr", mode });
    const req = (await q(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`))[0].id;
    id = await h.rpc(b, "game_accept_invite", req);
    return match();
  };
  const start = async (mode, ca = "knight", cb = "mage") => {
    await fresh(mode);
    await h.rpc(a, "lr_class", id, ca);
    await h.rpc(b, "lr_class", id, cb);
    return match();
  };

  const step = async (me, s) => {
    const p = s.players[me];
    if (s.phase === "roll") return h.rpc(me, "lr_roll", id);
    if (s.pending.kind === "fight") return h.rpc(me, "lr_fight", id);
    return h.rpc(me, "lr_choose", id, s.pending.id === 0 && p.gold >= 4 ? 1 : 0).catch(() => h.rpc(me, "lr_choose", id, 1));
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
  });

  it("has a 40 tile road and counts 34 games", async () => {
    assert.equal((await q(`select length(public.lr_layout()) n`))[0].n, 40);
    assert.equal((await q(`select public.arcade_game_count() as n`))[0].n, 34);
  });

  it("takes the mode from the invite and needs two different classes", async () => {
    let m = await fresh("rival");
    assert.equal(m.state.mode, "rival");
    assert.equal(m.state.phase, "class");
    await h.rpc(a, "lr_class", id, "rogue");
    await rejects(h.rpc(b, "lr_class", id, "rogue"), /class_taken/);
    await rejects(h.rpc(b, "lr_class", id, "wizard"), /bad_class/);
    await h.rpc(b, "lr_class", id, "knight");
    m = await match();
    assert.equal(m.state.phase, "roll");
    assert.equal(m.turn, a);
    assert.equal(m.state.players[b].hp, 14);
    m = await fresh();
    assert.equal(m.state.mode, "coop");
  });

  it("only lets the hero whose turn it is act", async () => {
    await start("coop");
    await rejects(h.rpc(b, "lr_roll", id), /not_your_turn/);
    await rejects(h.rpc(a, "lr_fight", id), /bad_phase/);
    await rejects(h.rpc(a, "lr_use", id, "potion"), /no_card/);
    await h.rpc(a, "lr_roll", id);
    const m = await match();
    assert.ok(m.state.players[a].pos > 0);
  });

  it("hands over cards only in co-op and snares only in rival", async () => {
    await start("coop");
    await q(`update public.game_matches set state = jsonb_set(state, array['players', $2, 'cards'], '["snare","potion"]'::jsonb) where id = $1`, [id, a]);
    await rejects(h.rpc(a, "lr_use", id, "snare"), /no_card/);
    await h.rpc(a, "lr_give", id, "potion");
    let m = await match();
    assert.deepEqual(m.state.players[b].cards, ["potion"]);
    await start("rival");
    await q(`update public.game_matches set state = jsonb_set(state, array['players', $2, 'cards'], '["snare"]'::jsonb) where id = $1`, [id, a]);
    await h.rpc(a, "lr_use", id, "snare");
    m = await match();
    assert.equal(m.state.players[b].snare, true);
    await rejects(h.rpc(a, "lr_give", id, "snare"), /no_card/);
  });

  it("clears a gate boss and beats the Wyrm in co-op", async () => {
    await start("coop");
    await q(`update public.game_matches set state = jsonb_set(jsonb_set(state, array['players', $2, 'pos'], '39'), array['players', $2, 'gates'], '3'),
      turn = $2::uuid where id = $1`, [id, a]);
    let guard = 0;
    while ((await match()).status === "active" && guard++ < 400) {
      const m = await match();
      const me = m.turn;
      await q(`update public.game_matches set state = jsonb_set(jsonb_set(state, array['players', $2, 'hp'], '99'), array['players', $2, 'max'], '99') where id = $1`, [id, me]);
      await step(me, (await match()).state);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.state.ok, true);
    assert.ok(m.state.xp);
  });

  it("crowns the first rival to land two hits", async () => {
    await start("rival");
    await q(`update public.game_matches set state = jsonb_set(jsonb_set(state, array['players', $2, 'pos'], '39'), array['players', $2, 'gates'], '3'),
      turn = $2::uuid where id = $1`, [id, a]);
    let guard = 0;
    while ((await match()).status === "active" && guard++ < 600) {
      const m = await match();
      const me = m.turn;
      await q(`update public.game_matches set state = jsonb_set(jsonb_set(state, array['players', $2, 'hp'], '99'), array['players', $2, 'max'], '99') where id = $1`, [id, me]);
      await step(me, (await match()).state);
    }
    const m = await match();
    assert.equal(m.status, "finished");
    assert.equal(m.winner, a);
  });

  it("plays whole random journeys without breaking the rules", async () => {
    for (const mode of ["coop", "rival", "coop"]) {
      await start(mode, "ranger", "rogue");
      let guard = 0;
      while ((await match()).status === "active" && guard++ < 900) {
        const m = await match();
        const me = m.turn, s = m.state, p = s.players[me];
        assert.ok(p.hp >= 1 && p.hp <= p.max);
        assert.ok(p.pos >= 0 && p.pos <= 39);
        assert.ok(p.cards.length <= 3);
        if (s.phase === "roll") await h.rpc(me, "lr_roll", id);
        else if (s.pending.kind === "fight") {
          if (p.cards.includes("potion") && p.hp < 5) await h.rpc(me, "lr_use", id, "potion");
          else if (!s.pending.boss && p.hp <= s.pending.dmg && Math.random() < 0.5) await h.rpc(me, "lr_flee", id);
          else await h.rpc(me, "lr_fight", id);
        } else {
          try { await h.rpc(me, "lr_choose", id, Math.floor(Math.random() * 2)); }
          catch (e) { if (!/need_gold/.test(String(e.message))) throw e; await h.rpc(me, "lr_choose", id, p.gold >= 4 && s.pending.id === 0 ? 1 : 0).catch(() => h.rpc(me, "lr_choose", id, s.pending.id === 0 ? 0 : 1)); }
        }
      }
      assert.equal((await match()).status, "finished", `${mode} journey finished`);
    }
  });

  it("keeps the match table locked to direct writes", async () => {
    await start("coop");
    await rejects(h.as(a, () => db.query(`update public.game_matches set state = '{}' where id = $1`, [id])), /./);
  });
});
