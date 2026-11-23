# CLAUDE.md — April
Private two-person pixel-art world. Read PRODUCT, ARCHITECTURE, DESIGN_SYSTEM, DATABASE, EVENTS, ROADMAP first. Name is **April** (not DUO).

## Commands
`npm run dev` · `npx tsc --noEmit` · `npx eslint` · `npx next build` · `node --test src/features/progression/room-level.test.ts`
Dev without a real Supabase: `node scripts/dev/fake-supabase.mjs` (PGlite, no Realtime, so the room polls), then run the app with NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_fake. `?hour=22` on /home forces the light in dev; `?level=7` previews a room level (unlocks, couch, fern). Tests: `npm test`.
Shared room: clients never write `room_actors`; they call `world_*` RPCs. Renderer only draws `WorldClient` state.

## Conventions
- Strict TS. Feature logic in `src/features/<domain>`; `server.ts` (server-only reads), `actions.ts` (Server Actions, validate with zod).
- Next 16: use `src/proxy.ts`, not middleware; wrap request-time data in `<Suspense>`; no `searchParams` in static shells; check `node_modules/next/dist/docs/` first.
- Server Supabase client reads `cookies()` first (keeps callers request-time).
- Never trust the client for XP, results, achievements; mutate those via security-definer SQL / server code. Never expose service-role key.
- Every new table: RLS + tests. Schema changes = new numbered migration, never edit applied ones.
- No fake UI: unbuilt features use `ComingSoon`; mock data only in `lib/dev`.
- Pixel art: add a painter to `renderer/sprites.ts` per catalog key; keep room coords in 320x180 space.
- Honour reduced motion. Lazy-load Phaser/editors.
- Verify visually with headless Chrome screenshots for UI work; run SQL against PGlite for migrations.
