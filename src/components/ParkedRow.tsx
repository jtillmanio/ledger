"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { flushSync } from "react-dom";
import { HandOnButton } from "@/components/HandOn";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useUndo } from "@/components/Undo";
import { useBookWrite } from "@/components/useBookWrite";
import { BACK, KEEP, KeptParked, OFF, useParkedRow } from "@/components/useParkedRow";
import { destinationOf, targetName, undoAdd, type Target } from "@/lib/book-add";
import type { AddBooksResult, AddedEntry } from "@/db/book-add-writes";
import { send } from "@/lib/send";

// The picker loads when Plan… is pressed, as it does from Add books and the Library's ⋯ (task 2.3).
const PlanPickerBody = sheetCode(async () => ({ default: (await import("@/components/PlanPicker")).PlanPickerBody }));

/** What a row needs of its book: the toasts' and the labels' title, and the picker's header (`PickerBook`). */
export type ParkedRowBook = {
  id: string; title: string; author: string | null;
  universe: string | null; series: string | null; series_position: number | null;
  /** The ids of its author, series and universe: the picker header's names link to their pages (task 5.9b, TASK-141). */
  author_id: string | null; series_id: string | null; universe_id: string | null;
  words: number | null; estimated: boolean;
};

/** The picker's choice as Add books' target: Someday, On deck, or a year or quarter. */
const targetOf = (to: string): Target => (to === "someday" ? { kind: "someday" } : to === "on_deck" ? { kind: "on_deck" } : { kind: "period", period: to });

const NOT_WRITTEN = "Couldn't plan it.";

/**
 * One row of the parked review (task 5.15, TASK-111, D-105; mockup `parked`). The row's text is the page's
 * (server-rendered, passed as `children`); this adds its three verbs, each one write with Undo, each a real
 * button named for its book, 44px on a phone row and 32px from the tablet up:
 *
 * - **Keep parked** writes nothing (AC-1's Check needs nothing stored): the row folds to *Kept parked*, and
 *   the toast's Undo unfolds it.
 * - **Plan…** opens 2.3's picker in a sheet (verb *Add*). Confirming adds the book there through
 *   `POST /api/books/bulk` with `{ use }`, the add that unparks it (TASK-127): a quarter's end, a year,
 *   On deck or Someday. Its Undo is that add's (`DELETE /api/books`), which puts back `parked` and its day.
 *   A book parked mid-read (`midRead`) has **Pick it back up** in its place: `reading`, its start kept; Undo
 *   back to `parked`.
 * - **Unlisted** writes `unlisted` (TASK-127); its Undo puts back `parked`. Grey, never `--danger`.
 *
 * A row that was planned, picked back up or unlisted leaves the review with no reload (`router.refresh`
 * follows and the server's list agrees); an Undo brings it back. A refused or failed save keeps the row and
 * says so in a neutral line, and so does a picker that couldn't load (6.107), with *Retry*.
 */
