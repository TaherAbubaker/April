import "server-only";
import { createClient } from "@/lib/supabase/server";
import { fromRow, type ChatMessage, type MessageRow } from "./types";

export const INITIAL_MESSAGES = 50;

export interface ChatSnapshot {
  messages: ChatMessage[];
  /** When the other person last opened the chat (null if there is no partner yet). */
  partnerReadAt: string | null;
}

export async function getChatSnapshot(roomId: string, partnerId: string | null): Promise<ChatSnapshot> {
  const supabase = await createClient();
  const [msgs, members] = await Promise.all([
    supabase
      .from("messages")
      .select("id, client_id, sender_id, body, created_at, kind, meta")
      .eq("room_id", roomId)
      .order("created_at", { ascending: false })
      .limit(INITIAL_MESSAGES),
    supabase.from("room_members").select("user_id, chat_read_at").eq("room_id", roomId),
  ]);
  if (msgs.error) throw new Error(`Could not load messages: ${msgs.error.message}`);
  if (members.error) throw new Error(`Could not load read state: ${members.error.message}`);

  return {
    messages: (msgs.data as MessageRow[]).map(fromRow).reverse(),
    partnerReadAt: partnerId ? (members.data.find((m) => m.user_id === partnerId)?.chat_read_at ?? null) : null,
  };
}
