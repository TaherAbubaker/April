import { endingCount, STORIES } from "@/features/arcade/dungeon";

/** Dungeon Tales: the endings you have found, story by story. Unfound endings stay hidden. */
export function TalesShelf({ rows }: { rows: { story: string; ending: string; kind: string; title: string }[] }) {
  const played = STORIES.filter((st) => rows.some((r) => r.story === st.key));
  return (
    <section aria-labelledby="dg-tales" className="mt-6 max-w-[40rem] rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <h2 id="dg-tales" className="font-display text-xl font-semibold">
        Dungeon Tales endings
      </h2>
      <p className="text-sm text-ink-soft">Every ending you two have found.</p>
      {played.length === 0 ? (
        <p className="mt-3 rounded-lg bg-linen/60 p-3 text-sm text-ink-soft">Nothing here yet. Finish a story in the Arcade and its ending will be kept here.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {played.map((st) => {
            const mine = rows.filter((r) => r.story === st.key);
            const total = endingCount(st);
            return (
              <li key={st.key} className="rounded-lg bg-linen/50 p-3">
                <p className="font-bold">
                  {st.title} <span className="font-normal text-ink-soft">· {mine.filter((r) => r.kind !== "bad").length} of {total}</span>
                </p>
                <ul className="mt-1 flex flex-wrap gap-1.5">
                  {mine.map((r) => (
                    <li key={r.ending} className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${r.kind === "good" ? "bg-leaf/25" : r.kind === "bittersweet" ? "bg-sun/30" : "bg-ink/10"}`}>{r.title}</li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
