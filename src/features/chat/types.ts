export type MessageKind = "text" | "achievement" | "gif" | "sticker";

export interface ChatMessage {
  id: string;
  clientId: string;
  senderId: string;
  body: string;
  createdAt: string;
  /** "achievement" messages are posted by the server when something is earned; they show as a card. */
  kind: MessageKind;
  meta?: { key?: string; title?: string; hint?: string } | null;
  /** Only ever set on this device's own, not-yet-confirmed messages. */
  state?: "sending" | "failed";
}

export interface MessageRow {
  id: string;
  client_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  kind?: MessageKind;
  meta?: { key?: string; title?: string; hint?: string } | null;
}

export const MAX_MESSAGE_LENGTH = 2000;

export function fromRow(row: MessageRow): ChatMessage {
  return { id: row.id, clientId: row.client_id, senderId: row.sender_id, body: row.body, createdAt: row.created_at, kind: row.kind ?? "text", meta: row.meta ?? null };
}

/** Merges server messages into a list: dedupes by client id (so an optimistic message becomes the real one) and sorts by time. */
export function mergeMessages(current: readonly ChatMessage[], incoming: readonly ChatMessage[]): ChatMessage[] {
  const byClient = new Map<string, ChatMessage>();
  for (const m of current) byClient.set(m.clientId, m);
  for (const m of incoming) byClient.set(m.clientId, { ...m, state: undefined });
  return [...byClient.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

export function chatErrorText(message: string): string {
  if (message.includes("slow_down")) return "Slow down a little.";
  if (message.includes("message_too_long")) return "That message is too long.";
  if (message.includes("empty_message")) return "Write something first.";
  return "Couldn't send. Tap to retry.";
}
