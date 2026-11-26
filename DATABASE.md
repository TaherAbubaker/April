# April — Database
Migrations in `supabase/migrations/` (apply in order). UUID PKs, timestamptz, RLS on every table.

## 0001_identity_and_rooms
profiles (is_owner unique), user_settings, shared_rooms, room_members (one room per user, max 2), room_progression (generated level), furniture_catalog, room_unlocks, room_furniture, invitations (hashed).
Functions: handle_new_user (trigger, invite gate), create_invitation (owner), check_invitation / needs_owner_setup (anon-callable pre-checks), seed_starter_room, RLS helpers (security definer, pinned search_path).
Tested against Postgres (PGlite) with 47 checks: owner/guest signup, invite reuse/expiry/normalisation, room-full, RLS isolation for a stranger, no self-promotion, no XP writes, unlocked-only furniture, level curve.

## 0002_explicit_grants
Table privileges for `authenticated` (newer Supabase projects do not auto-grant), anon revoked, column-scoped updates.

## 0003_shared_world
`room_actors` (people + cat), `furniture_catalog.seats`, triggers that add an actor per member and a cat per room, and RPCs `world_now/move/sit/stand/emote/pet_cat/cat_step`. Clients have select only; all writes go through the RPCs.

## 0004_chat
`messages` (select-only for members; written via `chat_send`: trims, 1-2000 chars, idempotent by `client_id`, 20 per 10 s flood guard), `room_members.chat_read_at` (changed only by `chat_mark_read`; visible to both for "Seen"), `chat_unread()`. `messages` and `room_members` are in the Realtime publication.

## 0005_cat_lucky
Renames the cat to Lucky (existing rooms and new ones).

## 0006_requests
`requests` (select-only for members; written via `request_send` / `request_respond` / `request_cancel`). Kinds: `nudge` (2 min, 1 per 20 s) and `game_invite` (10 min, payload `{game}`, a new invite replaces the old). Only the other person can answer; expiry is checked by the server on answer and by clients for display. In the Realtime publication.

## 0007_room_life
`shared_rooms.lamp_on`, `fern_watered_at`, `fern_waterings` (changed only via `room_set_lamp(on)` and `room_water_fern()`, which allows one watering per 20 minutes). Catalog interactions `lamp` (floor_lamp) and `plant` (plant_fern). `shared_rooms` is in the Realtime publication.

## 0008_lucky_and_jukebox
Catalog: `jukebox` interaction and `cat_bed` item (seeded into every room). `cat_accessories` (key, name, `min_room_level`; read-only for members): red collar 1, pink bow 2, blue bandana 3, party hat 4, flower crown 5, little crown 6. `shared_rooms.cat_accessory` changed only via `room_set_cat_accessory(key)` (checks the room level; empty string removes it). `world_cat_play()` needs you next to Lucky. Cat activity `groom` added; `world_cat_step` now also picks the bed for sleeping.

## 0009_home_growth
**Home XP**: `xp_daily` (internal ledger, no client access) + `grant_home_xp(room, source, amount, daily_cap)` (not callable by clients). Sources: chat +2/message (cap 30/day, trigger on `messages`), fern +15 (cap 30, trigger on `shared_rooms`), Lucky +5 per pet/play (cap 30, inside `world_pet_cat` / `world_cat_play`). At most ~90 XP a day from Home; the daily cap is the anti-farming rule and the numbers are meant to be tuned.
**Jukebox**: `jukebox_tracks` (key, title, file, `min_room_level`, sort; read-only) and `shared_rooms.jukebox_track/_playing/_pos/_at/_by`, changed only via `room_jukebox_set(track, playing, pos, if_track)`; locked tracks are refused (`track_locked`). `if_track` makes simultaneous "song ended" calls advance only once. Rename songs with `update public.jukebox_tracks set title = '...' where key = 'song_2'`.
**Lucky**: three more `cat_accessories` (scarf 7, headphones 8, halo 9).
The couch and fern growth are not in the database: they are derived from the room level (`src/features/room/growth.ts`).

