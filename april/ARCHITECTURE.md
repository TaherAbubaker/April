# April — Architecture

## Stack
Next.js 16 (App Router, Cache Components + Partial Prefetching), React 19, strict TypeScript, Tailwind v4, Framer Motion, Lucide, Phaser 4 (room + future 2D games), Supabase (Auth, Postgres, Realtime, Storage, Edge Functions), Vercel.

Next 16 differences that matter here: `middleware` is now `src/proxy.ts`; session reads are request-time and must sit behind `<Suspense>`; URL data (`searchParams`) must not be read in a page's static shell. Read `node_modules/next/dist/docs/` before relying on older Next knowledge.

## Layout
- `src/app/(auth)` login, register. `src/app/(platform)` signed-in shell + six destinations + settings. `src/app/setup` shown when Supabase env is missing.
- `src/features/<domain>` business logic per domain (`identity`, `auth`, `room`, `progression`; more per milestone). `server.ts` = server-only data access, `actions.ts` = Server Actions.
- `src/components` ui primitives, layout, navigation, shared-room (React wrapper).
- `src/lib` env, supabase clients (browser / server / proxy-session).

## Auth & privacy
- Invite-only is enforced in Postgres: trigger `handle_new_user` on `auth.users` rejects any signup without a valid unredeemed code (first signup ever becomes owner and gets the room). The form's pre-check is only for friendly errors.
- Invite codes are stored as SHA-256 hashes; plaintext is returned once by `create_invitation()` (owner only, single-use, 7 days, newest code retires older ones).
- `proxy.ts` refreshes Supabase cookies and redirects signed-out users; `getUser()` (validated) is used, never `getSession()`.
- Clients get the anon key only. Service-role key never in browser code.
- RLS everywhere; XP/progression tables have no client write policies. Column-level grants stop users editing `is_owner`.

## Shared room
- Data-driven: `furniture_catalog` (what exists) + `room_unlocks` (what a room owns) + `room_furniture` (what is placed). Coordinates are in a 320x180 logical pixel space, anchor = bottom-centre. RLS only allows placing unlocked items.
- Renderer (`features/room/renderer`): Phaser scene; one procedural painter per `item_key` in `sprites.ts` (swap for real art without touching the scene); avatars recoloured from `avatar_config`; integer zoom for crisp pixels; day/night from local hour (pure model in `time-of-day.ts`).
- Interactions: catalog `interaction` key -> `features/room/interactions.ts` (label/hint/action/ready). The scene only knows keys.
- Reduced motion: honours OS setting and `user_settings.reduce_motion`.

## Room XP
Cumulative XP for level L = 50·(L−1)·L. Defined in SQL (generated column) and mirrored in `features/progression/room-level.ts`; both tested.

## Shared world (real-time room)
- Authoritative state is the `room_actors` table (two people + the cat). Clients never write it; they call validated `world_*` functions (move, sit, stand, emote, pet cat). Realtime `postgres_changes` fans rows out; presence tracks who has the room open.
- A walk is stored as (from, to, started_at, duration) so every device computes the same position from the server-clock-corrected time. Timed activities (wave, dance, cat behaviours) expire client-side via `activity_until`. Seats are catalog data; one person per seat is enforced by the database.
- The cat (Lucky) is driven by `world_cat_step` in the database (rate-limited); any open device may request a step, duplicates are harmless.
- `features/room/world/world-client.ts` holds state, ordering (seq), polling fallback and resync on reconnect/visibility; the Phaser scene (`renderer/room-scene.ts`) only renders it.
- Tests: `supabase/tests` (PGlite, no implicit grants) incl. a two-client convergence test.

## Ambience (seasons, weather, light)
- `features/room/ambience.ts`: season from the UTC date (northern hemisphere); weather chosen per 3-hour block by a hash, so both devices always agree. No weather API. Winter is rain/snow-heavy, summer sunny. `?season=&weather=&hour=` override it in development only.
- `renderer/lighting.ts`: room tint from time of day, lamp, season and weather; moonbeam strength. `renderer/weather.ts`: paints clouds, rain, snow, leaves/petals over the window view.
- Lamp off + night = cooler moonlit room and a moonbeam across the floor (brighter on a full moon, dimmer through cloud).

## Dev without Supabase
`scripts/dev/fake-supabase.mjs` is a PGlite-backed stand-in (auth, REST, RPC; no Realtime/Storage). The old sample-data preview mode was removed.

## Decisions log
- Phaser only for the room/games; everything else React.
- Pixel art is procedural placeholder art, isolated behind `SPRITES`, to be replaced by hand-drawn assets.
- Room objects are honest: `interactions.ts` marks each `ready` or `soon`; unbuilt ones say so and go nowhere.
