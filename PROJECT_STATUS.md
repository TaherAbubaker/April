# April — Project status
Last updated: 2026-11-25

## Where we are
- Foundation, invite-only auth, shared room, authoritative shared world (walk/sit/wave/dance), cat Lucky, honest room objects: **built and tested locally** (48 automated tests; two-browser check against a stand-in without Realtime).
- Shared room verified by Taher on real Supabase and devices (2026-11-21).
- Chat built and tested locally (migration 0004, 7 DB tests, two-browser check). Needs running 0004 and 0005 on real Supabase.
- Migrations: 0001 identity/rooms, 0002 explicit grants, 0003 shared world, 0004 chat, 0005 cat renamed Lucky. 0006 requests (nudge, game invite). 0007 room life (lamp, fern). 0008 Lucky + jukebox (groom, cat bed, accessories, play, jukebox object). 0009 home growth (Home XP, shared jukebox + playlist, more accessories). Next free number: 0010.

## Decisions (from Taher, 2026-11-21)
1. **Scope stays controlled.** Foundation first, then chat, then one test game. No big-bang.
2. **First game: UNO**, used to prove the game platform (invites, turns, server validation, results, rematch, mobile). The rest of the game list is sent only after the platform and UNO work.
3. **Chat + interaction engine is the next major milestone**, before any game work, so every game inherits real-time communication.
4. **The cat is now named Lucky** (done, migration 0005). Look still to do: Dua's real cat is a tortoiseshell (black fur mottled with orange/caramel, pale pink-and-white front paw, pink nose). Keep existing behaviour; change the look, same pixel style.
5. **Cat growth**: accessories (collars, bows, hats) unlock with room level; different beds and sleeping spots; toys and activities; more idle animations and reactions; everything visible to both players. No hunger, decay or punishment.
6. **Room**: keep the current look. Add (a) lamp on/off, shared, so the moonlight shows; (b) a watering can for the fern.
7. **Jukebox**: a dedicated corner that plays the song Taher sent (`song1.mp3`, 4.5 MB). Not added to the repo yet. Playback is a user action (browsers block autoplay), with volume and mute honouring `user_settings`.
8. **Seasonal ambience, no weather API**: weather is generated from the season and date, deterministic so both devices see the same sky. Winter: rain and snow at times. Summer: sunny and bright. Spring and autumn get their own looks. It does not need to match real weather.
9. **Memories and Studio are later.**
10. **Quality, personality and integration beat feature count.** Games should feel as made-for-us as the room (see "Game identity").

