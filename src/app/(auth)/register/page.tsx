import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Create your account" };

async function needsOwnerSetup(): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("needs_owner_setup");
  if (error) throw new Error(`Could not check setup state: ${error.message}`);
  return data === true;
}

async function RegisterContent() {
  const ownerSetup = await needsOwnerSetup();
  return <RegisterForm ownerSetup={ownerSetup} />;
}

export default function RegisterPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Join April</h1>
      <p className="mt-1 text-ink-soft">April is private. You&apos;ll need an invitation code.</p>
      <div className="mt-6">
        <Suspense fallback={<div className="h-72 animate-pulse rounded-md bg-linen/60" aria-hidden="true" />}>
          <RegisterContent />
        </Suspense>
      </div>
      <p className="mt-6 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        <Link href="/login" className="font-bold text-rose underline decoration-2 underline-offset-2">
          Sign in
        </Link>
      </p>
    </>
  );
}
