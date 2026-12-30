import type { PlanMove } from "@/db/plan-writes";
import { undoError } from "@/lib/undo-refusal";

/**
 * What the plan screens send to `/api/plan` (task 6.58): the picker, *Place them*, the rail's drag, the planning
 * sheet, On deck's rows and a quarter's order. A component never calls that route with its own `fetch`
 * (test/plan-client.test.ts).
 */
const PLAN = "/api/plan";

const send = (method: "POST" | "PATCH" | "DELETE", body: unknown) =>
  fetch(PLAN, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** A move that saved, with what `undoMove` sends back; or the route's refusal, for `refusal` (`plan-open`) to put in words. */
export type Sent = { ok: true; move: PlanMove } | { ok: false; res: Response };

/** Moves a book from one place in the plan to another. A dropped connection throws; a refusal doesn't. */
export async function sendMove(bookId: string, from: string, to: string): Promise<Sent> {
  const res = await send("POST", { bookId, from, to });
  return res.ok ? { ok: true, move: (await res.json() as { move: PlanMove }).move } : { ok: false, res };
}

/** Puts a move back exactly; rejects when the book has moved on since, and then nothing changed. */
export async function undoMove(move: PlanMove): Promise<void> {
  const res = await send("DELETE", { move });
  if (!res.ok) throw await undoError(res);
}

/** Moves a book to a place in its own quarter, or in On deck. Rejects when it didn't save. */
export async function reorder(bookId: string, period: string, to: number): Promise<void> {
  const res = await send("PATCH", { bookId, period, to });
  if (!res.ok) throw new Error(`plan PATCH ${res.status}`);
}

/** Reads the plan's figures (`GET /api/plan?<query>`). Rejects on anything but a 200. */
export async function readPlan<T>(query: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${PLAN}?${query}`, { signal });
  if (!res.ok) throw new Error(`plan GET ${res.status}`);
  return await res.json() as T;
}
