const GAMES: { kind: string; name: string; levels: [string, string][] }[] = [
  { kind: "tt", name: "Tents and Trees", levels: [["easy", "6x6"], ["medium", "8x8"], ["hard", "10x10"]] },
  { kind: "sd", name: "Sudoku", levels: [["mini", "Mini"], ["easy", "Easy"], ["medium", "Medium"], ["hard", "Hard"]] },
];

const fmt = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;

/** Puzzle Nook: how many you have solved, and your fastest time at each size. */
export function PuzzleShelf({ rows }: { rows: { kind: string; diff: string; mode: string; secs: number }[] }) {
  return (
    <section aria-labelledby="pz-shelf" className="mt-6 max-w-[40rem] rounded-xl bg-paper p-4 shadow-soft ring-1 ring-linen">
      <h2 id="pz-shelf" className="font-display text-xl font-semibold">
        Puzzle Nook
      </h2>
      <p className="text-sm text-ink-soft">Puzzles you two have solved, and your fastest times.</p>
      {rows.length === 0 ? (
        <p className="mt-3 rounded-lg bg-linen/60 p-3 text-sm text-ink-soft">Nothing here yet. Solve a Tents and Trees or a Sudoku in the Arcade.</p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {GAMES.map((g) => {
            const mine = rows.filter((r) => r.kind === g.kind);
            return (
              <div key={g.kind} className="rounded-lg bg-linen/50 p-3">
                <p className="font-bold">
                  {g.name} <span className="font-normal text-ink-soft">· {mine.length} solved</span>
                </p>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {g.levels.map(([d, label]) => {
                    const at = mine.filter((r) => r.diff === d);
                    return (
                      <li key={d} className="flex justify-between">
                        <span>{label}</span>
                        <span className="tabular-nums text-ink-soft">{at.length ? `${at.length} · best ${fmt(Math.min(...at.map((r) => r.secs)))}` : "-"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
