import { LittleObject } from "@/components/arcade/little-art";
import type { LtShelfRow } from "@/features/arcade/classics";
import { objectName } from "@/features/arcade/little-things";

/** The Little Things shelf: every round you have played, two small objects side by side. */
export function LittleShelf({ rows, names }: { rows: LtShelfRow[]; names: Record<string, string> }) {
  return (
    <section aria-labelledby="lt-shelf" className="mt-6 max-w-[40rem] rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <h2 id="lt-shelf" className="font-display text-xl font-semibold">
        Little Things
      </h2>
      <p className="text-sm text-ink-soft">Every round of the game, kept on a shelf.{rows.length ? ` ${rows.length} so far.` : ""}</p>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-lg bg-linen/60 p-3 text-sm text-ink-soft">Nothing here yet. Play Little Things in the Arcade and each round will be placed here.</p>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg bg-[#fbf1dc] p-3 ring-1 ring-linen">
              <p className="text-sm font-bold">{r.theme}</p>
              {r.same ? <p className="text-xs font-bold text-rose">The very same thing</p> : null}
              <div className="mt-2 flex items-start gap-3">
                {[
                  { id: r.user_a, obj: r.obj_a, why: r.why_a },
                  { id: r.user_b, obj: r.obj_b, why: r.why_b },
                ].map((p) => (
                  <div key={p.id} className="flex w-1/2 flex-col items-center gap-1 text-center">
                    <LittleObject obj={p.obj} size={56} />
                    <p className="text-xs font-bold">{objectName(p.obj)}</p>
                    <p className="text-[0.7rem] text-ink-soft">{names[p.id] ?? "Someone"}</p>
                    {p.why ? <p className="text-xs italic">“{p.why}”</p> : null}
                  </div>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
