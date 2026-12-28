// The inbox's writes, for every medium (6.79, D-282).
import { and, eq, isNull, sql } from "drizzle-orm";
import { db, inbox } from "./index";
import type { Tx } from "./write-base";
import type { Kind } from "@/lib/inbox";

/* ------------------------------------------------------------------ *
 * Quick capture (task 1.4b)
 * ------------------------------------------------------------------ */

/** Save a note: its text, and a kind or none (*Unsure*). Nothing else is asked. */
export async function saveNote(userId: string, text: string, kind: Kind | null) {
  const [row] = await db.insert(inbox).values({ userId, rawText: text, kind })
    .returning({ id: inbox.id, createdAt: inbox.createdAt });
  return row;
}

/**
 * What a resolved note now points at: the book, the run, the title (task 8.2, D-217) or the artist (task 9.2,
 * TASK-230) its add wrote to.
 */
export type NoteLink = { bookId: string } | { runId: string } | { titleId: string } | { artistId: string };

/**
 * Resolve an open note of this user's into what an add wrote, inside that
 * add's transaction (task 1.4b, AC-3), so the two stand or fall together.
 * Returns the note's id when it resolved it, null when there was nothing to
 * resolve: not this user's, gone, or resolved already (an add only claims a
 * note once).
 */
export async function resolveNote(tx: Tx, userId: string, noteId: number, link: NoteLink): Promise<number | null> {
  const [row] = await tx.update(inbox)
    .set({
      resolvedAt: sql`now()`, bookId: "bookId" in link ? link.bookId : null, runId: "runId" in link ? link.runId : null,
      titleId: "titleId" in link ? link.titleId : null, artistId: "artistId" in link ? link.artistId : null,
    })
    .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId), isNull(inbox.resolvedAt)))
    .returning({ id: inbox.id });
  return row?.id ?? null;
}

/**
 * An add's undo puts back the note that add resolved (task 1.4b): unresolved,
 * linked to nothing. Only while it still points where the add pointed it, so
 * an undo never reopens a note something else resolved.
 */
export async function reopenNote(tx: Tx, userId: string, noteId: number, link: NoteLink) {
  await tx.update(inbox)
    .set({ resolvedAt: null, bookId: null, runId: null, titleId: null, artistId: null })
    .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId),
      "bookId" in link ? eq(inbox.bookId, link.bookId)
        : "runId" in link ? eq(inbox.runId, link.runId)
        : "titleId" in link ? eq(inbox.titleId, link.titleId) : eq(inbox.artistId, link.artistId)));
}
