import type { NameChange } from "@/db/book-name-writes";
import { UndoRefused } from "@/lib/undo-refusal";

/** Why a name write was refused, in the route's words, and the field to say it under. */
export class NameRefused extends UndoRefused {
  constructor(message: string, readonly field: "title" | "author") { super(message); }
}

/** The app answered and said no: its words, since trying again over a better connection won't help. */
export class NameGone extends UndoRefused {}

/** A name write (`/api/books/name`), or *Keep mine* (`/api/books/name/keep`): the change, for its undo, if it has one. */
export async function sendName(method: "POST" | "DELETE", body: unknown, url = "/api/books/name"): Promise<NameChange | null> {
  const res = await fetch(url, {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  });
  const answer = await res.json().catch(() => ({})) as { change?: NameChange | null; reason?: string; error?: string; field?: "title" | "author" };
  if (method === "POST" && answer.error && (answer.reason === "taken" || answer.field)) {
    throw new NameRefused(answer.error, answer.field ?? "title");
  }
  if (answer.error && (res.status === 404 || res.status === 409)) {
    throw new NameGone(res.status === 404 ? "This book is no longer in your library." : answer.error);
  }
  if (!res.ok) throw new Error(`name failed: ${res.status}`);
  return answer.change ?? null;
}
