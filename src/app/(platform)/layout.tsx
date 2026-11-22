import { Suspense, type ReactNode } from "react";
import { AppShell, ShellSkeleton } from "@/components/layout/app-shell";
import { getAppContext, getUserSettings } from "@/features/identity/server";

async function AuthedShell({ children }: { children: ReactNode }) {
  const [context, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  return (
    <AppShell context={context} reduceMotion={settings.reduceMotion}>
      {children}
    </AppShell>
  );
}

export default function PlatformLayout({ children }: { children: ReactNode }) {
  // Session reads are request-time, so the signed-in shell streams in behind a boundary.
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AuthedShell>{children}</AuthedShell>
    </Suspense>
  );
}
