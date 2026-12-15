/** A game can ask for the in-game chat button to step aside (Harbor Lights is played in silence, apart from the huddle). */
let quiet = false;
const listeners = new Set<() => void>();

export function setQuiet(v: boolean) {
  if (quiet === v) return;
  quiet = v;
  listeners.forEach((l) => l());
}
export const subscribeQuiet = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const getQuiet = () => quiet;
