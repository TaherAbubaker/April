"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export interface FormState {
  error?: string;
  notice?: string;
}

const signInSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const signUpSchema = z.object({
  displayName: z.string().trim().min(1, "Tell us what to call you.").max(40, "Keep your name under 40 characters."),
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters."),
  inviteCode: z.string().trim().max(40).optional(),
});

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form and try again.";
}

export async function signInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    // Same message for wrong password and unknown email: don't reveal which accounts exist.
    return { error: "That email and password don't match." };
  }
  redirect("/home");
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    displayName: formData.get("displayName"),
    email: formData.get("email"),
    password: formData.get("password"),
    inviteCode: formData.get("inviteCode") ?? "",
  });
  if (!parsed.success) return { error: firstIssue(parsed.error) };
  const { displayName, email, password } = parsed.data;
  const inviteCode = parsed.data.inviteCode ?? "";

  const supabase = await createClient();

  // Friendly pre-check. The database trigger is the real gate and cannot be bypassed.
  const { data: needsOwner, error: setupError } = await supabase.rpc("needs_owner_setup");
  if (setupError) return { error: "We couldn't reach April's database. Try again in a moment." };

  if (!needsOwner) {
    if (!inviteCode) return { error: "April is invitation-only. Enter the code you were given." };
    const { data: valid, error: inviteError } = await supabase.rpc("check_invitation", { p_code: inviteCode });
    if (inviteError) return { error: "We couldn't check that code. Try again in a moment." };
    if (!valid) return { error: "That invitation code isn't valid, or it has expired or been used." };
  }

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName, invite_code: inviteCode } },
  });

  if (error) {
    if (/already registered|already been registered/i.test(error.message)) {
      return { error: "That email already has an account. Try signing in instead." };
    }
    if (/database error/i.test(error.message)) {
      return { error: "We couldn't create your account. Ask for a fresh invitation code and try again." };
    }
    return { error: error.message };
  }

  if (!data.session) {
    return { notice: "Almost there! Check your email to confirm your address, then sign in." };
  }
  redirect("/home");
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
