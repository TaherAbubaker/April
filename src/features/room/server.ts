import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { isRoomInteraction, parseSeats, type PlacedItem, type RoomArea, type RoomState } from "./types";

/** Loads a room, its progression, and its placed furniture (joined with the catalog). */
export const getRoomState = cache(async (roomId: string, area: RoomArea = "home"): Promise<RoomState> => {
  const supabase = await createClient();

  const [roomRes, progressRes, furnitureRes, catalogRes, accessoryRes] = await Promise.all([
    supabase.from("shared_rooms").select("id, name, wall_key, floor_key, lamp_on, fern_watered_at, fern_waterings, cat_accessory").eq("id", roomId).single(),
    supabase.from("room_progression").select("xp").eq("room_id", roomId).single(),
    supabase.from("room_furniture").select("id, item_key, x, y, layer, flipped").eq("room_id", roomId).eq("area", area),
    supabase.from("furniture_catalog").select("key, name, placement, width, height, interaction, seats"),
    supabase.from("cat_accessories").select("key, name, min_room_level").order("min_room_level", { ascending: true }),
  ]);

  if (roomRes.error) throw new Error(`Could not load room: ${roomRes.error.message}`);
  if (progressRes.error) throw new Error(`Could not load room progress: ${progressRes.error.message}`);
  if (furnitureRes.error) throw new Error(`Could not load furniture: ${furnitureRes.error.message}`);
  if (catalogRes.error) throw new Error(`Could not load furniture catalog: ${catalogRes.error.message}`);

  if (accessoryRes.error) throw new Error(`Could not load cat accessories: ${accessoryRes.error.message}`);

  const catalog = new Map(catalogRes.data.map((c) => [c.key, c]));

  const furniture: PlacedItem[] = [];
  for (const row of furnitureRes.data) {
    const def = catalog.get(row.item_key);
    if (!def) continue; // catalog row removed; skip rather than crash the whole room
    furniture.push({
      id: row.id,
      key: row.item_key,
      name: def.name,
      placement: def.placement as "floor" | "wall",
      x: row.x,
      y: row.y,
      layer: row.layer,
      flipped: row.flipped,
      width: def.width,
      height: def.height,
      interaction: isRoomInteraction(def.interaction) ? def.interaction : null,
      seats: parseSeats(def.seats),
    });
  }

  return {
    id: roomRes.data.id,
    area,
    name: area === "arcade" ? "The Arcade" : area === "museum" ? "The Museum" : area === "birthday" ? "The Birthday Room" : roomRes.data.name,
    wallKey: area === "arcade" ? "arcade_wall" : area === "museum" ? "museum_wall" : area === "birthday" ? "birthday_wall" : roomRes.data.wall_key,
    floorKey: area === "arcade" ? "arcade_floor" : area === "museum" ? "museum_floor" : area === "birthday" ? "birthday_floor" : roomRes.data.floor_key,
    xp: progressRes.data.xp,
    life: {
      lampOn: roomRes.data.lamp_on,
      fernWateredAt: roomRes.data.fern_watered_at,
      fernWaterings: roomRes.data.fern_waterings,
      catAccessory: roomRes.data.cat_accessory,
      xp: progressRes.data.xp,
    },
    catAccessories: accessoryRes.data.map((a) => ({ key: a.key, name: a.name, minLevel: a.min_room_level })),
    furniture,
  };
});
