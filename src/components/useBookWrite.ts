"use client";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { finishWords, toChoice, type FinishValue } from "@/components/FinishDate";
import { useFollowOffer } from "@/components/FollowOffer";
import { useRankSorter } from "@/components/RankSorter";
import { useUndo, type OfferChip, type RankChip, type UndoEntry } from "@/components/Undo";
import type { FinishOffer } from "@/db/follow-queries";
import type { Decked, OnDeck } from "@/db/follow-writes";
import { deckChip, offerChips } from "@/lib/follow-offer";
import type { Precision } from "@/lib/format";
import { undoError } from "@/lib/undo-refusal";

/** `unlisted` (task 1.21, D-86) is shown and undone to, never chosen: no button sets it. `parked`
 * (task 5.15, D-105) is *Park*'s, put away on purpose. */
export type BookStatusName = "to_read" | "reading" | "listening" | "read" | "dnf" | "unlisted" | "parked";
export type StoredDate = { on: string | null; precision: Precision };

/** The toast's words for a status. */
export const NAMES: Record<BookStatusName, string> = {
  to_read: "to read", reading: "reading", listening: "listening", read: "read", dnf: "DNF", unlisted: "unlisted",
  parked: "parked",
};

/** What the server answered to a save. */
export type BookWritten = {
  change: unknown; finish: StoredDate | null; start: StoredDate; format: string | null; offer: FinishOffer | null;
  /** The series' next book the finish put On deck, for the toast's chip; null when it placed nothing (task 5.36). */
  onDeck?: OnDeck | null;
  /** The book's note, which a status write leaves as it was: the closing card opens on it (task 5.5). */
  note: string | null;
};

/**
 * Saves the book's note on top of the status just written (task 5.5: a DNF's reason). The
 * status's toast is replaced by one entry whose Undo takes back the note and the status
 * together (one transaction, `DELETE /api/progress/book` with `note`). Rejects, having
 * written nothing and left the status's toast alone, when the note didn't save. The
 * caller refreshes the page, as it held the status write's refresh while it asked.
 */
export type WithNote = (text: string) => Promise<void>;

export type BookWriteArgs = {
  bookId: string;
  status: BookStatusName;
  /** The title, for the toast. */
  name: string;
  /** The status the book had, for the toast's *Was reading*. */
  was: BookStatusName;
  /** Replaces the toast's *Was …* line where `was` has no word for it: *Coming out*'s *Got it* (task 5.7), a book with no status. */
  detail?: string;
  finish?: FinishValue;
  start?: FinishValue;
  /** Which of your audiobook copies a finish from Listening was (task 5.53); null or left out saves none. */
  copyId?: number | null;
  /** Runs once the server has saved, before the page refreshes. */
  onSaved?: (written: BookWritten) => void;
  /** Runs once an Undo has taken the save back, before the page refreshes. */
  onUndone?: () => void;
  /** False holds the page refresh back: the caller refreshes when it has finished asking (task 1.17b). */
  refresh?: boolean;
  /** The toast's button before Undo: a one-tap start's *Change date* (task 5.30). */
  action?: UndoEntry["action"];
  /** Runs when the toast's entry ends without an undo: a one-tap start's held refresh (task 5.30). */
  onEnd?: () => void;
};

/**
 * One write of a book's status (task 1.5, 2.2f): `POST /api/progress/book`, a
 * page refresh, and a toast whose Undo is the server's own account of what it
 * changed (`DELETE` with `change`), carrying *Keep going?* after a finish (task
 * 2.2c). The Library's `BookStatus` and the status screen's *Finished* both
 * write through it, so the toast's copy and the undo live in one place.
 *
 * Resolves `{ refused }` when the server answers 400 (nothing was written;
 * `refused` is its reason) and `{ written, withNote }` when it saved. Anything else that
 * goes wrong throws, and nothing was written. `withNote` is the closing card's save (task 5.5).
 */
export function useBookWrite() {
  const router = useRouter();
  const { push, hold } = useUndo();
  const sorter = useRankSorter();
  const followOffer = useFollowOffer();
  return useCallback(async ({
    bookId, status, name, was, detail, finish, start, copyId = null, onSaved, onUndone, refresh = true, action, onEnd,
  }: BookWriteArgs): Promise<{ refused: string } | { written: BookWritten; withNote: WithNote }> => {
    const res = await fetch("/api/progress/book", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        bookId, status, ...(finish && { finish: toChoice(finish) }), ...(start && { start: toChoice(start) }),
        ...(copyId !== null && { copyId }),
      }),
    });
    if (res.status === 400) {
      const { error } = (await res.json()) as { error?: string };
      return { refused: error ?? "the server refused it" };
    }
    if (!res.ok) throw new Error("status failed");
    const written = (await res.json()) as BookWritten;
    onSaved?.(written);
    if (refresh) router.refresh();
    // *On deck: <title>* first, when the finish placed the series' next book: it takes the toast's one chip slot (task 5.36, D-218).
    const decked = (written.change as { decked?: Decked | null } | null)?.decked ?? null;
    const chips = [
      ...(written.onDeck && decked ? [deckChip(written.onDeck, decked, () => router.refresh())] : []),
      ...offerChips(written.offer),
    ];
    // The toast shows one of them and *+N · Follow…*, which opens the sheet with the rest (task 6.24, MR-D17).
    const follows: OfferChip[] = chips.length > 0 && followOffer ? [...chips, followOffer.chip(bookId, name)] : chips;
    // A finish that appended a dated read offers to rank it in its year (task 3.4b, D-101); a read with no date has none.
    const appended = (written.change as { appended?: number | null } | null)?.appended ?? null;
    const year = status === "read" && written.finish?.on ? Number(written.finish.on.slice(0, 4)) : null;
    const rank: RankChip[] = sorter && appended !== null && year !== null ? [{
      label: `Rank it in ${year}`, row: "rank",
      open: (opener) => sorter.open({
        readId: appended, bookId, title: name, year, tag: "Just finished", opener, rest: follows, release: hold(),
      }),
    }] : [];
    const label = `${name}: ${NAMES[status]}`;
    /** The status's undo, and with `note` the note written on top of it, in one request. */
    const undo = (note?: unknown) => async () => {
      const back = await fetch("/api/progress/book", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ change: written.change, ...(note !== undefined && { note }) }),
      });
      if (!back.ok) throw await undoError(back);
      // The read is gone: a sorter placing it closes, having written nothing, and so does its Follow… sheet.
      if (appended !== null) sorter?.cancel(appended);
      followOffer?.cancel(bookId);
      onUndone?.();
      router.refresh();
    };
    push({
      label,
      detail: start ? `Started ${finishWords(start)}`
        : status === "read" && finish ? `Finished ${finishWords(finish)}` : (detail ?? `Was ${NAMES[was]}`),
      undo: undo(),
      offer: [...rank, ...follows],
      action,
      onEnd,
    });
    const withNote: WithNote = async (text) => {
      const res = await fetch("/api/progress/book/note", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bookId, note: text }),
      });
      if (!res.ok) throw new Error("note failed");
      const { change: note } = (await res.json()) as { change: { note: string | null } };
      // One toast at a time: this entry replaces the status's, and its Undo takes back both.
      push({ label, detail: note.note === null ? "Reason cleared" : "Reason saved", undo: undo(note) });
    };
    return { written, withNote };
  }, [router, push, hold, sorter, followOffer]);
}
