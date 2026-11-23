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

## Planned
Chat, games/match results, progression/achievements/rivalry, interactions, studio, memories — added per milestone.
