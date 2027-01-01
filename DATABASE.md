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

## 0016_classics
Rock Paper Scissors, 4 in a Row and Dots and Boxes on the shared match machinery. `game_matches.game` allows 'rps', 'c4', 'dab'. `game_create_match` builds the opening state; `game_accept_invite` dispatches uno / xo / the rest (unknown games raise `unknown_game`). `game_resign(match)` works for xo/rps/c4/dab (the other player wins). Same XP as XO through `game_finish` (winner 28, loser 8, draw 8 each, inside the nightly allowance); wins count on the shared scoreboard, draws give no point.
- RPS: best of three (first to two round wins). `rps_pick(match, 'r'|'p'|'s')`; picks live in `rps_picks` (no client grants) and `state.locked` only shows who has picked. Draws replay the round; `state.rounds` keeps the revealed history.
- 4 in a Row: 7x6 board, `state.board` is 42 chars top row first; `c4_drop(match, col 0..6)` applies gravity, detects four in any direction (`state.lines`) or a full board draw.
- Dots and Boxes: 5x5 dots, 4x4 boxes. `state.edges` 40 chars (0-19 horizontal, 4 per row x 5 rows; 20-39 vertical, 5 per row x 4 rows) holding the mark of whoever drew each line; `state.boxes` 16 chars. `dab_line(match, edge 0..39)`: closing a box scores it and moves again; most boxes wins, 8-8 is a draw.

## 0017_sea_battle_guess
- **Giving up** (`game_resign`, `xo_resign`, `uno_resign` via `game_close`): the match becomes `abandoned` with no winner: no scoreboard point and no XP for either player.
- **Dots and Boxes** is now 6x6 boxes (84 lines); `state.n` carries the size, `dab_line` reads it, so an old 4x4 match still plays.
- **Sea Battle** (`sb`): `sb_ready(match, ships)` stores the fleet in `sb_fleets` (no client access, validated by `sb_fleet_ok`: 5-4-3-3-2, straight, no overlap); `sb_mine` returns your own; `sb_fire(match, cell)` alternates turns, `state.shots` per shooter ('.', 'm', 'h'), `state.sunk` per shooter; fleets revealed when it ends.
- **Guess the Person** (`gp`): 24 people (`gp_chars` traits mirror `src/features/guess/roster.ts`, kept in step by a test). `gp_pick` (secret in `gp_secrets`), `gp_mine`, `gp_ask(trait)` (server answers), `gp_ask_custom(text)` + `gp_answer(yes)`, `gp_guess(person)` (right wins, wrong loses). Same XP as XO.

## 0018_dominoes_blast_fingers
Adds `dom`, `bb`, `lf` to the `game_matches` game check. `dom_secrets(match_id, hands, yard)` holds Dominoes hands and the draw pile (no client grants). `server_time_ms()` lets clients line their clock up with the server. Dominoes: `dom_hand`, `dom_play(match, tile, side)`, `dom_draw`, `dom_pass`; a game blocks after two passes in a row and the lighter hand wins. Block Blast Battle: `bb_shapes`, `bb_piece`, `bb_place(match, slot, row, col)`, `bb_check` (time-up); 150 s, identical piece queue, 2+ lines send junk blocks to the other board. Light Fingers: `lf_grab` (server decides the lift moment; early grab loses the round), `lf_next`; first to 3. `game_create_match`, `game_accept_invite` and `game_resign` redefined. Quitting ends as abandoned with no loser.

## 0019_emote_bubbles
`room_actors` gained `bubble` and `bubble_until`. `world_bubble(p_emote)` (heart, smile, laugh, cry, angry, surprise, question, sleep) sets my own bubble for 4 seconds and bumps `seq`, so Realtime and polling deliver it like any other actor change. It does not change what the character is doing (works while sitting).

## 0020_avatar_looks
Data-only. Profiles still wearing the original default look are updated to the starting looks (Taher: curly dark hair, full beard and moustache, striped sweater; Dua: long curly brown hair, olive cardigan, flower necklace). Looks either of you already changed are untouched. `avatar_look_for(is_owner)` returns the same looks for future signups. `avatar_config` stays free-form jsonb; the allowed fields (hairStyle, hair, skin, shirt, beard, mustache, outfit, accessory) and the level unlocks live in `src/features/room/wardrobe.ts` and are enforced in the Settings wardrobe.

