import { Trophy, Lock } from "lucide-react";
import { Card, CardTitle } from "@/components/ui/card";
import { timeAgo } from "@/features/arcade/format";
import { achievements, gameName, playerLevel, rivalry, type Overview } from "@/features/progression/overview";

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)} className="h-3 overflow-hidden rounded-full bg-linen shadow-inset">
      <div className="h-full rounded-full bg-blossom transition-[width] duration-500" style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

export function PlayerLevels({ o, meId }: { o: Overview; meId: string }) {
  return (
    <Card>
      <CardTitle>You two</CardTitle>
      {o.players.length === 0 ? <p className="mt-3 text-sm text-ink-soft">Nobody here yet.</p> : null}
      <ul className="mt-4 grid gap-5">
        {o.players.map((p) => {
          const lv = playerLevel(p.gameXp);
          return (
            <li key={p.id}>
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-display text-lg font-semibold text-ink">{p.id === meId ? `${p.name} (you)` : p.name}</p>
                <p className="font-pixel text-xl font-semibold text-rose-deep">Lv {lv.level}</p>
              </div>
              <div className="mt-2"><Bar value={lv.span ? lv.into / lv.span : 0} label={`${p.name} XP to next level`} /></div>
              <p className="mt-1 text-sm text-ink-soft">
                {lv.into} / {lv.span} XP to level {lv.level + 1} · {p.wins} {p.wins === 1 ? "win" : "wins"} from {p.played} {p.played === 1 ? "game" : "games"}
                {p.bestStreak > 1 ? ` · best streak ${p.bestStreak}` : ""}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-xs text-ink-soft">Player XP is what you earn from playing and winning games, up to 100 a night each.</p>
    </Card>
  );
}

export function RivalryCard({ o, meId }: { o: Overview; meId: string }) {
  const r = rivalry(o);
  const name = (id: string | null) => o.players.find((p) => p.id === id)?.name ?? "";
  const headline =
    r.total === 0 ? "No games yet." : r.leaderId === null ? "All square." : `${r.leaderId === meId ? "You lead" : `${name(r.leaderId)} leads`} by ${r.lead}.`;
  return (
    <Card>
      <CardTitle>The rivalry</CardTitle>
      <p className="mt-3 font-display text-2xl font-semibold text-ink">{headline}</p>
      <p className="mt-1 text-sm text-ink-soft">
        {r.total} {r.total === 1 ? "game" : "games"} finished{r.draws ? `, ${r.draws} drawn` : ""}
        {r.favourite ? ` · most played: ${gameName(r.favourite.game)}` : ""}
      </p>
      {o.games.length > 0 ? (
        <ul className="mt-4 grid gap-1.5 text-sm">
          {o.games.map((g) => (
            <li key={g.game} className="flex items-center justify-between gap-3 rounded-lg bg-linen/60 px-3 py-2">
              <span className="font-semibold text-ink">{gameName(g.game)}</span>
              <span className="text-ink-soft">
                {o.players.map((p) => `${p.name} ${g.wins[p.id] ?? 0}`).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

export function MatchHistory({ o, meId }: { o: Overview; meId: string }) {
  const nameOf = (id: string | null) => (id === null ? null : id === meId ? "You" : (o.players.find((p) => p.id === id)?.name ?? "Someone"));
  return (
    <Card>
      <CardTitle>Match history</CardTitle>
      {o.history.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">Every finished game lands here.</p>
      ) : (
        <ul className="mt-3 divide-y divide-linen-deep">
          {o.history.map((h) => (
            <li key={h.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="font-semibold text-ink">{gameName(h.game)}</span>
              <span className="text-ink-soft">
                {nameOf(h.winner) ? `${nameOf(h.winner)} won` : "Draw"} · {timeAgo(h.at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function AchievementGrid({ o }: { o: Overview }) {
  const list = achievements(o);
  const done = list.filter((a) => a.done).length;
  return (
    <Card className="lg:col-span-2">
      <CardTitle>Achievements</CardTitle>
      <p className="mt-1 text-sm text-ink-soft">{done} of {list.length} earned, all from real games and nights.</p>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((a) => (
          <li key={a.key} className={`rounded-xl p-3 ring-1 ${a.done ? "bg-blossom/20 ring-blossom" : "bg-linen/50 ring-linen-deep"}`}>
            <div className="flex items-center gap-2">
              {a.done ? <Trophy aria-hidden className="size-4 text-rose-deep" /> : <Lock aria-hidden className="size-4 text-ink-soft" />}
              <p className="font-semibold text-ink">{a.title}</p>
              {a.done ? <span className="sr-only">(earned)</span> : null}
            </div>
            <p className="mt-0.5 text-xs text-ink-soft">{a.hint}</p>
            {!a.done ? <div className="mt-2"><Bar value={a.progress} label={`${a.title} progress`} /></div> : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
