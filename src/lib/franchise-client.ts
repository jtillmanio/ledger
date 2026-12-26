import { FRANCHISES_API } from "@/lib/franchises";
import { UndoRefused } from "@/lib/undo-refusal";

/**
 * What the franchise screens send (task 8.5, TASK-194): one JSON write to the routes of TASK-193
 * (`POST /api/watch/franchises`, `PATCH /api/watch/franchises/<id>`) and what came back. Every write that
 * answers 200 carries a `change`, which `undoFranchiseChange` sends back (D-231).
 */
export type Wrote = { ok: true; body: Record<string, unknown> & { change?: unknown } } | { ok: false; status: number; error: string | null };

const JSON_HEADERS = { "content-type": "application/json" };

/** One write. A refusal (400, 404, 409) comes back as `ok: false` with the route's reason; a dropped connection
 * or a 5xx throws, so a caller's one `catch` says *couldn't* with a Retry. */
export async function franchiseWrite(url: string, method: "POST" | "PATCH", body: unknown): Promise<Wrote> {
  const res = await fetch(url, { method, headers: JSON_HEADERS, body: JSON.stringify(body) });
  const answer = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (res.ok) return { ok: true, body: answer };
  if (res.status >= 500) throw new Error(`${method} ${url} ${res.status}`);
  return { ok: false, status: res.status, error: typeof answer.error === "string" ? answer.error : null };
}

/** Put a franchise write back as it was (`{ undo: change }`); throws when the route refuses, as one does once
 * something has moved since, so the toast says so. */
export async function undoFranchiseChange(change: unknown): Promise<void> {
  const back = await franchiseWrite(FRANCHISES_API, "POST", { undo: change });
  if (!back.ok) throw back.status === 409 && back.error ? new UndoRefused(back.error) : new Error(`undo ${back.status}`);
}

/** A franchise's write route. */
export const franchiseUrl = (id: string) => `${FRANCHISES_API}/${encodeURIComponent(id)}`;
