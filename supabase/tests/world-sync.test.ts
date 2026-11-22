/**
 * Two WorldClients (Taher's phone and Dua's phone) against the REAL world_* database rules.
 * A hub plays Realtime's role: after every write it pushes changed rows to every connected client.
 * Verifies the thing that matters: what one person does becomes visible, identically, to the other.
 */
import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";
import { WorldClient, type TransportHandlers, type WorldTransport } from "../../src/features/room/world/world-client.ts";
import { positionAt, visibleActivity } from "../../src/features/room/world/motion.ts";
import type { ActorRow } from "../../src/features/room/world/types.ts";

class Hub {
  handlers = new Set<TransportHandlers>();
  lastSeen = new Date(0).toISOString();
  muted = new Set<TransportHandlers>();
  db: any;
  h: any;
  constructor(db: any, h: any) {
    this.db = db;
    this.h = h;
  }

  async fan() {
    const { rows } = await this.db.query(`select * from public.room_actors where updated_at > $1 order by updated_at`, [this.lastSeen]);
    for (const r of rows as any[]) {
      const row = JSON.parse(JSON.stringify(r)) as ActorRow;
      this.lastSeen = new Date(Math.max(Date.parse(this.lastSeen), Date.parse(r.updated_at))).toISOString();
      for (const h of this.handlers) if (!this.muted.has(h)) h.onChange(row, "UPDATE");
    }
  }

  transport(uid: string): WorldTransport {
    let mine: TransportHandlers | null = null;
    return {
      fetchActors: async () => JSON.parse(JSON.stringify(await this.h.actors(uid))),
      serverNow: async () => Date.now(),
      rpc: async (name, args) => {
        const names = Object.keys(args ?? {});
        const out = await this.h.rpc(uid, name, ...names.map((n) => args![n]));
        await this.fan();
        return out;
      },
      subscribe: (hd) => {
        mine = hd;
        this.handlers.add(hd);
        hd.onStatus("live");
        return () => { this.handlers.delete(hd); };
      },
    };
  }
}

describe("two devices, one world", () => {
  let db: any, h: any, owner: string, guest: string, hub: Hub, taher: WorldClient, dua: WorldClient, sofaId: string;
  const opts = (selfUserId: string) => ({ selfUserId, timers: false });
  const settle = async () => { await taher.resync(); await dua.resync(); };
  const same = () => {
    const strip = (c: WorldClient) => c.actors().map((a) => ({ ...a }));
    assert.deepEqual(strip(taher), strip(dua), "both devices hold identical world state");
  };

  before(async () => {
    db = await createDb();
    h = helpers(db);
    owner = await h.signup("o@t.dev", "Taher");
    guest = await h.signup("g@t.dev", "Dua", await h.rpc(owner, "create_invitation"));
    sofaId = (await db.query(`select id from public.room_furniture where item_key='sofa'`)).rows[0].id;
    hub = new Hub(db, h);
    taher = new WorldClient(hub.transport(owner), opts(owner));
    dua = new WorldClient(hub.transport(guest), opts(guest));
    await Promise.all([taher.start(), dua.start()]);
  });

  it("both start with the same three characters", () => {
    assert.equal(taher.actors().length, 3);
    same();
  });

  it("when I walk, she sees me walk to the same place at the same time", async () => {
    await taher.move(80, 150);
    const mineOnMyPhone = taher.me()!;
    const meOnHerPhone = dua.actors().find((a) => a.userId === owner)!;
    assert.equal(meOnHerPhone.x, 80);
    assert.ok(meOnHerPhone.walkMs > 1000);
    const t = meOnHerPhone.walkStartedAt + meOnHerPhone.walkMs / 2;
    assert.deepEqual(positionAt(mineOnMyPhone, t), positionAt(meOnHerPhone, t));
    same();
  });

  it("when I sit on the sofa, she sees me sitting there, and can't take my seat", async () => {
    await taher.sit(`${sofaId}:0`);
    const seenByDua = dua.actors().find((a) => a.userId === owner)!;
    assert.equal(seenByDua.seatId, `${sofaId}:0`);
    assert.equal(visibleActivity(seenByDua, seenByDua.walkStartedAt + seenByDua.walkMs + 10), "sit");
    await assert.rejects(dua.sit(`${sofaId}:0`), (e: any) => e.code === "seat_taken");
    assert.equal(dua.pickSeat(sofaId, 118, [{ dx: -10, dy: -11, face: "right" }, { dx: 10, dy: -11, face: "left" }]), `${sofaId}:1`);
    await dua.sit(`${sofaId}:1`);
    same();
    assert.equal(taher.occupiedSeats().size, 2);
  });

  it("emotes are visible on the other device and expire by themselves", async () => {
    await taher.stand();
    await taher.emote("wave");
    const w = dua.actors().find((a) => a.userId === owner)!;
    assert.equal(w.activity, "wave");
    assert.equal(visibleActivity(w, w.activityUntil! - 100), "wave");
    assert.equal(visibleActivity(w, w.activityUntil! + 100), "idle");
    same();
  });

  it("the cat is one cat: both devices see the same behaviour, whoever triggered it", async () => {
    await db.exec(`update public.room_actors set updated_at = now() - interval '1 minute', activity_until = null where kind='cat'`);
    await taher.resync(); await dua.resync();
    await (dua as any).transport.rpc("world_cat_step");
    await settle();
    same();
    assert.equal(taher.cat()!.seq, dua.cat()!.seq);
  });

  it("a device that missed realtime events catches up on its next sync", async () => {
    hub.muted.add([...hub.handlers][1]); // Dua's connection silently drops events
    await taher.move(200, 140);
    const stale = dua.actors().find((a) => a.userId === owner)!;
    assert.notEqual(stale.x, 200, "Dua missed the event");
    await dua.resync();
    assert.equal(dua.actors().find((a) => a.userId === owner)!.x, 200, "…and recovers on resync");
    same();
  });

  it("out-of-order and duplicate events never move the world backwards", async () => {
    const newest = taher.actors().find((a) => a.userId === owner)!;
    const rows = (await h.actors(owner)).filter((r: any) => r.user_id === owner);
    const stale = { ...JSON.parse(JSON.stringify(rows[0])), x: 12, seq: Number(rows[0].seq) - 1 };
    taher.applyChange(stale, "UPDATE");
    taher.applyChange(JSON.parse(JSON.stringify(rows[0])), "UPDATE");
    assert.equal(taher.actors().find((a) => a.userId === owner)!.x, newest.x);
  });

  it("errors from the database surface as typed, explainable failures", async () => {
    await db.exec(`update public.room_actors set x=20, y=170, from_x=20, from_y=170, walk_ms=0 where kind='cat'`);
    await db.exec(`update public.room_actors set x=250, y=140, from_x=250, from_y=140, walk_ms=0 where user_id='${owner}'`);
    await assert.rejects(taher.petCat(), (e: any) => e.code === "too_far");
    await assert.rejects(taher.sit("nonsense"), (e: any) => e.code === "no_such_seat");
  });
});
