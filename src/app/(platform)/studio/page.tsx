import type { Metadata } from "next";
import { ComingSoon } from "@/components/ui/coming-soon";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Studio" };

export default function StudioPage() {
  return (
    <>
      <PageHeader title="Studio" subtitle="Make things together." />
      <ComingSoon
        milestone={7}
        summary="Collaborative creativity, with saved projects that show up on your photo wall and in your memories."
        planned={["Collage maker", "Wallpaper maker", "Shared drawing board", "Creative challenges"]}
      />
    </>
  );
}
