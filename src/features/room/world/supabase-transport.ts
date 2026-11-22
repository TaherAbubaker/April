import type { SupabaseClient } from "@supabase/supabase-js";
import type { TransportHandlers, WorldTransport } from "./world-client.ts";
import type { ActorRow, WorldRpc } from "./types.ts";

/**
 * Connects a WorldClient to Supabase:
 *  - database changes on `room_actors` (durable world state) via Realtime postgres_changes
 *  - presence (who has the room open) on the same channel
 *  - actions as RPCs to the world_* functions, which validate everything server-side
 */
export function createSupabaseTransport(supabase: SupabaseClient, roomId: string, userId: string): WorldTransport {
  return {
    async fetchActors() {
      const { data, error } = await supabase.from("room_actors").select("*").eq("room_id", roomId);
      if (error) throw new Error(error.message);
      return (data ?? []) as ActorRow[];
    },

    async serverNow() {
      const { data, error } = await supabase.rpc("world_now");
      if (error) throw new Error(error.message);
      return Date.parse(String(data));
    },

    async rpc(name: WorldRpc, args?: Record<string, unknown>) {
      const { data, error } = await supabase.rpc(name, args ?? {});
      if (error) throw new Error(error.message);
      return data;
    },

    subscribe(handlers: TransportHandlers) {
      const channel = supabase.channel(`april-room:${roomId}`, { config: { presence: { key: userId } } });

      channel
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "room_actors", filter: `room_id=eq.${roomId}` },
          (payload) => {
            const type = payload.eventType as "INSERT" | "UPDATE" | "DELETE";
            const row = (type === "DELETE" ? payload.old : payload.new) as ActorRow;
            if (row && typeof row.id === "string") handlers.onChange(row, type);
          },
        )
        .on("presence", { event: "sync" }, () => {
          handlers.onPresence(Object.keys(channel.presenceState()));
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") {
            handlers.onStatus("live");
            void channel.track({ at: new Date().toISOString() });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            handlers.onStatus("down");
          }
        });

      return () => {
        void supabase.removeChannel(channel);
      };
    },
  };
}
