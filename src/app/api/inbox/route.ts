import { NextResponse } from "next/server";
import { bad, jsonBody } from "@/lib/api-body";
import { apiUserId, unauthorized } from "@/lib/auth";
import { EMPTY_NOTE, MAX_NOTE, noteKind, noteText } from "@/lib/inbox";
import { saveNote } from "@/db/inbox-writes";

export const runtime = "nodejs";

/**
 * Quick capture (task 1.4b): POST `{ text, kind? }` saves a note, from a tap on
 * *Save*, never while a page loads (task 0.9). Nothing but the text is
 * required; a missing or null kind is *Unsure*. Blank text is refused with
 * *Write something first*, and nothing is written.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await jsonBody(req);
  const text = noteText(body.text);
  const kind = noteKind(body.kind);
  if (text === undefined) {
    const long = typeof body.text === "string" && body.text.trim().length > MAX_NOTE;
    return bad(long ? `A note is at most ${MAX_NOTE} characters` : EMPTY_NOTE);
  }
  if (kind === undefined) return bad("kind is books, comics, watch, music, or null for Unsure");
  const note = await saveNote(userId, text, kind);
  return NextResponse.json({ ok: true, id: note.id });
}
