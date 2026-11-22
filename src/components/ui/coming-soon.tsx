import { Card, CardTitle } from "./card";

/**
 * Honest placeholder for a destination whose milestone hasn't shipped yet.
 * It says what is planned and when; it contains no controls that pretend to work.
 */
export function ComingSoon({ milestone, summary, planned }: { milestone: number; summary: string; planned: string[] }) {
  return (
    <Card className="max-w-2xl">
      <p className="font-pixel text-sm uppercase tracking-widest text-rose">Milestone {milestone}</p>
      <CardTitle className="mt-1 text-xl">Not built yet</CardTitle>
      <p className="mt-2 text-ink-soft">{summary}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {planned.map((item) => (
          <li key={item} className="rounded-md bg-cream px-3 py-2 text-sm font-semibold text-ink-soft shadow-inset">
            {item}
          </li>
        ))}
      </ul>
    </Card>
  );
}
