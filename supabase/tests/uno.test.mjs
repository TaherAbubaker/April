import assert from "node:assert/strict";
import { before, describe, it } from "node:test";
import { createDb, helpers } from "./harness.mjs";

const rejects = (p, match) => assert.rejects(p, (e) => { assert.match(String(e.message), match); return true; });

describe("Arcade: UNO (0010)", () => {
  let db, h, a, b, room;

  const newMatch = async (from = a, to = b) => {
    await h.rpc(from, "request_send", "game_invite", { game: "uno" });
    const req = (await db.query(`select id from public.requests where status = 'pending' and kind = 'game_invite' order by created_at desc limit 1`)).rows[0].id;
    return h.rpc(to, "game_accept_invite", req);
  };
  // Set up an exact situation: whose turn, the top card and colour, each hand, and the next cards in the draw pile.
  const setup = async (id, { turn, top = "r5", color = top[0], pending = 0, handA, handB, deck }) => {
    const m = (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
    const counts = { [m.player_a]: handA.length, [m.player_b]: handB.length };
    await db.query(`update public.game_matches set turn = $2, state = $3 where id = $1`, [
      id, turn, JSON.stringify({ top, color, pending, drew: false, catchable: null, counts, last: { kind: "start" } }),
    ]);
    await db.query(`update public.game_hands set cards = $2 where match_id = $1 and user_id = $3`, [id, handA, m.player_a]);
    await db.query(`update public.game_hands set cards = $2 where match_id = $1 and user_id = $3`, [id, handB, m.player_b]);
    await db.query(`update public.game_secrets set deck = $2, discard = $3, drew_card = null where match_id = $1`, [id, deck ?? ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8"], [top]]);
  };
  const match = async (id) => (await db.query(`select * from public.game_matches where id = $1`, [id])).rows[0];
  const hand = async (id, uid) => (await db.query(`select cards from public.game_hands where match_id = $1 and user_id = $2`, [id, uid])).rows[0].cards;

  before(async () => {
    db = await createDb();
    h = helpers(db);
    a = await h.signup("a@t.dev", "Taher");
    b = await h.signup("b@t.dev", "Dua", await h.rpc(a, "create_invitation"));
    room = (await db.query(`select id from public.shared_rooms`)).rows[0].id;
  });

  it("accepting an invite deals seven cards each and starts on a number card", async () => {
    const id = await newMatch();
    const m = await match(id);
    assert.equal(m.status, "active");
    assert.ok([a, b].includes(m.turn));
    assert.equal(m.state.counts[a], 7);
    assert.equal(m.state.counts[b], 7);
    assert.match(m.state.top, /^[rygb][0-9]$/);
    assert.equal((await hand(id, a)).length, 7);
    const deck = (await db.query(`select array_length(deck,1) n from public.game_secrets where match_id = $1`, [id])).rows[0].n;
    assert.equal(deck, 108 - 14 - 1);
  });

  it("you can see your own cards but never the other player's, or the draw pile", async () => {
    const id = (await db.query(`select id from public.game_matches where status = 'active'`)).rows[0].id;
    const mine = await h.as(a, async () => (await db.query(`select user_id from public.game_hands where match_id = $1`, [id])).rows);
    assert.deepEqual(mine.map((r) => r.user_id), [a]);
    await rejects(h.as(a, () => db.query(`select * from public.game_secrets`)), /permission denied/);
    const visible = await h.as(b, async () => (await db.query(`select id from public.game_matches`)).rows);
    assert.equal(visible.length, 1);
  });

  it("clients cannot write matches or hands directly", async () => {
    await rejects(h.as(a, () => db.query(`update public.game_matches set winner = '${a}'`)), /permission denied/);
    await rejects(h.as(a, () => db.query(`update public.game_hands set cards = '{w}'`)), /permission denied/);
  });

  it("only the person whose turn it is can play, and only cards they hold that fit", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["r2", "g7", "b9"], handB: ["y1", "y2"] });
    await rejects(h.rpc(b, "uno_play", id, "y1"), /not_your_turn/);
    await rejects(h.rpc(a, "uno_play", id, "y1"), /not_in_hand/);
    await rejects(h.rpc(a, "uno_play", id, "g7"), /cannot_play/);
    await h.rpc(a, "uno_play", id, "r2"); // same colour
    const m = await match(id);
    assert.equal(m.turn, b);
    assert.equal(m.state.top, "r2");
    assert.deepEqual(await hand(id, a), ["g7", "b9"]);
  });

  it("matching the number works across colours", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["g5", "b9"], handB: ["y1", "y2"] });
    await h.rpc(a, "uno_play", id, "g5");
    assert.equal((await match(id)).state.color, "g");
  });

  it("skip and reverse give you another go with two players", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["rs", "rv", "b9"], handB: ["y1", "y2"] });
    await h.rpc(a, "uno_play", id, "rs");
    assert.equal((await match(id)).turn, a);
    await h.rpc(a, "uno_play", id, "rv");
    assert.equal((await match(id)).turn, a);
  });

  it("wild cards need a colour, and you choose it", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["w", "b9"], handB: ["y1", "y2"] });
    await rejects(h.rpc(a, "uno_play", id, "w"), /pick_a_colour/);
    await h.rpc(a, "uno_play", id, "w", "y");
    const m = await match(id);
    assert.equal(m.state.color, "y");
    assert.equal(m.turn, b);
    await h.rpc(b, "uno_play", id, "y1"); // the new colour is what counts now
  });

  it("any draw card stacks on any draw card, and the penalty adds up", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["rd", "b9", "b8"], handB: ["gd", "f", "y2"], deck: ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "y9", "y8", "y7"] });
    await h.rpc(a, "uno_play", id, "rd");
    assert.equal((await match(id)).state.pending, 2);
    await rejects(h.rpc(b, "uno_play", id, "y2"), /cannot_play/); // a normal card can't answer a penalty
    await h.rpc(b, "uno_play", id, "f", "g"); // a wild four on a draw two, colour chosen
    let m = await match(id);
    assert.equal(m.state.pending, 6);
    assert.equal(m.state.color, "g");
    assert.equal(m.turn, a);
    await h.rpc(a, "uno_draw", id); // can't stack, so take all six
    m = await match(id);
    assert.equal(m.state.pending, 0);
    assert.equal(m.turn, b);
    assert.equal((await hand(id, a)).length, 2 + 6);
  });

  it("drawing takes one card; if it fits you may play it or pass, if not the turn moves on", async () => {
    const id = await newMatch();
    // the next card off the pile (the last in the list) is b4, which fits a blue top card
    await setup(id, { turn: a, top: "b2", handA: ["r9"], handB: ["y1", "y2"], deck: ["g1", "b4"] });
    await h.rpc(a, "uno_draw", id);
    let m = await match(id);
    assert.equal(m.turn, a);
    assert.equal(m.state.drew, true);
    await rejects(h.rpc(a, "uno_draw", id), /already_drew/);
    await rejects(h.rpc(a, "uno_play", id, "r9"), /only_drawn_card/);
    await h.rpc(a, "uno_pass", id);
    assert.equal((await match(id)).turn, b);

    // now an unplayable draw: the next card is g1 on a blue top
    await setup(id, { turn: a, top: "b2", handA: ["r9"], handB: ["y1", "y2"], deck: ["b4", "g1"] });
    await h.rpc(a, "uno_draw", id);
    m = await match(id);
    assert.equal(m.turn, b);
    assert.equal(m.state.drew, false);
    await rejects(h.rpc(b, "uno_pass", id), /draw_first/);
  });

  it("playing the drawn card works", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "b2", handA: ["r9"], handB: ["y1", "y2"], deck: ["g1", "b4"] });
    await h.rpc(a, "uno_draw", id);
    await h.rpc(a, "uno_play", id, "b4");
    const m = await match(id);
    assert.equal(m.turn, b);
    assert.equal(m.state.top, "b4");
  });

  it("forgetting to say UNO can be caught, and saying it protects you", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["r2", "r3"], handB: ["y1", "y2"], deck: ["b1", "b2", "b3"] });
    await h.rpc(a, "uno_play", id, "r2", null, false);
    assert.equal((await match(id)).state.catchable, a);
    await rejects(h.rpc(a, "uno_catch", id), /nothing_to_catch/); // you can't catch yourself
    await h.rpc(b, "uno_catch", id);
    const m = await match(id);
    assert.equal(m.state.catchable, null);
    assert.equal((await hand(id, a)).length, 3); // one card plus two penalty cards
    assert.equal(m.state.counts[a], 3);
    await rejects(h.rpc(b, "uno_catch", id), /nothing_to_catch/);

    await setup(id, { turn: a, top: "r5", handA: ["r2", "r3"], handB: ["y1", "y2"] });
    await h.rpc(a, "uno_play", id, "r2", null, true);
    assert.equal((await match(id)).state.catchable, null);
  });

  it("you can still say UNO after playing, until you're caught", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["r2", "r3"], handB: ["y1", "y2"], deck: ["b1", "b2", "b3"] });
    await h.rpc(a, "uno_play", id, "r2", null, false);
    await h.rpc(a, "uno_call", id); // quick: safe
    assert.equal((await match(id)).state.catchable, null);
    await rejects(h.rpc(b, "uno_catch", id), /nothing_to_catch/);

    await setup(id, { turn: a, top: "r5", handA: ["r2", "r3"], handB: ["y1", "y2"], deck: ["b1", "b2", "b3"] });
    await h.rpc(a, "uno_play", id, "r2", null, false);
    await h.rpc(b, "uno_catch", id); // caught first
    await h.rpc(a, "uno_call", id); // too late, and harmless
    assert.equal((await hand(id, a)).length, 3);
  });

  it("the catch window closes when the other player acts", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["r2", "r3"], handB: ["r1", "y2", "y3"] });
    await h.rpc(a, "uno_play", id, "r2", null, false);
    await h.rpc(b, "uno_play", id, "r1");
    assert.equal((await match(id)).state.catchable, null);
  });

  it("each player has their own nightly XP allowance of 100", async () => {
    const room = (await db.query(`select room_id from public.room_members limit 1`)).rows[0].room_id;
    const g = async (u, n) => (await db.query(`select public.grant_game_xp($1,$2,$3) as r`, [room, u, n])).rows[0].r;
    const before = (await db.query(`select xp from public.room_progression`)).rows[0].xp;
    const t0 = (await g(a, 0)).night;
    assert.deepEqual(await g(a, 90), { got: Math.min(90, 100 - t0), night: Math.min(100, t0 + 90), cap: 100 });
    const r = await g(a, 50);
    assert.equal(r.night, 100);
    assert.equal((await g(a, 10)).got, 0);
    const other = await g(b, 8);
    assert.equal(other.got, Math.min(8, 100 - (other.night - other.got)));
    assert.ok((await db.query(`select xp from public.room_progression`)).rows[0].xp > before);
  });

  it("a night runs 04:00 to 04:00 in the room's time zone", async () => {
    const room = (await db.query(`select room_id from public.room_members limit 1`)).rows[0].room_id;
    const tz = (await db.query(`select tz from public.shared_rooms where id=$1`, [room])).rows[0].tz;
    assert.equal(tz, "Asia/Hebron");
    const n = (await db.query(`select public.room_night($1) as n, ((now() at time zone $2) - interval '4 hours')::date as e`, [room, tz])).rows[0];
    assert.equal(String(n.n), String(n.e));
  });

  it("emptying your hand wins, scores one point and earns XP; the game then closes", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["r2"], handB: ["y1", "y2"] });
    await db.query(`delete from public.game_night_xp`);
    const xpBefore = (await db.query(`select xp from public.room_progression`)).rows[0].xp;
    await h.rpc(a, "uno_play", id, "r2", null, true);
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, a);
    assert.ok(m.finished_at);
    assert.equal(m.state.xp[a].got, 28);
    assert.equal(m.state.xp[b].got, 8);
    assert.equal((await db.query(`select xp from public.room_progression`)).rows[0].xp, xpBefore + 36);
    const st = await h.rpc(a, "game_night_status");
    assert.equal(st.totals[a], 28);
    assert.equal(st.totals[b], 8);
    assert.equal(st.cap, 100);
    await rejects(h.rpc(b, "uno_draw", id), /game_over/);
    const board = await h.rpc(b, "game_scoreboard");
    assert.equal(board.wins[a], 1);
    assert.equal(board.recent.length, 1);
    assert.equal(board.streak.who, a);
    assert.equal(board.active, null);
  });

  it("winning on a draw card ends the game without the other player drawing", async () => {
    const id = await newMatch();
    await setup(id, { turn: b, top: "r5", handA: ["y1", "y2"], handB: ["rd"] });
    await h.rpc(b, "uno_play", id, "rd");
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal((await hand(id, a)).length, 2);
    const board = await h.rpc(a, "game_scoreboard");
    assert.equal(board.wins[b], 1);
    assert.equal(board.wins[a], 1);
    assert.equal(board.streak.n, 1);
  });

  it("giving up hands the point to the other player", async () => {
    const id = await newMatch();
    await h.rpc(a, "uno_resign", id);
    const m = await match(id);
    assert.equal(m.status, "finished");
    assert.equal(m.winner, b);
    const board = await h.rpc(a, "game_scoreboard");
    assert.equal(board.wins[b], 2);
    assert.equal(board.streak.who, b);
    assert.equal(board.streak.n, 2);
  });

  it("the draw pile reshuffles the discards when it runs out", async () => {
    const id = await newMatch();
    await setup(id, { turn: a, top: "r5", handA: ["g9"], handB: ["y1", "y2"], deck: ["b1"] });
    await db.query(`update public.game_secrets set discard = array['y3','y4','y5','y6','r5'] where match_id = $1`, [id]);
    await h.rpc(a, "uno_draw", id); // takes b1, and it can't be played on r5
    await setup(id, { turn: a, top: "r5", handA: ["g9"], handB: ["y1", "y2"], deck: [] });
    await db.query(`update public.game_secrets set discard = array['y3','y4','y5','y6','r5'] where match_id = $1`, [id]);
    await h.rpc(a, "uno_draw", id);
    assert.equal((await hand(id, a)).length, 2);
    const s = (await db.query(`select deck, discard from public.game_secrets where match_id = $1`, [id])).rows[0];
    assert.deepEqual(s.discard, ["r5"]);
    assert.equal(s.deck.length, 3);
  });

  it("starting a new game abandons the old one, and stale or foreign invites are refused", async () => {
    const first = await newMatch();
    const second = await newMatch();
    assert.equal((await match(first)).status, "abandoned");
    assert.equal((await match(second)).status, "active");
    await rejects(h.rpc(a, "uno_play", first, "r1"), /game_over/);

    await h.rpc(a, "request_send", "game_invite", { game: "uno" });
    const req = (await db.query(`select id from public.requests where status = 'pending' order by created_at desc limit 1`)).rows[0].id;
    await rejects(h.rpc(a, "game_accept_invite", req), /request_closed/); // you can't accept your own invite
    await db.query(`update public.requests set expires_at = now() - interval '1 second' where id = $1`, [req]);
    await rejects(h.rpc(b, "game_accept_invite", req), /request_closed/);
    await h.rpc(a, "request_send", "game_invite", { game: "chess" });
    const other = (await db.query(`select id from public.requests where status = 'pending' order by created_at desc limit 1`)).rows[0].id;
    await rejects(h.rpc(b, "game_accept_invite", other), /unknown_game/);
  });
});
