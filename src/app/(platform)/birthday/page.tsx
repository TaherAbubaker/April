import type { Metadata } from "next";
import { BirthdayGate } from "@/components/birthday/birthday-gate";

export const metadata: Metadata = { title: "Birthday Room", robots: { index: false } };

/** Nothing about the room is rendered on the server: the page is a lock until the database accepts the password. */
export default function BirthdayPage() {
  return <BirthdayGate />;
}
