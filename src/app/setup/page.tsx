import type { Metadata } from "next";
import { Card, CardTitle } from "@/components/ui/card";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Setup" };

const STEPS = [
  "Create a free project at supabase.com (or use an existing one).",
  "In Project Settings → API, copy the Project URL and the anon / publishable key.",
  "Copy .env.example to .env.local and fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
  "Apply the SQL in supabase/migrations/ (Supabase CLI: supabase db push, or paste each file into the SQL editor in order).",
  "Restart the dev server. You'll land on the sign-in page, and the first account you create becomes the owner.",
];

export default function SetupPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-5 py-10">
      <Logo size={36} />
      <Card>
        <CardTitle className="text-xl">April needs a Supabase project</CardTitle>
        <p className="mt-2 text-ink-soft">
          The Supabase environment variables aren&apos;t set yet, so there&apos;s nowhere to sign in. Here&apos;s what to do:
        </p>
        <ol className="mt-4 list-decimal space-y-2 pl-5 text-ink">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </Card>
    </main>
  );
}
