import ash from "./stories/ash-pass.json";
import karrow from "./stories/karrow-deep.json";
import marrow from "./stories/marrow-ship.json";
import type { Story } from "./validate";

/** Newest stories go at the end. The order here is the order on the lounge card. */
export const STORIES = [karrow, ash, marrow] as unknown as Story[];
export const storyByKey = (k: string | null | undefined): Story | undefined => STORIES.find((s) => s.key === k);
export const endingCount = (st: Story): number => Object.entries(st.scenes).filter(([id, sc]) => sc.end && id !== st.defeat).length;
