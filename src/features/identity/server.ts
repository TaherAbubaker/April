import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { parseAvatarConfig, type Person } from "@/features/room/types";

export interface Viewer extends Person {
  isOwner: boolean;
  roomId: string;
}

export interface AppContext {
  viewer: Viewer;
  /** The other person in the room, or null until they've accepted the invitation. */
  partner: Person | null;
}

/**
 * Resolves who is signed in, their room, and their partner. Redirects to /login when signed out.
 * Memoised per request. Row Level Security guarantees we only ever see our own room.
 */
export const getAppContext = cache(async (): Promise<AppContext> => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profiles, error: profilesError }, { data: membership, error: membershipError }] =
    await Promise.all([
      supabase.from("profiles").select("id, display_name, is_owner, avatar_config"),
      supabase.from("room_members").select("room_id, user_id"),
    ]);

  if (profilesError) throw new Error(`Could not load profiles: ${profilesError.message}`);
  if (membershipError) throw new Error(`Could not load room membership: ${membershipError.message}`);

  const me = profiles?.find((p) => p.id === user.id);
  const myMembership = membership?.find((m) => m.user_id === user.id);
  if (!me || !myMembership) {
    // Auth user exists but the signup trigger didn't produce a profile/room: surface it loudly.
    throw new Error("Your account has no April profile. Ask the owner for a fresh invitation.");
  }

  const other = profiles?.find((p) => p.id !== user.id);

  return {
    viewer: {
      id: me.id,
      displayName: me.display_name,
      isOwner: me.is_owner,
      roomId: myMembership.room_id,
      avatar: parseAvatarConfig(me.avatar_config),
    },
    partner: other
      ? { id: other.id, displayName: other.display_name, avatar: parseAvatarConfig(other.avatar_config) }
      : null,
  };
});

export interface UserSettings {
  reduceMotion: boolean;
}

/** The signed-in user's saved comfort settings (RLS limits this to their own row). */
export const getUserSettings = cache(async (): Promise<UserSettings> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_settings").select("reduce_motion").single();
  if (error) throw new Error(`Could not load settings: ${error.message}`);
  return { reduceMotion: data.reduce_motion };
});
