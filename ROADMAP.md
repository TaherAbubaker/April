# April — Roadmap
- [x] M0 Inspect, docs, architecture, design system
- [~] M1 Foundation: Next app, Supabase clients, invite-only auth, profiles, shell, migrations+RLS (done; needs a real Supabase project to exercise end to end)
- [~] M2 Shared room: renderer, avatars, data-driven layout, interactions, day/night, progression meter (done; furniture editing and shared characters, cat Lucky, seats, emotes and presence done; furniture editing pending, see M9)
- [~] **M3 Chat + interaction engine (NEXT)**: chat (messages, typing, Seen, unread badge) and the request engine (nudges now; game invites ready for UNO, no UI until a game exists) are built. Remaining: notification polish if needed
- [x] M4a Room life: shared lamp switch, fern watering (blooms after 3 and 10 waterings), seasonal weather/ambience generated from the date (no API)
- [~] M5 Game platform + UNO BUILT (Arcade lounge, server-authoritative UNO, scoreboard, rematch); Arcade is now a walkable room (0011); awaiting two-device sign-off. UNO stays the only game; further games only after the platform is proven and Taher sends the list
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
