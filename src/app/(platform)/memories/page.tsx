import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/coming-soon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Memories" };

export default function MemoriesPage() {
  return (
    <>
      <PageHeader title="Memories" subtitle="Keep the moments that matter." />
      <ComingSoon
        milestone={8}
        summary="Your scrapbook, timeline and time capsules. The bookshelf, photo wall and calendar in your room will open this."
        planned={["Shared scrapbook", "Timeline", "Time capsules", "Monthly recaps"]}
      />
    </>
  );
}
