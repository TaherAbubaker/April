import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-display text-2xl font-semibold">Welcome back</h1>
      <p className="mt-1 text-ink-soft">Sign in to your room.</p>
      <div className="mt-6">
        <LoginForm />
      </div>
      <p className="mt-6 text-center text-sm text-ink-soft">
        Have an invitation?{" "}
        <Link href="/register" className="font-bold text-rose underline decoration-2 underline-offset-2">
          Create your account
        </Link>
      </p>
    </>
  );
}