## Games roadmap (approved by Taher, 2026-11-25)
Per-player nightly game XP (100 per player per night, 04:00 to 04:00 in the room's zone; UNO winner 28, loser 8; Lamplight night +30 each) is built (migration 0012). **Lamplight v1 is built (migration 0013, awaiting his two-device test; run 0012 then 0013):** 3 decks (Small Stuff, After Midnight, Either/Or), sealed rounds, stamps, shared jar, goodnight card; entry from the Arcade's game list. Not yet done from its plan: Home sofa/lamp entry, decks Guess Me / Remember When / Weird Hours, slip-a-card, "is writing" signal untested locally (no Realtime). Next in priority order: Meet in the Middle, Real or Rumor, XO, Rock Paper Scissors, 4 in a Row, Dots and Boxes, Sea Battle (hide fleet, ready, take turns), Dominoes, Guess the Person, Block Blast Battle, Light Fingers (reflex duel for a diamond under a lid, first to 3), Draw Together, Folded Friends, Lantern and Map, Ludo, Snakes and Ladders, Bingo, Runner, Under the Cushion, Duet, Forecast/Four Seasons, Pool, Dungeon Tales (two-hero campaign, last). **Meet in the Middle and Real or Rumor are built (migration 0014, awaiting his test; run 0014):** pages /play/middle and /play/rumor, posters in the Arcade list, lines in the Recent card, +12 XP each for a finished game. **XO is built (migration 0015, awaiting his test; run 0015):** game invite flow now handles uno and xo, /play/xo/[id], XO poster in the Arcade, XO results in Recent and the scoreboard. **Rock Paper Scissors, 4 in a Row and Dots and Boxes are built (migration 0016, awaiting his test; run 0016):** one shared table component (`classic-table.tsx`), pages /play/{rps,c4,dab}/[id], three posters in the Arcade, XP and points like XO, results in Recent. **Migration 0017 (run it): in-game chat button (same chat, sheet over any game), giving up ends a game with no loser, Dots and Boxes 6x6, Sea Battle and Guess the Person built.** **Migration 0018 (run it): Dominoes, Block Blast Battle and Light Fingers built (pages /play/{dom,bb,lf}/[id]), awaiting his test.** Game library is paused; next focus is improving April itself (game feel, avatars + wardrobe, shared calendar, emote wheel, living chat scene). **April polish phase, milestones 1+2 built (migration 0019, run it): game feel pass (animated status line, your-turn pulse, win sparkles, press feedback, phone buzz) and the emote wheel (click your own character or the React button; 8 pixel reactions show as speech bubbles for 4 s, partner sees them live).** **Milestones 3+4 built (run migration 0020): living scene at the top of Chat (both on the sofa, talks when typing, sleeps late at night, day/dusk/night sky) and avatars that look like them (curly hair, beards, glasses, outfits, accessories) with a level-based wardrobe in Settings.** **Milestone 5 built (run migration 0021): shared calendar page /calendar (month grid, countdown hero, day N of us, reminders, add/edit sheet), in the side and phone nav, opens from the wall calendar (which now shows today's date) and a Coming up card on Home. Long hair now hangs behind the body.** All five April improvements are built; awaiting his testing. Next free migration: 0022.

## Order of work
0. ~~Verify on real Supabase~~ done for the shared room.
1. **M3 Chat + interaction engine (built; chat verified by Taher, requests awaiting his test)** (messages, presence, typing/read state, notifications, invitations as a shared "request" primitive).
2. **Room life**: lamp switch, fern watering, seasonal weather. Built; awaiting Taher's test (needs 0007).
3. **M5 Game platform + UNO (built, awaiting two-device test; run migration 0010)**: lobby/invite, shared match state with server-side rules, turn handling, results, rematch, mobile UX, XP.
4. **Lucky pass**: built (tortoiseshell sprite, accessories by room level, bed, grooming, play). Awaiting Taher's test (needs 0008).
5. **Jukebox**: built and now synced (both hear the same song at the same moment), 7 songs unlocked by level. Awaiting Taher's test (needs 0009).
6. **Home growth**: Home XP from living in the room, couch and fern grow with the level, more Lucky accessories (needs 0009). Song titles 2-7 are placeholders until Taher names them.

**Home v1 is complete once Taher confirms 0008 works on both devices.** Then UNO.
6. Then: remaining games from Taher's list, Progress/trophies, Memories, Studio, room customisation.

Slices 2, 4 and 5 can be pulled forward if the home page still feels unfinished; they never block chat or UNO.

## Game identity (how games get the room's personality)
Each game gets its own look, sound and moments of play, not a generic board:
- Your avatars and Lucky appear in the game scene and react (cheer, groan, nap while waiting).
- Rooted in the room's palette and pixel style, with its own table/scene.
- Win/lose/rematch moments written with personality, not just a score screen.
- For each game Taher sends: the rules, the vibe/theme, any house rules, what should feel special.

## Answered questions
- Winter rain/snow: often. Decided.
- Seasons: northern hemisphere. Decided.
- UNO: Plato rules (stacking draw cards allowed). Decided.


**Migration 0024 (run it): Draw Together (dt), Folded Friends (ff, co-op) and Lantern and Map (lm, co-op) built; pages /play/{dt,ff,lm}/[id], posters in the Arcade. Migration 0022 (Lamplight decks) and 0023 (Progress overview) also need running. Next in the games roadmap: Ludo, Snakes and Ladders, Bingo, Runner, Under the Cushion, Duet, Forecast, Pool, Dungeon Tales.**

**Migration 0025 (run it): Snakes and Ladders (sl), Ludo (ld), Bingo (bg) built. Remaining list: Runner, Under the Cushion, Duet, Forecast and Four Seasons, Pool, Dungeon Tales; then a games summary and new trust/trend games like Meet in the Middle and Lantern and Map.**

**Migration 0026 (run it): Forecast (fs, co-op: each sees half the weather clues, 7 right of 10 wins), Four Seasons (sn, 7x7 seasonal garden, frost removes lonely plants), Under the Cushion (uc, co-op hide-a-love-note with hot/cold hints) built; pages /play/{fs,sn,uc}/[id], posters in the Arcade. Remaining list: Runner (needs a real-time live window), Duet (needs audio-derived note charts), Pool (needs physics), Dungeon Tales; then a games summary and new trust/trend games.**

**Migration 0027 (run it): dice sounds (Web Audio, `features/arcade/sfx.ts`, switch off with localStorage `april.sfx`=off), Snakes and Ladders walks square by square with your real characters and has 3 boards, Ludo tokens walk square by square, Bingo is 8 s per ball and you mark your own card, Under the Cushion is 5x4, Forecast rebuilt (see DATABASE.md).**

- 0028: Runner (live race with ghost), Duet (co-op rhythm, three original songs, chart derived from the notes), Pool (8-ball, deterministic physics on the shooter's phone). Awaiting his test (run 0028). Remaining: Dungeon Tales, new trust/trend games, Memories & Studio.
- 0029: Ludo leaves the yard on a 1 or 6; Minefield (duel and co-op); achievements post a Steam-style card in chat plus a toast; chat scene has a border and Dua rests in her idle face. Run 0029. Next free migration: 0030. Remaining: Dungeon Tales, new trust/trend games, Memories & Studio.
- 0030: Under the Cushion optional hint; chat GIFs/stickers via GIPHY (needs GIPHY_API_KEY in Vercel env); cabinet in the Arcade room says "Back to the game" and opens the right game. Run 0030. Next free migration: 0031.
- 0031: Harbor Lights (hl, co-op): Watcher sees ships, Pilot runs the harbour, only coloured lamp flashes between them; invented language saved in a persistent Codebook (hl_codes); nights get harder (more boats, trouble levers, white lamp, ghost ships); roles swap each night. Run 0031. Next free migration: 0032. Remaining: Hush (sound lab test + live channel), The Other Side of the Story (story engine, 3 stories), Mirror Pond, Dungeon Tales, Memories & Studio (with Museum), fresh-start reset script.
- 0032: The Other Side of the Story (os, co-op whodunit): 3 stories (Missing Birthday Cake, Jukebox Went Quiet, Overwatered Fern), rolled fresh each time (culprit, motive, who saw what); each player's slice alone leaves two suspects, together exactly one; unreliable hunches; 3 tries, both must lock the same answer. Run 0032. Next free migration: 0033. Remaining: Hush (sound lab test + live channel), Mirror Pond, Dungeon Tales, Memories & Studio (with Museum), fresh-start reset script; more stories can be added as rows in os_stories.
- 0033: Memories & Studio, phase A (Scrapbook): camera button ("Keep this memory") on finished games (classic table, XO, UNO), /memories Scrapbook with the quiet "Maybe keep" tray, notes, two-voice captions, pinning, remove with 30-day recovery, Lucky asleep on the page; /memories/[id]. Timeline, Trophies and Capsules tabs are honest ComingSoon. Run 0033. Decisions (2026-12-16): no capsule burning for now, no handwriting font, Lucky appears in the Museum, photos 8 MB x 4 per memory, Timeline chapters by season, phone nav "More" (Calendar, Progress) arrives with the Museum nav entry. Next free migration: 0034. Next phases: B photos, C timeline, D trophies, E museum, F capsules, G Studio. Note: the project was restored from a zip after a sandbox reset; git history before the "Import April snapshot" commit is gone.
- 0034: Memories phase B (photos): add up to 4 photos (8 MB each) to any note or game memory, polaroid-style cover on cards, gallery + remove on the memory page, note form takes photos. Private bucket + signed links. Run 0034. Next free migration: 0035. Next phases: C timeline, D trophies, E museum, F capsules, G Studio. To verify on real Supabase: upload a photo, open it on the other account, remove it.
- 0035: Memories phase C (Timeline tab): seasons as chapters, paw-print thread, game nights, first-time-playing, trophies, kept memories (with photo thumbs), Calendar days, "Today in April" card. Run 0035. Next free migration: 0036. Next phases: D trophies (catalog + context), E museum, F capsules, G Studio.
- 0036: Memories phase D (Trophies tab): catalog with rarity and categories, hidden "mystery" trophy (Great minds), how/where/who for each earned one, progress bar. Progress page unchanged (same trophies). Fixed the 23-vs-25 game count for "The full arcade". Run 0036. REMEMBER: bump `arcade_game_count()` in a new migration whenever a game is added. Next free migration: 0037. Next: E museum, F capsules, G Studio.
- 0037: Memories phase E (Museum): third room reached only from the side nav (door leads Home), 6 frames for memories (photo thumbnails develop in), trophy cabinet (6 favourites), bench, sleeping Lucky cushion. Contents are drawn as HTML over the canvas (no Phaser texture loading). Phone bottom bar: 6 items + "More" (Calendar, Progress). Run 0037. NOT tested on real Supabase. Next free migration: 0038. Next: F capsules, G Studio.
- 0038: Memories phase F (time capsules): capsule shelf in the Museum, write notes into a sealed capsule (unreadable by both until the day), open together with a note-by-note ceremony, an opened capsule becomes a Scrapbook memory. Run 0038. Not on the Timeline yet (the memory it leaves shows up there). Next free migration: 0039. Next: G Studio.
