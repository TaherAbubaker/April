import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex flex-col items-center gap-2 text-center">
        <Logo size={36} />
        <p className="text-ink-soft">A little world for two.</p>
      </div>
      <div className="rounded-xl border border-linen bg-paper/90 p-6 shadow-lift sm:p-8">{children}</div>
    </main>
  );
}