## 0021_calendar
`calendar_events(room_id, title, kind, on_date, at_time, yearly, note, remind_days, created_by)`; kinds: birthday, anniversary, date, event, reminder. Members can read (RLS) and it is in the Realtime publication; no client writes. `calendar_save(p_id, p_title, p_kind, p_date, p_time, p_yearly, p_note, p_remind)` creates (null id) or edits an event in my room, forcing birthdays and anniversaries to repeat yearly and clamping the reminder window to 0 to 30 days. `calendar_delete(p_id)`. Either of you can change or delete any event. Limit 500 events per room. All date maths (next occurrence, countdowns, "day N of us" from the earliest anniversary) is in `src/features/calendar/dates.ts`.

## 0022 Lamplight more
`lamp_decks.kind` ('write'|'pick'); decks someday/remember/sparks/know (write) and likely (pick, "Me"/"You" mirrored per viewer in the client); small/midnight/either grown to 50. `lamp_seal` now decides by deck kind.

## 0023 Progress
`progress_overview()` (read-only, room members): per-player game XP (sum of `game_night_xp`), wins/played/best streak, per-game record, last 25 finished matches, Lamplight night counts. Levels and achievements are computed client-side in `features/progression/overview.ts`.

## 0024 Draw Together, Folded Friends, Lantern and Map
- `dt_secrets` (the word), `ff_secrets` (halves until revealed), `lm_secrets` (maze grid, traps, key, door, walker's memory): no client access.
- Draw Together `dt_word/dt_stroke/dt_undo/dt_guess/dt_check/dt_next`: 6 rounds, 75 s, strokes appended to `state.strokes`, winner by correct guesses.
- Folded Friends `ff_submit/ff_hint/ff_name/ff_next`: 32x20 halves, bottom artist sees only the neck row via `ff_hint`; 2 rounds with swapped roles.
- Lantern and Map `lm_view/lm_move`: walker sees only remembered lit tiles, navigator sees everything; 3 levels (11, 13, 15 tiles), 5 hearts, traps never on the shortest routes.
- `coop_finish` (no winner; 20 XP each for success, 6 for failing), `gm_set` helper; `game_create_match` and `game_accept_invite` extended.

## 0025 Snakes and Ladders, Ludo, Bingo
- `sl_roll` (server dice, exact finish on 100, six rolls again; jumps in `sl_jump`).
- `ld_roll/ld_move`: tokens progress -1 yard, 0-51 track, 52-56 home column, 57 home; sides 0/1 start on opposite squares; safe squares in `ld_safe`; a six or a capture rolls again.
- `bg_secrets` (private cards), `bg_card`, `bg_draw` (one ball per timer, any screen can ask), `bg_claim` (checks a real line against the called balls). `gm_set_turn` helper.

## 0026 Forecast, Four Seasons, Under the Cushion
- `game_matches.game` now also allows `fs`, `sn`, `uc`. `game_create_match` and `game_accept_invite` re-defined with the new branches.
- `fs_secrets(match_id, weather, clues, picks)` and `uc_secrets(match_id, spot, note)`: no client grants. Read only through security-definer RPCs.
- Forecast: `fs_deal` (internal), `fs_clue(match)` (your half of the clues), `fs_pick(match, weather)`, `fs_next(match)`. Five days; fog hides one clue from day 3; `coop_finish` ok when score >= 7 of 10.
- Four Seasons: `sn_move(match, cell)` plus helpers `sn_adj`, `sn_frost`, `sn_can`, `sn_count`. Board is 49 chars, 32 plies, season = (ply / 2) % 4, first player on even plies; players with no legal move are skipped; frost after each winter and the last ply.
- Under the Cushion: `uc_hide(match, spot, note)`, `uc_seek(match, spot)` (hot/warm/cool/cold by Manhattan distance (see 0027 for the current 5x4 grid), `uc_next(match)`. The note and spot enter the public state only when the round ends.

## 0027 Polish and a deeper Forecast
- Snakes and Ladders: `sl_map(map)`, `sl_jump(map, sq)`; a before-insert trigger (`gm_pick_map`) puts `state.map` (0..2) on every new `sl` match; `sl_roll` follows the map. Client mirrors the maps in `features/arcade/boards.ts` (`SL_MAPS`).
- Bingo: `bg_secrets.marks`; `bg_view` (card + marks, replaces `bg_card` in the client), `bg_mark(match, n)` (number must be called and on your card), `bg_claim` checks your marks, balls every 8 seconds.
- Under the Cushion: 20 spots (5 columns x 4 rows), heat by Manhattan distance: 1 hot, 2 warm, 3-4 cool, more cold; 3 tries; co-op win at 2 of 4 found.
- Forecast rebuilt: `fs_clues(kind, tier, body, fits, answer)` (208 clues, generated by `supabase/tools/forecast_clues.py`, no client grants); `fs_secrets(weather, clue_a, clue_b, bonus, used, seen, picks)`. Ten weathers. A deal picks two clues of different kinds whose `fits` overlap only in the true weather (tier 1 early, mixed in the middle, tier 2 puzzles in cases 5-6). RPCs: `fs_deal` (internal), `fs_clue` (your clue and, from the second attempt, the shared bonus), `fs_lean` (visible leaning), `fs_pick` (clash = nothing revealed; agree and right = 3 stars first try / 2 second; agree and wrong = lose an umbrella and unlock the bonus; a second miss only loses the stars), `fs_next`. Three umbrellas; three first tries in a row refill one. Win = finish with at least one umbrella. Active `fs` matches are deleted by the migration (the shape changed). Before-insert trigger `gm_fs_state` sets the starting state.

## 0028 — Runner, Duet, Pool
- `game_matches.game` allows `rn`, `du`, `pl`. `rt_create_match(game, room, a, b)` builds their starting state (Runner: seed; Duet: song 0..2 and parts per player; Pool: shuffled rack with the 8 in the middle). `game_accept_invite` routes these three there.
- **Runner / Duet (live):** `rn_ready`/`du_ready` (both ready → phase `run`, `start_at` = now + 4 s), `rn_report`/`du_report` (about 3 times a second; clamped to what is physically possible), `rn_done`/`du_done`, `rn_settle`/`du_settle` (closes the match when the partner has been silent 12/15 s or time is up). Runner: higher score wins; Duet: co-op, ok when both parts land 60% of all notes.
- **Pool:** `pl_shoot(match, vx, vy, balls, first, cue)`. The shooter's phone runs the deterministic physics (`features/arcade/pool.ts`); the server checks the turn, that the result is a subset of the table, in bounds, and applies the rules: groups, fouls (scratch, no hit, wrong ball), ball in hand, 8-ball win or loss, 8 on the break is re-spotted. It does not re-simulate the physics (private two-person room), so the server is not an anti-cheat for ball positions.
- Client note: Supabase query builders only send when awaited. A bare `void supabase.rpc(...)` does nothing; always add `.then(() => undefined)`.

## 0029 — Ludo one, Minefield, achievements in chat
- Ludo: a token leaves the yard on a 1 or a 6 (`ld_legal`). A 6 still gives another roll.
- `messages.kind` (`text`|`achievement`) and `messages.meta` (`{key,title,hint}`). `trg_xp_chat` only pays for `text`.
- `room_achievements(room_id,key,unlocked_at)`: members can read; written only by `ach_check`. `ach_check` mirrors the 14 rules in `features/progression/overview.ts`, posts one chat card per unlock, runs after a game finishes (`ach_match_done`) and after a lamp night (`ach_after_lamp`). A silent backfill ran for existing rooms.
- Minefield `ms`: `ms_secrets(match_id, mines)` (RLS, no grants; mines never reach clients), `ms_create(room,a,b,mode)`, `ms_reveal`, `ms_flag`. Duel: 9x9, 10 mines, turn-based, hitting a mine loses; first click and its neighbours are safe. Co-op: 12 mines, 3 lives, either player clicks any time. Invite payload carries `mode`.

## 0030 — Cushion hint, chat GIFs and stickers
- `uc_hide(match, spot, note, hint default null)`: optional hint (max 80) stored in `state.hint`, shown to the seeker; cleared by `uc_next`.
- `messages.kind` also allows `gif` and `sticker`. `chat_send_media(kind, url, title, client_id)` accepts only `https://media*.giphy.com` / `i.giphy.com` URLs. `trg_xp_chat` pays for everything except achievement cards.
- `/api/gifs?type=gifs|stickers&q=` (signed-in only) proxies GIPHY with `GIPHY_API_KEY` (server env; 503 `not_configured` without it).

## 0031 — Harbor Lights
- `game_matches.game` accepts `hl`. One match = one night of 8 ships; night number = finished-ok HL matches in the room + 1. Roles Watcher/Pilot swap each night.
- `hl_secrets(match_id, plan)`: the hidden ship plan. RLS on, no grants (only security-definer functions read it).
- `hl_codes(room_id, signal, meaning, hits, misses, name, first_at, last_at)`: the couple's Codebook. Meaning is `k0..k5`, `k2:oil`, `k2:water` or `ghost`. Members can select; writes only via functions. Agreed = hits >= 2 and hits > misses.
- Functions: `hl_create`, `hl_ready`, `hl_view` (Watcher only sees the ship), `hl_signal` (1-3 flashes of a/r/t/w, sets `lamp_until` so the Pilot waits for the lamp), `hl_again` (max 2 per ship, costs 2 s), `hl_act`, `hl_tick` (lazy timeout/advance, called by either client), `hl_name_code`. `game_accept_invite` routes `hl` to `hl_create`.
- Night clears at 6 of 8 correct; failed night repeats. Tests: `supabase/tests/harbor-lights.test.mjs`.

## 0032 — The Other Side of the Story
- `game_matches.game` accepts `os`. `os_stories(id, data jsonb)` holds the story content (RLS on, no grants). `os_secrets(match_id, truth, picks)` holds the roll: culprit `k`, the decoy sharing the first clue `x`, the decoy sharing the second `y`, the innocent `z`, the same four for motives (`mk, mx, my, mz`), and `aw` (the player who saw the first clue). No client access.
- Functions: `os_create` (picks the story the room has seen least), `os_view` (returns only the caller's slice: where they were, who had the clue, an unreliable hunch aimed at an innocent, two half-heard motives), `os_accuse` (lock; both locks must match, else both unlock and the picks are shown; judged on agreement; 3 tries; `coop_finish` for XP), `os_unlock`. `game_accept_invite` routes `os` to `os_create`.
- Add a story: insert a row in `os_stories` (see 0032 for the fields). The app only needs a scene picture for new ids.
- Tests: `supabase/tests/other-side.test.mjs`.

## 0033 — Memories, phase A: the Scrapbook
- `memories` (kind game|note, `source_id` = the finished match, server-built frozen `snapshot`, `stamp`, `pinned`, soft `deleted_at`), `memory_captions` (one per author, 280 chars, optional mood: your own caption only), `memory_suggestions` (the "Maybe keep" tray). All RLS read-only for room members; every write is a security-definer function.
- Functions: `memory_keep(match, caption?, mood?)` (finished matches only; keeping twice returns the same memory and brings a removed one back), `memory_note(title, caption?, mood?, day?)`, `memory_caption`, `memory_pin` (either of you), `memory_delete` / `memory_restore` (30-day recovery), `memories_purge()` (runs when the Scrapbook opens; deletes things removed over 30 days ago and old suggestions), `memory_suggestion_dismiss`.
- Stamps picked by the server: `first` (first kept memory of that game), `teamwork` / `never_give_up` (co-op won / not), `phew` (draw), `gg`, `hello` (notes).
- Tray: trigger on `game_matches` finishing. Reasons: first time playing that game, co-op win, draw, third win in a row. Budget: 4 a day per room, 10-minute pause (the first time of a game is exempt), tray holds 10, 7-day expiry. The trigger swallows its own errors so it can never stop a game from finishing.
- Later phases add photos (Storage bucket), timeline, trophies, museum area, capsules, Studio.

## 0034 — Memories, phase B: photos
- Private Storage bucket `memory-photos` (8 MB limit, jpeg/png/webp). Files live at `<room id>/<memory id>/<name>.jpg` plus `<name>_t.jpg` (thumbnail). Storage RLS (`memory_photo_path_ok`) lets room members read, add and delete only inside a real memory folder of their room; strangers and odd paths are refused.
- `memory_photos` (RLS read-only). `memory_add_photo` checks the memory is yours and not removed, both files exist, paths are in its folder, and there are fewer than 4. `memory_remove_photo` returns the file paths for the app to delete. `memories_purge()` now returns `{removed, paths}`; the app deletes those files through the Storage API (SQL cannot delete stored bytes; a failed delete leaves a private, unreferenced file).
- The browser resizes (2000 px / 480 px thumb) and re-encodes as JPEG, which also strips location/camera data. Pictures are shown through 1-hour signed links.
- Local dev: `scripts/dev/storage-stub.sql` is a stand-in `storage` schema (tests + fake Supabase only); fake Supabase also serves a minimal Storage API. NOT tested against real Supabase Storage.

## 0035 — Memories, phase C: the Timeline
- No new table. `timeline_get()` (security definer, read-only, room members only) builds the story from what already happened: the day April began, the first finished match of each game, one "night" per UTC day with finished games (count, games, wins per player), trophies, kept memories (not removed ones), past Calendar days. Newest first, max 600. Because it is computed, it includes everything from before it existed and cannot drift.
- Chapters are northern-hemisphere seasons (December starts that winter). "Today in April" = monthly anniversary of the day April began plus "a year ago" entries; decided on the server's clock.

## 0036 — Memories, phase D: trophies with their stories
- `trophy_catalog` (key, name, hint, category, rarity common|uncommon|rare|legendary, scope together|person, hidden, sort): the one source for the 14 achievements' names and hints. Read-only for signed-in users.
- `room_achievements` gains `context` ({game} or {source: "lamplight"}), `earned_by` (set for personal trophies: first win, streaks, levels) and `match_id`. Older rows keep empty context.
- `ach_check` now takes the triggering match and reads names/hints from the catalog; chat cards are unchanged. FIX: "The full arcade" counted 23 games but there are 25; `arcade_game_count()` is now the one number to bump when a game is added, and `trophies.test.mjs` fails if it falls behind the games the database accepts.

## 0037 — Memories, phase E: the Museum
- `room_actors.area` / `room_furniture.area` now allow `'museum'`; `world_enter('museum')` puts you just inside its door. Interactions `frame` and `cabinet` added to the catalog check.
- Catalog: `museum_frame`, `museum_cabinet`, `museum_bench`, `museum_rug`, `museum_cushion` (sleeping Lucky, static), `museum_door`. `seed_museum_room()` hangs 6 frames, the cabinet, bench, cushion, plant, window and door; new rooms get it via `seed_starter_room`.
- `exhibits (room_id, slot, kind memory|trophy, memory_id, trophy_key, placed_by)`: frame slot = the `room_furniture.id` of a `museum_frame`; cabinet slots `cabinet-1..6`. Read-only for members, in the realtime publication.
- RPCs: `exhibit_set(slot, kind, id)` (memory must be kept and in the room, trophy must be earned; hanging something again moves it), `exhibit_clear(slot)`. Deleting a memory takes it off the wall (restoring does not re-hang it).

## 0038 — Memories, phase F: time capsules
- `capsules` (title, unlock_on UTC day, created_by, opened_at/by, memory_id) and `capsule_items` (author, body up to 1000). RLS on, NO policies and NO grants: nothing is readable by clients. While a capsule is sealed nobody can read its notes, not even the author.
- RPCs: `capsule_create(title, unlock_on)` (future day, at most ~5 years, 12 sealed per room), `capsule_add(capsule, body)` (30 per capsule, only before the day), `capsule_open(capsule)` (needs the unlock day to have arrived; either person; idempotent; leaves a note memory with snapshot `{capsule, sealed_on, notes}`), `capsule_list()` (metadata for all; bodies only for opened ones). No edit, no delete, no burning.
- New catalog item `museum_shelf` (interaction `capsules`) on the Museum wall under the cabinet; existing rooms get it in this migration.

## 0039 — Memories, phase G: the Studio
- `creations` (kind pixel|sticker|postcard|page, title, created_by, owner, turn, data jsonb, status draft|finished) and `creation_gifts` (one per creation: from, to, note up to 140, sent_at, opened_at). Pictures are strings of palette letters ('0'-'f', '.' = see-through): drawings 32x32, stickers 16x16, checked by the server.
- Read policy: `owner is null` (ours) is visible to both; otherwise only the owner, or the recipient once the gift's `opened_at` is set. Unopened envelopes show the note and sender but never the contents. No client writes.
- RPCs: `creation_save(id, kind, title, data, shared, finish)` (shared drawings pass the turn back and forth; postcards and pages store frozen copies of the pictures they use), `creation_delete`, `creation_gift(id, note)`, `creation_gift_open(gift)`, `creation_keep(id)` (copies a finished creation into the shared Scrapbook as a note memory with `snapshot.art` / `snapshot.page`, once). Limits: 200 creations per room, 12 pictures and 6 notes per page.

## 0040 — Pool: April's mode
- `pl_set_mode(match, 'normal'|'april')`: either player, only before the first shot. April's seeds `state.orbs` (a "?" orb), `held` (power-ups per player), `streak`, `bomb` (a ball with a lit fuse), `slow`, and `perks` from the room's `room_achievements` count (1: Lucky start, 4: Wide pockets, 8: Eagle eye, 12: Double start).
- `pl_shoot` gains defaulted params `p_use, p_sx, p_sy, p_got, p_burst`. The shooter still runs the physics; the server checks that the power-up is held, the orbs exist, the bomb matches, enforces the Freeze speed cap, rolls every prize itself, runs streaks, Shield, Second chance, the bomb re-arm and orb spawns, and stores `last.fx` so the partner's replay matches.
- `rt_create_match('pl')` now starts in `mode: 'normal'`. Helper `pl_remove_one`.

## 0041 — Duet: six songs and unlocks
- `duet_progress (room_id, song, best_pct, best_stars, plays)`: read-only RLS for room members; written only by `du_record`.
- `du_order()` is the unlock chain (song indexes 0,1,3,2,4,5). Landing 60% of the notes together on a song opens the next. `du_progress(room)` returns `{unlocked, best, default}`; new Duet matches snapshot it into their state and start on the newest open song.
- `du_pick(match, song)`: either player, before anyone is ready, open songs only. `du_done` and `du_settle` now call `du_record`, which keeps the best mark once per round and stores `pct`, `new_best`, `unlock` in the match state.

## 0042 — The Other Side of the Story: nine suspects, two modes
- `os_stories` rows replaced: five cases (three rewritten, two new), each 9 suspects and 9 reasons. Source: `supabase/stories/os-stories.mjs`; `node supabase/stories/gen.mjs` rebuilds the migration.
- Suspect i is in group `i div 3` for clue A and `i mod 3` for clue B, so one group of each leaves exactly one suspect. `os_view` returns the caller's three groups, three overheard reasons (the true one + two the partner did not hear), and a hunch aimed at an innocent suspect in their own group.
- `os_set_mode(match, 'coop'|'rival')` until the first accusation. Co-op: three tries, lock and agree, partial feedback. Rival: two tries each, accuse alone, first right answer wins (`game_finish` winner), a miss is only "not quite"; if both run out, no winner.
- Old four-suspect cases still active are abandoned by the migration.

## 0043 — Harbor Lights upgrades
- `hl_nights` (match_id pk, room_id, night, ok, correct, ships, mod, beat, best_streak, hearts_left, dawn, finished_at): one Logbook page per finished night. Members select; nobody writes except `hl_tick` (security definer).
- `hl_night_mod(room, night)`: night 1 plain; from night 2 cycles story, silent, trust, plain. Silent needs 4 agreed codes (hits >= 2 and hits > misses) else plain.
- State gains `mod`, `beat`, `hearts`, `dawn`. Plan items may carry `passenger` (secret in `hl_secrets`; shown to the Watcher by `hl_view` and to both at the reveal).
- `hl_again`: Trust night spends a heart (3 a night, no time lost); other nights unchanged (2 s, twice a ship).
- `hl_tick` on the last ship writes the dawn (`hl_dawn`), the `hl_nights` row, and a keepsake memory (kind game, title = gift, snapshot.keepsake) if the passenger docked right. Failures there never block finishing a night.
- Lighthouse rank and language age are derived in the app from `hl_nights` and `hl_codes`.

## 0044 — More trophies
- 35 new `trophy_catalog` rows (49 total); categories widened with Harbor, Music, Memories, Studio, Chat.
- `ach_check` now also counts co-op wins, days played, per-game plays, wins, Harbor Lights nights/ships/keepsakes, Duet stars/songs, kept memories/notes, capsules, finished creations, gifts and chat messages.
- Trigger `ach_after_other` (memories, capsules, creations, creation_gifts, hl_nights, messages at 100/1000/5000) asks for a check; errors are swallowed so a trophy never blocks the action.

## 0045 — Little Things
- Game key `lt` (26 games; `arcade_game_count()` = 26). Co-op, no winner; `coop_finish` always ok, XP as other co-op games.
- `lt_picks (match_id, round, user_id, obj, why)`: secret picks, no client access. `lt_shelf`: one row per revealed round, members select, nobody writes.
- `lt_create`, `lt_pick(match, obj, why)`, `lt_next(match)` (needs both players). Themes and the 30 objects live in `lt_themes()` / `lt_objects()`; the app's pictures are in `src/features/arcade/little-things.ts` (a test keeps the two lists equal).
- `game_accept_invite` patched to route `lt`; `game_matches_game_check` includes `lt`.

## 0046 — Mode toggle in the invite
`game_accept_invite` is now a thin wrapper around `game_accept_invite_base` (the old routing; later games patch the base). The invite payload may carry `mode`: Pool `april` calls `pl_set_mode`, The Other Side of the Story `rival` calls `os_set_mode`, so the match starts in that mode. The in-game pickers are gone; the lounge cards have Normal/April's and Co-op/Rival toggles like Minefield.

## 0047 — Ice Break (game `ib`)
Penguin on a 6x3 ice platform. `ib_create` (called by the accept base), `ib_hit(match, col, row)`: first hit cracks, second breaks (after 10 hits one hit breaks anything), column gravity, three secret loose blocks in `ib_secrets` (no client access) that take the block above and both neighbours with them. The penguin falls when columns 2 and 3 hold two blocks or fewer; the player who made that hit loses (`game_finish`). `state.last` carries `broke` and `drops` for the animation; `state.loose` is filled only after the game. `arcade_game_count()` = 27.

## 0048 — Mirror Pond (game `mp`)
Two fireflies, four acts: Follow (A leads 20 s), Follow (B leads 20 s), Together (40 s), Strings (40 s). `mp_clock()` gives server time in ms; `mp_ready` sets `state.go_at` (server time, 5 s ahead) once both are ready; browsers measure their offset from `mp_clock`. Each browser records its own path (5 samples/s, whole numbers 0-100) and uploads it once with `mp_submit` (rejected before go_at + 115 s, shape-checked by `mp_valid_trail`). When both are in, `mp_score_follow/together/strings` score the two paths against each other (0.4 s of lag allowed) and `coop_finish` ends the game (ok at total >= 35). `mp_trails` is private until the end; `mp_braids` (members select) keeps both trails for the Museum. Live positions go over a Realtime broadcast channel `april-live:<match>` (about 10 per second); when Realtime is not reachable the client falls back to `mp_put`/`mp_peek` (table `mp_live`). `arcade_game_count()` = 28.

## 0049 — Hush (game `hu`)
Three gardens (round 1 meadow or fireflies, round 2 hedge/rain/wind, round 3 cave/hedge/rain/wind), each drawn in the browser from `state.seeds[round]` so both players walk the same garden (`src/features/arcade/hush.ts`). `hu_ready` (each round; both must press) sets `go_at` 4 s ahead in server time; `hu_found(match, x, y)` (either player, first one counts, not before 2.5 s) records `{round, x, y, ms}` in `state.found`, moves to `between`, and after the last round calls `coop_finish`. The found points are the stars of the end Constellation. Live positions use the Mirror Pond channel; `mp_put`/`mp_peek` now also serve `hu` (the `t` field carries the call counter). `arcade_game_count()` = 29.

## 0050 Dungeon Tales
- `dg_stories (key, title, blurb, minutes, sort, data jsonb)`: story content, select for authenticated. `dg_endings (room_id, story, ending, kind, title, found_at)`: members select. `dg_votes`: secret votes, no client access.
- Functions: `dg_create`, `dg_set_story` (invite), `dg_class`, `dg_choose`; helpers `dg_cond`, `dg_fx`, `dg_enter`, `dg_bonus`, `dg_resolve` (not callable by clients). Game key `dg`; `arcade_game_count()` = 30.
- `game_accept_invite` wrapper now also reads `payload.story`.

## Puzzle Nook (0054)
- `pz_puzzles` (answers, no client access), `pz_seen` (no client access), `pz_done` (room members select). RPCs: `pz_setup`, `pz_set`, `pz_hint`, `pz_mine`; finishing via `coop_finish` (split) or `game_finish` (race). Game count 32.

## The Long Road (0055)
- No new tables. State in `game_matches.state`; RPCs `lr_class`, `lr_roll`, `lr_fight`, `lr_flee`, `lr_choose`, `lr_use`, `lr_give`. Internal helpers revoked from clients. Game count 33.

## The Land of Oddments (0056)
- `od_encounters` (what each encounter loves/hates, no client access), `od_votes` (secret picks, no client access), `lr_done` and `od_done` (room members select; written by trigger `game_matches_record_done`). RPC `od_pick`. Game count 34.

## Know Your Person (0057)
- `kp_deck` (public prompts, no client access), `kp_questions` (authors answers, no client access), `kp_secret` (deck answers until guessed), `kp_done` (room members select). Bucket `kyp-photos` private, path `<room>/<match>/<file>.jpg`, policies via `kyp_path_ok`. RPCs `kp_add`, `kp_remove`, `kp_mine`, `kp_ready`, `kp_pick`, `kp_next`. Game count 35.

## Starlight (0058)
- `st_secret` (deck + both hands, no client access), `st_done` (room members select, filled by trigger). RPCs `st_view` (partner hand only), `st_clue`, `st_play`, `st_discard`. Game count 36.

## Birthday Room lock (0059)
- `birthday_secret` (bcrypt hash), `birthday_attempts`, `birthday_sessions` (no client access). RPCs `birthday_unlock(password)`, `birthday_ping(token)`, `birthday_lock(token)`; `birthday_session_ok(token)` is internal for later phases. The password is not in the repo; tests swap in their own hash. To change it, update the hash with `extensions.crypt(new, extensions.gen_salt('bf', 10))` in the SQL editor.

## Birthday Room world (0060)
- Area `'birthday'` in `room_actors.area` / `room_furniture.area`. Items are `bd_*` in `furniture_catalog`. Enter only with `birthday_enter(token)` (needs a live pass of your own); `world_enter('birthday')` raises `unknown_area`. `birthday_lock(token)` ends the pass and moves your avatar Home. Layout is visible to room members through RLS (it holds no secrets); anything secret later must live behind `birthday_session_ok`.

## Birthday party (0061)
- `birthday_state` (one row per room, no client access): song, started_at, playing, candles, flag_idx/flag_at, blown_at. Read with `birthday_party(token)`; write with `birthday_music`, `birthday_candles`, `birthday_flag`. All need a live pass (`birthday_room(token)` checks it and finds your room). `birthday_ping(token)` extends the pass by 30 minutes each call, never past 3 hours from creation.

## Bakery Wars (0062)
- `bw_secret` (no client access): per player deck/hand/discard, plus `mdeck` (market deck) and `odeck` (order deck). Public state in `game_matches.state` carries only counts, market, orders, scores. `bw_view(match)` returns your own hand. `bw_buy(match, slot)`, `bw_bake(match, order_slot, card_indexes[])` (exact recipe, baked cards leave the deck), `bw_end(match)`. `arcade_game_count()` = 37.

## Cat Burglar (0063)
- `cb_secret` (no client access): five locks with vault, manual and answer. `cb_view(match)` returns only your own page, `cb_try(match, answer[])` (Burglar only), `cb_check(match)` applies the guard's clock. `arcade_game_count()` = 38.

## Moonlit Market (0064)
- `mm_secret` (no client access): deck, hands, per-night scores (pts, bonus, goods) and face-down bonus stacks. `mm_view(match)` returns your own hand. Moves `mm_take`, `mm_moths`, `mm_swap`, `mm_sell`. `arcade_game_count()` = 39.


## Emoji Riddles (0066)
Tables: `em_bank` (built-in puzzles, no client access), `em_seen`, `em_puzzles` (authors read their own via RLS; writes through `em_puzzle_add`/`em_puzzle_del`), `em_secret` (no client access). Client RPCs: `em_guess`, `em_hint`, `em_check`, `em_view`, `em_own_counts`. `arcade_game_count()` = 40.
