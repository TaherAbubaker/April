import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/coming-soon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Play" };

export default function PlayPage() {
  return (
    <>
      <PageHeader title="Play" subtitle="Games for two, with real-time sync and server-checked results." />
      <ComingSoon
        milestone={5}
        summary="The game platform comes after chat and the interaction engine, so every game launches with invitations, rematches and live effects already in place."
        planned={["Spot the Difference", "Tic-Tac-Toe", "Connect Four", "Memory Matching", "Quick Reaction Challenge", "Guess the Drawing"]}
      />
    </>
  );
}
