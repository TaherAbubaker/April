import { BraidPicture } from "@/components/arcade/braid-picture";
import type { MpBraidRow } from "@/features/arcade/classics";

/** Mirror Pond: the braid of every pond you have played, kept in the Museum. */
export function BraidShelf({ rows, names }: { rows: MpBraidRow[]; names: Record<string, string> }) {
  return (
    <section aria-labelledby="mp-braids" className="mt-6 max-w-[40rem] rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <h2 id="mp-braids" className="font-display text-xl font-semibold">
        Mirror Pond braids
      </h2>
      <p className="text-sm text-ink-soft">Both fireflies&apos; paths, woven together.{rows.length ? ` ${rows.length} so far.` : ""}</p>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-lg bg-linen/60 p-3 text-sm text-ink-soft">Nothing here yet. Play Mirror Pond in the Arcade and each pond will leave a braid.</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg bg-[#0f2733] p-2 text-center text-cream">
              <BraidPicture a={r.trails.a} b={r.trails.b} size={200} label={`The braid of ${names[r.user_a] ?? "one"} and ${names[r.user_b] ?? "two"}`} />
              <p className="mt-1 text-xs">
                {new Date(r.made_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · score {r.scores.total}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
