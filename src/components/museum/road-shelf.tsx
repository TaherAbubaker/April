import { OD_ENDINGS } from "@/features/arcade/oddments/endings";

type LrRow = { mode: string; ok: boolean; winner: string | null; turns: number; gates: number; hero_a: string | null; hero_b: string | null };
type OdRow = { mode: string; ending: string; trinkets: number; hearts: number; winner: string | null };

const cap = (t: string | null) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : "?");

/** The Long Road and the Land of Oddments: what you two have finished together. */
export function RoadShelf({ roads, oddments, know, stars, names }: { roads: LrRow[]; oddments: OdRow[]; know: { score: number; total: number }[]; stars: { score: number; storms: number }[]; names: Record<string, string> }) {
  const coop = roads.filter((r) => r.mode === "coop" && r.ok);
  const fastest = coop.length ? Math.min(...coop.map((r) => r.turns)) : null;
  const rival = roads.filter((r) => r.mode === "rival" && r.winner);
  const feasts = oddments.filter((o) => o.ending === "feast").length;
  const seen = [...new Set(oddments.map((o) => o.ending))].filter((e) => OD_ENDINGS[e]);
  return (
    <section aria-labelledby="road-shelf" className="mt-6 max-w-[40rem] rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <h2 id="road-shelf" className="font-display text-xl font-semibold">Together games</h2>
      <p className="text-sm text-ink-soft">The journeys and odd little quests you finished together.</p>
      {roads.length === 0 && oddments.length === 0 && know.length === 0 && stars.length === 0 ? (
        <p className="mt-3 rounded-lg bg-linen/60 p-3 text-sm text-ink-soft">Nothing here yet. Walk The Long Road or visit the Land of Oddments in the Arcade.</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg bg-linen/50 p-3">
            <p className="font-bold">The Long Road <span className="font-normal text-ink-soft">· {roads.length} journeys</span></p>
            <ul className="mt-1 space-y-0.5 text-sm">
              <li className="flex justify-between"><span>Co-op wins</span><span className="tabular-nums text-ink-soft">{coop.length}</span></li>
              <li className="flex justify-between"><span>Fastest co-op win</span><span className="tabular-nums text-ink-soft">{fastest ? `${fastest} turns` : "-"}</span></li>
              <li className="flex justify-between"><span>Rival wins</span><span className="tabular-nums text-ink-soft">{Object.entries(names).map(([id, n]) => `${n} ${rival.filter((r) => r.winner === id).length}`).join(" · ")}</span></li>
              <li className="flex justify-between"><span>Gates cleared (best)</span><span className="tabular-nums text-ink-soft">{roads.length ? `${Math.max(...roads.map((r) => r.gates))} of 3` : "-"}</span></li>
            </ul>
            {coop[0] ? <p className="mt-1 text-xs text-ink-soft">Latest win: {cap(coop[0].hero_a)} and {cap(coop[0].hero_b)}</p> : null}
          </div>
          <div className="rounded-lg bg-linen/50 p-3">
            <p className="font-bold">The Land of Oddments <span className="font-normal text-ink-soft">· {oddments.length} quests</span></p>
            <ul className="mt-1 space-y-0.5 text-sm">
              <li className="flex justify-between"><span>Great Pie Feasts</span><span className="tabular-nums text-ink-soft">{feasts}</span></li>
              <li className="flex justify-between"><span>Most trinkets</span><span className="tabular-nums text-ink-soft">{oddments.length ? `${Math.max(...oddments.map((o) => o.trinkets))} of 5` : "-"}</span></li>
            </ul>
            {seen.length ? <p className="mt-1 text-xs text-ink-soft">Endings found: {seen.map((e) => OD_ENDINGS[e].title).join(", ")}</p> : null}
          </div>
          <div className="rounded-lg bg-linen/50 p-3 sm:col-span-2">
            <p className="font-bold">Starlight <span className="font-normal text-ink-soft">· {stars.length} nights</span></p>
            <ul className="mt-1 space-y-0.5 text-sm">
              <li className="flex justify-between"><span>Best sky</span><span className="tabular-nums text-ink-soft">{stars.length ? `${Math.max(...stars.map((x) => x.score))} of 25` : "-"}</span></li>
              <li className="flex justify-between"><span>Perfect skies</span><span className="tabular-nums text-ink-soft">{stars.filter((x) => x.score === 25).length}</span></li>
            </ul>
          </div>
          <div className="rounded-lg bg-linen/50 p-3 sm:col-span-2">
            <p className="font-bold">Know Your Person <span className="font-normal text-ink-soft">· {know.length} games</span></p>
            <ul className="mt-1 space-y-0.5 text-sm">
              <li className="flex justify-between"><span>Best score</span><span className="tabular-nums text-ink-soft">{know.length ? `${Math.max(...know.map((k) => k.score))} of ${know[0].total}` : "-"}</span></li>
              <li className="flex justify-between"><span>Latest score</span><span className="tabular-nums text-ink-soft">{know[0] ? `${know[0].score} of ${know[0].total}` : "-"}</span></li>
            </ul>
          </div>
        </div>
      )}
    </section>
  );
}
