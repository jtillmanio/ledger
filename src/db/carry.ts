import { endedQuarterInHand } from "@/db/plan-queries";
import { carryEndedQuarter, type QuarterCarry } from "@/db/plan-quarter-writes";

/**
 * The carry a page's server render runs (task 5.35, TASK-213 and TASK-214, D-210): a quarter that has ended hands its books
 * in hand to the one you're in on the first render, of the books dashboard, the Inbox or the plan page, on or after the new
 * quarter's first day. One cheap read says whether there is anything to carry (every other day it is the only cost);
 * the write re-reads under the plan lock, so two first renders carry once. Answers the carry (the toast's Undo takes its
 * `moves` back), or null when nothing was carried. `skip` is the one visit after the toast's Undo (`?carry=off`): the
 * books stay where the Undo put them until the next visit. A failure is logged and the page draws, as a dashboard must.
 */
export async function carryOnRender(userId: string, day: string, skip = false): Promise<QuarterCarry | null> {
  if (skip) return null;
  try {
    if (!(await endedQuarterInHand(userId, day))) return null;
    return await carryEndedQuarter(userId, day);
  } catch (e) {
    console.error("carryEndedQuarter failed", e);
    return null;
  }
}

/** A page's `?carry=` search param: only `off` means anything. */
export const carrySkipped = (v: string | string[] | undefined): boolean => v === "off";