export default function ParkedRow({ book, midRead, children }: {
  book: ParkedRowBook; midRead: boolean; children: React.ReactNode;
}) {
  const write = useBookWrite();
  const { state, busy, problem, keep, leave, reopen, save } = useParkedRow(book.title);
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  /** *Plan…*, once its picker couldn't load. */
  const [failed, setFailed] = useState<HTMLElement | null>(null);
  const planned = useRef(false);
  function open(from: HTMLElement) {
    setFailed(null);
    setSheet(from);
  }
  const ids = { keep: `${KEEP.kind}:${book.id}`, back: `${BACK.kind}:${book.id}`, off: `${OFF.kind}:${book.id}` };
  /** Pick it back up, or Unlisted: one status write through `useBookWrite`, as the Library's controls do. */
  const status = (to: "reading" | "unlisted") => save(async () => {
    const done = await write({
      bookId: book.id, status: to, name: book.title, was: "parked", onSaved: leave,
      onUndone: () => reopen(to === "reading" ? ids.back : ids.off),
    });
    return "refused" in done ? `Not saved: ${done.refused}.` : null;
  });

  /** The sheet has closed: a planned row now leaves. */
  function closed() {
    if (!planned.current) {
      setSheet(null);
      return;
    }
    planned.current = false;
    // The sheet goes now and gives focus back to Plan…, so the row's leaving can hand it on (6.106).
    flushSync(() => setSheet(null));
    leave();
  }

  if (state === "gone") return null;
  if (state === "kept") return <KeptParked name={book.title} />;
  return (
    <article className="row book-row parked-row">
      {children}
      <span className="parked-verbs">
        <HandOnButton focusId={ids.keep} to={KEEP} className="btn sec sm" aria-label={`Keep parked: ${book.title}`}
          onClick={() => keep(ids.keep)}>Keep parked</HandOnButton>
        {midRead ? (
          <HandOnButton focusId={ids.back} to={BACK} className="btn sec sm" aria-label={`Pick it back up: ${book.title}`}
            aria-disabled={busy || undefined} onClick={() => void status("reading")}>Pick it back up</HandOnButton>
        ) : (
          <HandOnButton focusId={ids.back} to={BACK} className="btn sec sm" aria-label={`Plan ${book.title}`} aria-haspopup="dialog"
            onClick={(e) => open(e.currentTarget)}>Plan…</HandOnButton>
        )}
        <HandOnButton focusId={ids.off} to={OFF} className="btn sec sm" aria-label={`Unlisted: ${book.title}`}
          aria-disabled={busy || undefined} onClick={() => void status("unlisted")}>Unlisted</HandOnButton>
      </span>
      {problem && <span className="row-sub parked-problem" role="status">{problem}</span>}
      {failed && !sheet && <LoadFailed what="the plan picker" to={failed} onRetry={() => open(failed)} />}
      {sheet && (
        <Sheet heading={book.title} opener={sheet} onClose={closed}>
          <PlanBody book={book} onPlanned={() => { planned.current = true; }} onUndone={() => reopen(ids.back)}
            onFail={() => setFailed(sheet)} />
        </Sheet>
      )}
    </article>
  );
}

/**
 * *Plan…*'s sheet body: 2.3's picker for a Parked book, which is in no period (no `from`). Confirming adds
 * the book there (`POST /api/books/bulk` with `{ use }`, TASK-127's unparking add), pushes that add's Undo,
 * refreshes the page and closes the sheet. A failed add leaves the sheet open with the picker's neutral line.
 */
function PlanBody({ book, onPlanned, onUndone, onFail }: {
  book: ParkedRowBook; onPlanned: () => void; onUndone: () => void; onFail: () => void;
}) {
  const close = useSheetClose();
  const router = useRouter();
  const { push } = useUndo();

  async function plan(to: string): Promise<string | null> {
    try {
      const res = await send<Extract<AddBooksResult, { ok: true }>>("/api/books/bulk", "POST", {
        items: [{ use: book.id }], destination: destinationOf(targetOf(to)),
      });
      if (!res.ok) return res.status === 409 ? "That book is no longer in your library." : NOT_WRITTEN;
      const result = res.body;
      if (result.created.length + result.added.length === 0) return NOT_WRITTEN;
      const entry: AddedEntry = {
        destination: result.destination, created: result.created, added: result.added, statused: result.statused,
        promoted: result.promoted, unparked: result.unparked, ...(result.moved && { moved: result.moved }),
      };
      push({
        label: `Added to ${targetName(targetOf(to))}`, detail: `${book.title} · was parked`,
        undo: async () => {
          await undoAdd(entry);
          onUndone();
          router.refresh();
        },
      });
      onPlanned();
      router.refresh();
      close();
      return null;
    } catch {
      return NOT_WRITTEN;
    }
  }

  return (
    <PlanPickerBody verb="Add" onConfirm={plan} onCancel={close} onFail={() => { onFail(); close(); }}
      book={{
        author: book.author, universe: book.universe, series: book.series, series_position: book.series_position,
        author_id: book.author_id, series_id: book.series_id, universe_id: book.universe_id,
        words: book.words, estimated: book.estimated,
      }} />
  );
}
