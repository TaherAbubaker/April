import type { Metadata } from "next";
import { Suspense } from "react";
import { EmojiStudio } from "@/components/arcade/emoji-studio";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { getAppContext, getUserSettings } from "@/features/identity/server";

export const metadata: Metadata = { title: "Emoji puzzles" };

async function Content() {
  const [{ viewer, partner }, settings] = await Promise.all([getAppContext(), getUserSettings()]);
  return <EmojiStudio me={viewer} partnerName={partner?.displayName ?? "your person"} reduceMotion={settings.reduceMotion} />;
}

export default function Page() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}
