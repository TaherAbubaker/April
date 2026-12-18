import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Creation, Gift } from "./types";

/** Everything on the Studio shelf that the caller may see (RLS hides private work and unopened gifts). */
export async function getStudio(): Promise<{ creations: Creation[]; gifts: Gift[] }> {
  await connection();
  const supabase = await createClient();
  const [cr, gf] = await Promise.all([
    supabase.from("creations").select("id, kind, title, created_by, owner, turn, status, updated_at, data").order("updated_at", { ascending: false }),
    supabase.from("creation_gifts").select("id, creation_id, from_user, to_user, note, sent_at, opened_at").order("sent_at", { ascending: false }),
  ]);
  return {
    creations: (cr.data ?? []).map((r) => ({
      id: r.id,
      kind: r.kind as Creation["kind"],
      title: r.title,
      createdBy: r.created_by,
      owner: r.owner,
      turn: r.turn,
      status: r.status as Creation["status"],
      updatedAt: r.updated_at,
      data: r.data as Creation["data"],
    })),
    gifts: (gf.data ?? []).map((g) => ({ id: g.id, creationId: g.creation_id, from: g.from_user, to: g.to_user, note: g.note, sentAt: g.sent_at, openedAt: g.opened_at })),
  };
}
