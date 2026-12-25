// Checks a Dungeon Tales story file: every target exists, every scene can be
// reached, nothing dead-ends, and there are at least two different endings.
export interface Cond { flag?: string; flags?: string[]; notflag?: string; item?: string; notitem?: string; class?: string }
export interface Fx { hp?: number; give?: string[]; take?: string[]; set?: string[] }
export interface Check { stat: string; dc: number; aid?: string; pass: { to: string; fx?: Fx }; fail: { to: string; fx?: Fx } }
export interface Choice { id: string; text: string; to?: string; need?: Cond; fx?: Fx; check?: Check }
export interface Scene {
  title?: string; art?: string; text?: string[]; mode?: "lead" | "both"; fx?: Fx
  choices?: Choice[]; route?: { if?: Cond; to: string }[]; end?: { kind: string; title: string }
}
export interface Story { key: string; title: string; blurb: string; minutes: number; art: string; start: string; defeat: string; scenes: Record<string, Scene> }

export const STATS = ["might", "wits", "magic", "charm"];

export function targets(s: Scene): string[] {
  const out: string[] = [];
  for (const c of s.choices ?? []) {
    if (c.to) out.push(c.to);
    if (c.check) out.push(c.check.pass.to, c.check.fail.to);
  }
  for (const r of s.route ?? []) out.push(r.to);
  return out;
}

export function validate(st: Story): string[] {
  const errs: string[] = [];
  const ids = Object.keys(st.scenes);
  if (!st.scenes[st.start]) errs.push("missing start");
  if (!st.scenes[st.defeat]) errs.push("missing defeat");
  else if (!st.scenes[st.defeat].end) errs.push("defeat must be an ending");
  const reach = new Set<string>([st.defeat]);
  const stack = [st.start];
  while (stack.length) {
    const id = stack.pop()!;
    if (reach.has(id)) continue;
    reach.add(id);
    const sc = st.scenes[id];
    if (!sc) continue;
    for (const t of targets(sc)) {
      if (!st.scenes[t]) errs.push(`${id} -> unknown scene ${t}`);
      else stack.push(t);
    }
  }
  for (const id of ids) {
    const sc = st.scenes[id];
    if (!reach.has(id)) errs.push(`unreachable ${id}`);
    const hasOut = (sc.choices?.length ?? 0) > 0 || (sc.route?.length ?? 0) > 0;
    if (sc.end && hasOut) errs.push(`${id} is an ending but has exits`);
    if (!sc.end && !hasOut) errs.push(`${id} dead end`);
    if (!sc.end && sc.route && !sc.route.some((r) => !r.if)) errs.push(`${id} route has no fallback`);
    if (!sc.route && !sc.text?.length) errs.push(`${id} has no text`);
    if (sc.choices?.length && !sc.choices.some((c) => !c.need)) errs.push(`${id} has no choice that is always open`);
    const seen = new Set<string>();
    for (const c of sc.choices ?? []) {
      if (seen.has(c.id)) errs.push(`${id} duplicate choice ${c.id}`);
      seen.add(c.id);
      if (!c.to && !c.check) errs.push(`${id}/${c.id} goes nowhere`);
      if (c.check && !STATS.includes(c.check.stat)) errs.push(`${id}/${c.id} bad stat`);
    }
  }
  const ends = new Set<string>();
  for (const id of ids) {
    const e = st.scenes[id].end;
    if (e && reach.has(id) && id !== st.defeat) ends.add(id);
  }
  if (ends.size < 2) errs.push("needs at least two endings");
  return errs;
}
