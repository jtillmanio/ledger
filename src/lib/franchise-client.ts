import { FRANCHISES_API } from "@/lib/franchises";
import { send } from "@/lib/send";
import { refusedUndo } from "@/lib/undo-refusal";

/**
 * What the franchise screens share (task 8.5, TASK-194). They send to the routes of TASK-193
 * (`POST /api/watch/franchises`, `PATCH /api/watch/franchises/<id>`). Every write that answers 200 carries a `change`,
 * which `undoFranchiseChange` sends back (D-231).
 */

/** Put a franchise write back as it was (`{ undo: change }`); throws when the route refuses, as one does once
 * something has moved since, so the toast says so. */
export async function undoFranchiseChange(change: unknown): Promise<void> {
  const back = await send(FRANCHISES_API, "POST", { undo: change });
  if (!back.ok) throw refusedUndo(back);
}

/** A franchise's write route. */
export const franchiseUrl = (id: string) => `${FRANCHISES_API}/${encodeURIComponent(id)}`;
