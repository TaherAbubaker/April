# April — Realtime events
Not implemented yet (Milestone 3+). Rules: Presence for online status; Broadcast for ephemeral interaction; DB changes for durable data. Broadcast is never authoritative for games. All event types validated against a typed registry (planned `src/lib/realtime`).
Live: `room_actors` changes (shared characters + cat) and room presence on channel `april-room:<roomId>`. Also: `room_furniture` changes are published via `supabase_realtime`.
- Chat: `messages` INSERT and `room_members` UPDATE (read receipts) via postgres_changes; `typing` is an ephemeral broadcast on `april-chat:<roomId>` (never authoritative). The client polls every 4 s as a fallback and refreshes on reconnect/visibility.
- Requests: `requests` INSERT/UPDATE via postgres_changes on `april-requests:<roomId>`; polled every 5 s as a fallback. Incoming requests render in `RequestsProvider` anywhere in the app.
- Room life: `shared_rooms` UPDATE on `april-life:<roomId>` (lamp, fern); polled every 5 s. The scene plays droplets whenever `fern_watered_at` changes, so both devices see it.
- Music: presence on `april-music:<roomId>` carrying `{listening}` so each device can show when you're listening together. Playback itself is local to each device and always started by a click; nothing about the song is stored in the database.
