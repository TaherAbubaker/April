"use client";

import { Eraser, Lightbulb, Pencil, Tent, TreePine } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BodyProps } from "@/components/arcade/sea-body";
import { classicErrorText, type PzState } from "@/features/arcade/classics";
import { sudokuConflicts, type SudokuSize } from "@/features/arcade/puzzles/sudoku";
import { tentsConflicts } from "@/features/arcade/puzzles/tents";
import { sfx } from "@/features/arcade/sfx";

/** Puzzle Nook: Tents and Trees, and Sudoku. One shared grid (split mode) or a grid each (race). The server checks every move. */

const fmt = (secs: number) => `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
const DIFF: Record<string, string> = { mini: "Mini", easy: "Easy", medium: "Medium", hard: "Hard" };

export function PuzzleBody(props: BodyProps<PzState>) {
  const { match, me, partner, refresh, supabase, reduceMotion } = props;
  const s = match.state;
  const race = s.mode === "race";
  const gridKey = race ? me.id : "shared";
  const serverGrid = s.grids[gridKey] ?? s.start;
  const [opt, setOpt] = useState<Record<number, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const [now, setNow] = useState(s.started_at);
  const done = s.phase === "done";

  // What you have put down this second shows at once; the server's word replaces it as soon as it answers.
  const grid = useMemo(() => {
    const cells = serverGrid.split("");
    for (const [i, v] of Object.entries(opt)) cells[Number(i)] = v;
    return cells.join("");
  }, [serverGrid, opt]);

  useEffect(() => {
    if (done) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [done]);
  const elapsed = done ? (s.secs ?? 0) : Math.max(0, Math.floor((now - s.started_at) / 1000));

  const put = useCallback(
    (cell: number, val: string) => {
      setNote(null);
      setOpt((o) => ({ ...o, [cell]: val }));
      void supabase
        .rpc("pz_set", { p_match: match.id, p_cell: cell, p_val: val })
        .then(async ({ error }) => {
          if (error) setNote(classicErrorText(error.message));
          await refresh?.();
          setOpt((o) => {
            const next = { ...o };
            delete next[cell];
            return next;
          });
        });
    },
    [supabase, match.id, refresh],
  );

  const hint = () => {
    setNote(null);
    void supabase.rpc("pz_hint", { p_match: match.id }).then(async ({ error }) => {
      if (error) setNote(classicErrorText(error.message));
      else sfx.sparkle();
      await refresh?.();
    });
  };

  const partnerGrid = race ? s.grids[partner.id] : null;
  const partnerCount = partnerGrid
    ? s.kind === "tt"
      ? partnerGrid.split("T").length - 1
      : partnerGrid.split("").filter((c, i) => c !== "." && s.start[i] === ".").length
    : 0;

  return (
    <div className="flex w-full max-w-xl flex-col items-center gap-3 pb-6">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 text-sm" data-noshot>
        <span className="rounded-full bg-white/10 px-3 py-1 font-bold">{DIFF[s.diff]} · {race ? "Race" : s.kind === "tt" ? "Split clues" : "Odd and Even"}</span>
        <span className="font-mono text-base font-bold tabular-nums" aria-label="Time">{fmt(elapsed)}</span>
        {!race && !done ? (
          <button type="button" onClick={hint} disabled={s.hints <= 0} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 font-bold hover:bg-white/20 disabled:opacity-40">
            <Lightbulb size={15} aria-hidden="true" /> Hint ({s.hints})
          </button>
        ) : race ? (
          <span className="text-xs text-cream/75">{partner.displayName}: {partnerCount} {s.kind === "tt" ? "tents" : "digits"}</span>
        ) : null}
      </div>

      {s.kind === "tt" ? (
        <TentsBoard s={s} grid={grid} meId={me.id} matchId={match.id} supabase={supabase} done={done} onPut={put} reduceMotion={reduceMotion} />
      ) : (
        <SudokuBoard s={s} grid={grid} meId={me.id} done={done} onPut={put} />
      )}

      <div className="min-h-6 text-center text-sm" data-noshot role="status">
        {note ? <span className="text-rose-200">{note}</span> : done ? <DoneLine s={s} me={me.id} partnerName={partner.displayName} /> : s.full ? <span>Every square is filled, but something is off. Look for a repeat.</span> : null}
      </div>
    </div>
  );
}

function DoneLine({ s, me, partnerName }: { s: PzState; me: string; partnerName: string }) {
  const who = s.mode === "race" ? (s.solved_by === me ? "You finished first" : `${partnerName} finished first`) : "Solved together";
  return <span className="font-bold text-gold">{who} in {fmt(s.secs ?? 0)}.</span>;
}

/* ---------------------------------------------------------------- Tents and Trees */

function TentsBoard({ s, grid, meId, matchId, supabase, done, onPut, reduceMotion }: {
  s: PzState; grid: string; meId: string; matchId: string; supabase: BodyProps<PzState>["supabase"]; done: boolean; onPut: (cell: number, val: string) => void; reduceMotion: boolean;
}) {
  const n = s.n;
  const [mine, setMine] = useState<{ rows?: number[]; cols?: number[] }>({});
  const seq = useRef(0);
  useEffect(() => {
    const id = ++seq.current;
    void supabase.rpc("pz_mine", { p_match: matchId }).then(({ data }) => {
      if (id === seq.current && data) setMine(data as { rows?: number[]; cols?: number[] });
    });
  }, [supabase, matchId, done, meId]);
  const rows = s.rows ?? mine.rows;
  const cols = s.cols ?? mine.cols;
  const bad = useMemo(() => tentsConflicts(s.start, grid.replaceAll("R", "."), rows ?? Array(n).fill(99), cols ?? Array(n).fill(99), n), [s.start, grid, rows, cols, n]);
  const rowCount = (r: number) => grid.slice(r * n, r * n + n).split("T").length - 1;
  const colCount = (c: number) => Array.from({ length: n }, (_, r) => grid[r * n + c]).filter((x) => x === "T").length;
  const clueClass = (have: number, want: number | undefined) =>
    want === undefined ? "border border-dashed border-white/25 text-white/30" : have > want ? "text-rose-300" : have === want ? "text-leaf" : "text-cream";

  const cycle = (i: number) => {
    if (done || s.start[i] === "R") return;
    const cur = grid[i];
    const next = cur === "." ? "T" : cur === "T" ? "g" : ".";
    sfx.tick();
    onPut(i, next);
  };

  return (
    <div className="w-full select-none" role="grid" aria-label="Tents and Trees board" style={{ maxWidth: 520 }}>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `1.6rem repeat(${n}, minmax(0, 1fr))` }}>
        <span />
        {Array.from({ length: n }, (_, c) => (
          <span key={c} className={`grid h-7 place-items-center rounded text-sm font-black ${clueClass(colCount(c), cols?.[c])}`}>{cols ? cols[c] : "?"}</span>
        ))}
        {Array.from({ length: n }, (_, r) => (
          <FragmentRow key={r}>
            <span className={`grid place-items-center rounded text-sm font-black ${clueClass(rowCount(r), rows?.[r])}`}>{rows ? rows[r] : "?"}</span>
            {Array.from({ length: n }, (_, c) => {
              const i = r * n + c;
              const v = grid[i];
              const tree = s.start[i] === "R";
              return (
                <button
                  key={c}
                  type="button"
                  role="gridcell"
                  aria-label={`Row ${r + 1}, column ${c + 1}: ${tree ? "tree" : v === "T" ? "tent" : v === "g" ? "grass" : "empty"}`}
                  disabled={tree || done}
                  onClick={() => cycle(i)}
                  className={`relative grid aspect-square place-items-center rounded-md transition-colors ${tree ? "bg-[#2c5a34]" : bad.has(i) ? "bg-rose-500/40 ring-1 ring-rose-300" : v === "T" ? "bg-[#d9a45a]/30" : "bg-[#3d7a46]/55 hover:bg-[#4a8c54]/70"} ${reduceMotion ? "" : "active:scale-95"}`}
                >
                  {tree ? <TreePine className="size-[68%] text-[#a8e0a0]" aria-hidden="true" /> : null}
                  {v === "T" ? <Tent className="size-[68%] text-[#ffd28a]" aria-hidden="true" /> : null}
                  {v === "g" ? <span className="size-1.5 rounded-full bg-[#b9e6a8]/70" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </FragmentRow>
        ))}
      </div>
      <p className="mt-2 text-center text-xs text-cream/70" data-noshot>
        {s.mode === "split" ? "You only see half the numbers. Ask them for the rest. " : ""}Tap once for a tent, twice for grass, three times to clear. Every tent sits beside its own tree, and no two tents touch, not even corners.
      </p>
    </div>
  );
}

function FragmentRow({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

/* ---------------------------------------------------------------- Sudoku */

function SudokuBoard({ s, grid, meId, done, onPut }: { s: PzState; grid: string; meId: string; done: boolean; onPut: (cell: number, val: string) => void }) {
  const n = s.n as SudokuSize;
  const bh = n === 9 ? 3 : 2;
  const bw = 3;
  const [sel, setSel] = useState<number | null>(null);
  const [pencil, setPencil] = useState(false);
  const [notes, setNotes] = useState<Record<number, number[]>>({});
  const par = s.parity?.[meId];
  const bad = useMemo(() => sudokuConflicts(grid, n), [grid, n]);
  const selDigit = sel !== null && grid[sel] !== "." ? grid[sel] : null;

  const mineToChange = useCallback(
    (cell: number) => {
      if (s.start[cell] !== ".") return false;
      const cur = grid[cell];
      if (par && cur !== "." && (Number(cur) % 2 === 1) !== (par === "odd")) return false;
      return true;
    },
    [s.start, grid, par],
  );
  const canType = useCallback((d: number) => !par || (d % 2 === 1) === (par === "odd"), [par]);

  const enter = useCallback(
    (d: number | null) => {
      if (done || sel === null || !mineToChange(sel)) return;
      if (d === null) {
        if (grid[sel] !== ".") { sfx.tick(); onPut(sel, "."); }
        else setNotes((m) => ({ ...m, [sel]: [] }));
        return;
      }
      if (!canType(d)) return;
      if (pencil && grid[sel] === ".") {
        setNotes((m) => {
          const cur = m[sel] ?? [];
          return { ...m, [sel]: cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort() };
        });
        return;
      }
      sfx.tick();
      setNotes((m) => ({ ...m, [sel]: [] }));
      onPut(sel, String(d));
    },
    [done, sel, mineToChange, canType, pencil, grid, onPut],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key) && Number(e.key) <= n) { enter(Number(e.key)); e.preventDefault(); }
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") { enter(null); e.preventDefault(); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowRight" || e.key === "ArrowUp" || e.key === "ArrowDown") {
        setSel((c) => {
          const cur = c ?? 0;
          const r = Math.floor(cur / n), col = cur % n;
          const nr = e.key === "ArrowUp" ? Math.max(0, r - 1) : e.key === "ArrowDown" ? Math.min(n - 1, r + 1) : r;
          const nc = e.key === "ArrowLeft" ? Math.max(0, col - 1) : e.key === "ArrowRight" ? Math.min(n - 1, col + 1) : col;
          return nr * n + nc;
        });
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enter, n]);

  return (
    <div className="flex w-full flex-col items-center gap-3 select-none">
      <div className="grid w-full overflow-hidden rounded-xl bg-[#e9e1d0] p-[3px] text-ink" role="grid" aria-label="Sudoku board" style={{ maxWidth: 480, gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gap: 1 }}>
        {Array.from({ length: n * n }, (_, i) => {
          const r = Math.floor(i / n), c = i % n;
          const given = s.start[i] !== ".";
          const v = grid[i];
          const selected = sel === i;
          const same = selDigit !== null && v === selDigit && !selected;
          const peer = sel !== null && !selected && (Math.floor(sel / n) === r || sel % n === c || (Math.floor(Math.floor(sel / n) / bh) === Math.floor(r / bh) && Math.floor((sel % n) / bw) === Math.floor(c / bw)));
          const boxRight = (c + 1) % bw === 0 && c !== n - 1;
          const boxBottom = (r + 1) % bh === 0 && r !== n - 1;
          return (
            <button
              key={i}
              type="button"
              role="gridcell"
              aria-label={`Row ${r + 1}, column ${c + 1}: ${v === "." ? "empty" : v}${given ? ", given" : ""}`}
              onClick={() => setSel(i)}
              className={`relative grid aspect-square place-items-center text-lg font-bold sm:text-2xl ${selected ? "bg-[#ffd28a]" : same ? "bg-[#f4c9a0]" : peer ? "bg-[#f3ead6]" : "bg-[#fbf6ea]"} ${bad.has(i) && v !== "." ? "text-rose-600" : given ? "text-ink" : "text-[#3a64a8]"}`}
              style={{ borderRight: boxRight ? "2px solid #6b5a46" : undefined, borderBottom: boxBottom ? "2px solid #6b5a46" : undefined }}
            >
              {v !== "." ? v : (notes[i] ?? []).length ? (
                <span className="grid h-full w-full grid-cols-3 place-items-center p-[1px] text-[9px] font-semibold leading-none text-ink/60 sm:text-[11px]">
                  {Array.from({ length: n }, (_, k) => <span key={k}>{(notes[i] ?? []).includes(k + 1) ? k + 1 : ""}</span>)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {!done ? (
        <div className="flex w-full max-w-[480px] flex-col items-center gap-2" data-noshot>
          <div className="grid w-full gap-1.5" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
            {Array.from({ length: n }, (_, k) => {
              const d = k + 1;
              const left = n - grid.split("").filter((x) => x === String(d)).length;
              return (
                <button key={d} type="button" disabled={!canType(d)} onClick={() => enter(d)} className="rounded-lg bg-white/15 py-2 text-lg font-black hover:bg-white/25 disabled:opacity-30" aria-label={`Digit ${d}`}>
                  {d}
                  <span className="block text-[10px] font-normal text-cream/60">{left} left</span>
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <button type="button" aria-pressed={pencil} onClick={() => setPencil((p) => !p)} className={`inline-flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-bold ${pencil ? "bg-rose text-white" : "bg-white/15"}`}><Pencil size={14} aria-hidden="true" /> Notes</button>
            <button type="button" onClick={() => enter(null)} className="inline-flex items-center gap-1 rounded-full bg-white/15 px-4 py-1.5 text-sm font-bold"><Eraser size={14} aria-hidden="true" /> Erase</button>
          </div>
          <p className="text-center text-xs text-cream/70">
            {par ? `You place the ${par} digits. Your partner places the ${par === "odd" ? "even" : "odd"} ones. Notes are only yours.` : "Each of you has your own board. First correct grid wins."}
          </p>
        </div>
      ) : null}
    </div>
  );
}
