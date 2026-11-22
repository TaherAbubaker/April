import { redirect } from "next/navigation";

// The proxy normally handles this; kept as a safe fallback.
export default function Root() {
  redirect("/home");
}
