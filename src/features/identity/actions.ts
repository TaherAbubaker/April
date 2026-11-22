"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/features/auth/actions";

export interface InviteState extends FormState {
  code?: string;
}

export async function updateDisplayNameAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.string().trim().min(1, "Name can't be empty.").max(40, "Keep it under 40 characters.").safeParse(formData.get("displayName"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid name." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "You're signed out. Sign in again." };

  const { error } = await supabase.from("profiles").update({ display_name: parsed.data }).eq("id", user.id);
  if (error) return { error: "We couldn't save that. Try again." };

  revalidatePath("/", "layout");
  return { notice: "Saved." };
}

export async function setReduceMotionAction(formData: FormData): Promise<void> {
  const reduce = formData.get("reduceMotion") === "on";

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  const { error } = await supabase.from("user_settings").update({ reduce_motion: reduce }).eq("user_id", user.id);
  if (error) throw new Error(`Could not save motion preference: ${error.message}`);
  revalidatePath("/", "layout");
}

export async function createInvitationAction(): Promise<InviteState> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_invitation");

  if (error) {
    if (error.message.includes("room_full")) return { error: "Your room already has two people. No invitation needed." };
    if (error.message.includes("owner_only")) return { error: "Only the person who set up April can create invitations." };
    return { error: "We couldn't create an invitation. Try again in a moment." };
  }
  return { code: String(data), notice: "Invitation created. It works once and expires in 7 days." };
}
