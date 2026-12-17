# April — Roadmap
- [x] M0 Inspect, docs, architecture, design system
- [~] M1 Foundation: Next app, Supabase clients, invite-only auth, profiles, shell, migrations+RLS (done; needs a real Supabase project to exercise end to end)
- [~] M2 Shared room: renderer, avatars, data-driven layout, interactions, day/night, progression meter (done; furniture editing and shared characters, cat Lucky, seats, emotes and presence done; furniture editing pending, see M9)
- [~] **M3 Chat + interaction engine (NEXT)**: chat (messages, typing, Seen, unread badge) and the request engine (nudges now; game invites ready for UNO, no UI until a game exists) are built. Remaining: notification polish if needed
- [x] M4a Room life: shared lamp switch, fern watering (blooms after 3 and 10 waterings), seasonal weather/ambience generated from the date (no API)
- [~] M5 Game platform + UNO BUILT (Arcade lounge, server-authoritative UNO, scoreboard, rematch); Arcade is now a walkable room (0011); awaiting two-device sign-off. UNO stays the only game; Games roadmap approved 2026-11-25 (see the Claude Docs proposal, 24 entries by priority): 1 Lamplight (BUILT v1: 3 decks, sealed round, stamps, jar; migration 0013) and nightly per-player XP (0012); Meet in the Middle and Real or Rumor BUILT (0014); XO BUILT (0015); Rock Paper Scissors, 4 in a Row and Dots and Boxes BUILT (0016); Sea Battle and Guess the Person BUILT (0017); Dominoes, Block Blast Battle and Light Fingers BUILT (0018); game additions paused for an April polish phase; later Draw Together, Folded Friends, Lantern and Map, Ludo, Snakes and Ladders, Bingo, Runner, Under the Cushion, Duet, Forecast/Four Seasons, Pool, Dungeon Tales
- [ ] M6 Progression
- [ ] M7 Studio (later)
- [ ] M8 Memories (later)
- [x] M9 Room expansion & pet: Lucky (tortoiseshell look, grooming/bed/play, 6 accessories unlocked by room level) built, awaiting two-device sign-off (needs 0008)
- [x] M9b Jukebox corner (synced playback for both of you, 7-song playlist unlocked by room level, keeps playing across the app) built, awaiting two-device sign-off
- [x] M9c Home growth: Home XP, couch and fern grow with level, more Lucky accessories (needs 0009)
- [ ] M10 Polish & release



## Room objects: build order
1. Sofa (sit together) and Window (time of day + moon): done.
2. Photo wall + Bookshelf: after Memories storage (M8): photos, collages, scrapbook.
3. Computer + Arcade: with the first game (M5); Studio (M7) on the computer.
4. Trophy shelf: with progression/achievements (M6).
5. Calendar: important dates (needs a small table); Window weather needs an outside service (ask first).