## 0010_arcade_uno
`game_matches` (public state, readable by room members), `game_hands` (RLS: you see only your own cards), `game_secrets` (deck/discard, no client access). Clients only call RPCs: `game_accept_invite(request)` creates the match, `uno_play(match, card, colour, uno)`, `uno_draw`, `uno_pass`, `uno_catch`, `uno_call`, `uno_resign`, `game_scoreboard()`. House rules: any draw card stacks on any draw card, +4 is played freely and picks the colour, draw one card when you can't play (play it or pass), two-player reverse = skip, UNO call/catch. Every finished game = 1 point to the winner. XP: win +30 (cap 90/day), played +10 (cap 40/day) via `grant_home_xp`. Tests: `supabase/tests/uno.test.mjs`.

## 0011_arcade_world
The Arcade is a second room in the same shared world. `room_actors.area` and `room_furniture.area` are 'home' or 'arcade'; Lucky only lives at Home. `world_enter(area)` is the door (it only moves you if you are not already there, so a reload keeps your spot); `world_sit` only seats you on furniture in your own area. Seven new catalog items (card table, lounge couch, UNO cabinet, door, scoreboard, neon sign, rug) are seeded per room by `seed_arcade_room`. New interactions: `door`, `uno`, `scores`. `uno_finish` now records the XP a game paid in `state.xp` (win +30 up to 150/day, played +10 up to 50/day). Tests: `supabase/tests/arcade-world.test.mjs`.

## Planned
Chat, games/match results, progression/achievements/rivalry, interactions, studio, memories — added per milestone.

## 0012_nightly_xp
Game XP is per player per night, not per game. `shared_rooms.tz` (default Asia/Hebron) sets the room's clock; a night runs 04:00 to 04:00 (`room_night(room)`). `game_night_xp(room, user, night, amount)` holds each player's total; `grant_game_xp(room, user, amount)` clamps to the 100 XP allowance and adds the XP to `room_progression`, returning `{got, night, cap}`. `game_night_status()` returns tonight's totals for both players (the Recent panel). `uno_finish` now gives the winner 28 (+8 played, +20 win) and the loser 8, stored per user in `game_matches.state.xp`. Home sources (chat, fern, Lucky) still use `grant_home_xp` and their own daily caps.

## 0013_lamplight
A quiet question night. Tables `lamp_decks` (size per deck: small, midnight, either = 30 each), `lamp_nights` (one active per room), `lamp_rounds` (deck + card index; the wording lives in `src/features/lamplight/cards.ts`), `lamp_answers`, `lamp_stamps` (same/more/laugh/heart), `lamp_seen` (a card is dealt once per couple until the deck runs out). No client grants: everything goes through `lamp_start`, `lamp_deal`, `lamp_seal`, `lamp_skip`, `lamp_stamp`, `lamp_keep`, `lamp_end`, `lamp_state`, `lamp_overview`, `lamp_jar`. A partner's answer is only included by `lamp_state` once both have sealed. `lamp_end` gives each player +30 once if at least 3 cards were read together (inside their nightly allowance). New cards go at the end of a deck, plus a migration bumping `lamp_decks.size`.

## 0014_word_games
Meet in the Middle and Real or Rumor. Tables `mim_games`, `mim_words`, `ror_games`, `ror_rounds`; no client grants, RPC only. Meet in the Middle: `mim_start` (resume or start), `mim_submit` (sealed word, case and punctuation ignored when matching; a match ends the game with +12 XP each, eight rounds without one ends it), `mim_end`, `mim_state` (the other player's word only appears once a round is complete). Real or Rumor: `ror_start`, `ror_tell(game, story, is_true)` (the starter tells first, then you alternate), `ror_guess(round, 'real'|'rumor')`, `ror_keep` (true, revealed stories only; for Memories later), `ror_end` (at least four guessed stories gives +12 XP each, once), `ror_state` (a story's truth is only returned to its teller until it is guessed). `mini_overview()` feeds the Arcade posters and the Recent card.

## 0015_xo
XO on the same match machinery as UNO. `game_matches.game` now allows 'xo'. `game_accept_invite` dispatches on the invite's `payload.game` ('uno' or 'xo'). `xo_create_match` (X always moves first, chosen at random), `xo_play(match, cell 0..8)` (server checks turn, range and empty square; detects the winning line or a draw), `xo_resign`, `xo_finish` (winner 28 XP, loser 8; a draw is +8 each and no scoreboard point), all inside the nightly allowance via `grant_game_xp`. Public state: `{ board, marks, lines, last, xp }`. Wins count on the shared scoreboard like UNO.
