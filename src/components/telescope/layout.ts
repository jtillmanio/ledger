/**
 * The telescope's geometry (docs/04-design.md § 5. The telescope, § 5.2–5.3; STYLE_GUIDE §2.2, §2.4, §2.5; D-31;
 * roadmap 2.5): a pure function of a rail's counts and width, the same on every rail and every screen, so a test
 * can hold the code to the docs' worked numbers. Built first for the watch dashboard's Position card (task 8.7,
 * TASK-197) in the shape roadmap 2.5 names; 2.5 adds `niceStep` and the comics telescope draws its three rails
 * with it. Nothing here touches the DOM.
 *
 * A cell is `min` plus its share of what is left: `w = min + c / total × (avail − n·min)`, where
 * `avail = W − gap·(n − 1)`. A cell whose proportional share (`c / total × avail`) is under `min` is *floored*:
 * drawn wider than its data, and marked with a dot. When `n · min > avail` the rail overflows: the head and two
 * either side are kept (the window shifts at an edge so five are kept), and the rest fold into at most two stubs,
 * one before and one after, each `min` wide. Widths plus gaps always sum to `W`.
 */

/** A drawn cell: `i` indexes the rail's counts; its left edge and width in px. */
export type RailCell = { i: number; x: number; w: number; floored: boolean };
/** A stub: the cells `from`…`to` folded on one side, how many (`count`) and their counts summed (`sum`). */
export type RailStub = { stub: true; side: "before" | "after"; from: number; to: number; count: number; sum: number; x: number; w: number };
export type RailItem = RailCell | RailStub;

export const isStub = (item: RailItem): item is RailStub => "stub" in item;

/** Cells the overflow keeps: the head and two either side. */
const KEPT = 5;

/** Every cell at `min` plus its share of the rest, left to right from 0 (§5's `allocate`). */
export function allocate(counts: number[], W: number, gap = 2, min = 14): RailCell[] {
  const n = counts.length;
  if (n === 0) return [];
  const avail = W - gap * (n - 1);
  const total = counts.reduce((t, c) => t + Math.max(c, 0), 0);
  const rest = Math.max(avail - n * min, 0);
  let x = 0;
  return counts.map((c, i) => {
    const share = total > 0 ? Math.max(c, 0) / total : 1 / n;
    const cell: RailCell = { i, x, w: min + share * rest, floored: share * avail < min };
    x += cell.w + gap;
    return cell;
  });
}

/**
 * The overflow (§2.5): the head and two either side kept, sharing what the stubs and gaps leave by `allocate`'s
 * rule, and the rest folded into a stub before and one after (none on a side with nothing folded).
 */
export function overflow(counts: number[], head: number, W: number, gap = 2, min = 14): RailItem[] {
  const n = counts.length;
  if (n <= KEPT) return allocate(counts, W, gap, min);
  const h = Math.min(Math.max(head, 0), n - 1);
  const from = Math.min(Math.max(h - 2, 0), n - KEPT);
  const to = from + KEPT - 1;
  const sum = (a: number, b: number) => counts.slice(a, b + 1).reduce((t, c) => t + c, 0);
  const before: RailStub | null = from > 0
    ? { stub: true, side: "before", from: 0, to: from - 1, count: from, sum: sum(0, from - 1), x: 0, w: min } : null;
  const after: RailStub | null = to < n - 1
    ? { stub: true, side: "after", from: to + 1, to: n - 1, count: n - 1 - to, sum: sum(to + 1, n - 1), x: W - min, w: min } : null;
  const stubs = (before ? 1 : 0) + (after ? 1 : 0);
  const offset = before ? min + gap : 0;
  const kept = allocate(counts.slice(from, to + 1), W - stubs * (min + gap), gap, min)
    .map((c) => ({ ...c, i: c.i + from, x: c.x + offset }));
  return [...(before ? [before] : []), ...kept, ...(after ? [after] : [])];
}

/** A rail laid out whole: `allocate` when every cell fits at `min`, else the `overflow` around `head` (§5.1). */
export function layoutRail(counts: number[], W: number, gap = 2, min = 14, head = 0): RailItem[] {
  const n = counts.length;
  return n * min <= W - gap * (n - 1) ? allocate(counts, W, gap, min) : overflow(counts, head, W, gap, min);
}

/** Average advance of 11px text (STYLE_GUIDE §2.4): sans and mono, and the padding a label needs. */
const SANS = 5.9;
const MONO = 6.7;
const PAD = 12;

/** The longest candidate that fits a cell `w` wide, tried in the order given; `""` when none does (§2.4). */
export function fitLabel(candidates: string[], w: number, mono = false): string {
  for (const label of candidates) {
    if ([...label].length * (mono ? MONO : SANS) + PAD <= w) return label;
  }
  return "";
}
