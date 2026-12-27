/**
 * Moving an item in a list you order by hand (task 6.76; AR-4, D-282): the one rule for a book shelf, a title shelf
 * and a quarter of the plan. Pure: each list reads its own rows, under its own lock, asks this for the new order and
 * writes the positions 1…N (two join tables, never a table argument: data model 2.5e). The run queue and the listen
 * queue shift a range of positions instead.
 */

/**
 * `order` with `id` moved to `place` (from 1, clamped to the list), the items between closing up behind it. With
 * `live`, only the items in it count as places, and one that isn't in it keeps its place among its neighbours, so it
 * comes back there. Without `live`, every item counts. Null when `id` isn't in the order, or isn't live.
 */
export function moveTo(order: readonly string[], id: string, place: number, live?: ReadonlySet<string>): string[] | null {
  if (!order.includes(id) || (live && !live.has(id))) return null;
  const after = order.filter((x) => x !== id);
  const shown = live ? after.filter((x) => live.has(x)) : after;
  if (shown.length === 0) return [...order];
  const to = Math.min(Math.max(1, Math.trunc(place)), shown.length + 1);
  // Before the live item now at that place, or just after the last live one.
  const at = to <= shown.length ? after.indexOf(shown[to - 1]) : after.indexOf(shown[shown.length - 1]) + 1;
  after.splice(at, 0, id);
  return after;
}
