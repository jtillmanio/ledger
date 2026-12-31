import type { NameChange } from "@/db/book-name-writes";
import { send } from "@/lib/send";
import { UndoRefused } from "@/lib/undo-refusal";

/** Why a name write was refused, in the route's words, and the field to say it under. */
export class NameRefused extends UndoRefused {
  constructor(message: string, readonly field: "title" | "author") { super(message); }
}

/** The app answered and said no: its words, since trying again over a better connection won't help. */
export class NameGone extends UndoRefused {}

/** A name write (`/api/books/name`), or *Keep mine* (`/api/books/name/keep`): the change, for its undo, if it has one. */
export async function sendName(method: "POST" | "DELETE", body: unknown, url = "/api/books/name"): Promise<NameChange | null> {
  const res = await send<{ change?: NameChange | null }>(url, method, body);
  if (res.ok) return res.body.change ?? null;
  const { reason, field } = res.body as { reason?: string; field?: "title" | "author" };
  if (method === "POST" && res.error && (reason === "taken" || field)) throw new NameRefused(res.error, field ?? "title");
  if (res.error && (res.status === 404 || res.status === 409)) {
    throw new NameGone(res.status === 404 ? "This book is no longer in your library." : res.error);
  }
  throw new Error(`name failed: ${res.status}`);
}
