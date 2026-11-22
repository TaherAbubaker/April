export type RequestKind = "nudge" | "game_invite";
export type RequestStatus = "pending" | "accepted" | "declined" | "cancelled";

export interface RequestRow {
  id: string;
  from_user: string;
  kind: RequestKind;
  payload: Record<string, unknown>;
  status: RequestStatus;
  created_at: string;
  expires_at: string;
}

export interface AppRequest {
  id: string;
  fromUser: string;
  kind: RequestKind;
  payload: Record<string, unknown>;
  status: RequestStatus;
  createdAt: string;
  expiresAt: string;
}

export const REQUEST_COLUMNS = "id, from_user, kind, payload, status, created_at, expires_at";

export function fromRow(row: RequestRow): AppRequest {
  return {
    id: row.id,
    fromUser: row.from_user,
    kind: row.kind,
    payload: row.payload ?? {},
    status: row.status,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/** A request still waiting for an answer. Expiry is judged by the clock, since nothing rewrites old rows. */
export function isOpen(r: AppRequest, nowMs: number): boolean {
  return r.status === "pending" && Date.parse(r.expiresAt) > nowMs;
}

export function upsertRequest(list: readonly AppRequest[], next: AppRequest): AppRequest[] {
  return [...list.filter((r) => r.id !== next.id), next].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function requestErrorText(message: string): string {
  if (message.includes("slow_down")) return "Easy, you just did that.";
  if (message.includes("no_partner")) return "Your person hasn't joined yet.";
  if (message.includes("request_closed")) return "That one's already taken care of.";
  return "Couldn't do that. Try again.";
}
