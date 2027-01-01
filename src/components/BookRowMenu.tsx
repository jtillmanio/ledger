"use client";

import { useLayoutEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { comesBack, oncePerPress, useHandOn, type HandOnTo } from "@/components/HandOn";
import Menu, { type MenuItem } from "@/components/Menu";
import { COPIES_ID, OWNED_COPY, useOwnedToggle, type OwnedCopy } from "@/components/OwnedToggles";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { useQueueListen } from "@/lib/listen-queue";
import { parkable } from "@/lib/parked";
import { queueable } from "@/lib/status-tabs";

// Loaded on the first *Follow…* or *Plan for…*: a Library of 500 rows carries none of it until then.
const FollowSheet = sheetCode(() => import("@/components/FollowSheet"));
const PlanPickerSheet = sheetCode(() => import("@/components/PlanPicker"));

export type { OwnedCopy };

type Opened = { sheet: "follow" | "plan"; opener: HTMLButtonElement };

/** A row's `⋯`, which the next row's takes over from when the row leaves the list (6.106). */
export const MORE: HandOnTo = { kind: "book-more", rest: ['[role="tab"][aria-selected="true"]', "h1"] };

/**
 * A Library row's `⋯` (task 2.2c; mockup `follow`), named *More for <title>*,
 * whose items are *Plan for…* (task 2.3; a to-read book, and a Read one, task 5.26, which plans
 * a reread and stays Read), which opens the plan picker, *Queue to listen* (task 5.14; not while Listening or Parked), which
 * puts it at the end of Up next's *Listen next* with an undo toast, *Park* (task 5.15;
 * To read, Reading or Listening), which is `BookStatus`'s own park handed down as
 * `onPark`, one write and one Undo whichever route, *Follow…*, which
 * opens the sheet of what the book belongs to, and
 * what you own (task 5.17, D-132): *I own it on paper* and *I own the audiobook*,
 * whatever the status. Each says which way it goes (*I don't own it on paper*
 * once you do), is one write (`useOwnedToggle`, which the book sheet's toggles
 * share, task 3.5b) with an undo toast, and refreshes the page, so the row's
 * sub-line says it without a reload. A format with several copies (task 5.53,
 * `copies`) has no toggle, which couldn't say which to drop: *Audiobook copies
 * (2)…* writes nothing and opens the book's sheet at its copies. `BookStatus` draws it with the book's live status and the copies the
 * row owns, so a row costs no more RSC and *Plan for…* follows a status change;
 * the title is read from the row's `.row-title`, as `BookStatus` reads it.
 * Closing a sheet puts focus back on the `⋯`. One that couldn't load (6.107) says so in the row, with *Retry*.
 *
 * *Start reading* and *Start listening* (task 5.30) come first on a To read or Unlisted row: a one-tap
 * start, `BookStatus`'s own write handed down as `onStart`, with today's start, *Change date* and Undo
 * in its toast.
 */
export default function BookRowMenu({ bookId, status = "to_read", owned = [], copies, onPark, onStart }: {
  bookId: string; status?: string; owned?: readonly OwnedCopy[];
  /** How many copies of each format, when there are several of one (task 5.53). */
  copies?: Record<OwnedCopy, number>;
  /** Parks the book through the status control's write (task 5.15); `opener` is the `⋯`. Left out, no *Park*. */
  onPark?: (opener: HTMLButtonElement) => void;
  /** Starts the book in one tap through the status control's write (task 5.30). Left out, no *Start …*. */
  onStart?: (status: "reading" | "listening") => void;
}) {
  const router = useRouter();
  const queueListen = useQueueListen();
  const wrap = useHandOn<HTMLSpanElement>(`${MORE.kind}:${bookId}`, MORE);
  const [title, setTitle] = useState("this book");
  const [open, setOpen] = useState<Opened | null>(null);
  const [failed, setFailed] = useState<Opened | null>(null);
  function show(next: Opened) {
    setFailed(null);
    setOpen(next);
  }
  function onFail() {
    setFailed(open);
    setOpen(null);
  }

  useLayoutEffect(() => {
    const shown = wrap.current?.closest(".book-row")?.querySelector(".row-title")?.textContent;
    if (shown) setTitle(shown);
  }, [wrap]);

  // What you own: the one toggle the book sheet uses too (task 3.5b).
  const { have, toggle } = useOwnedToggle(bookId, owned, title);

  const items: MenuItem[] = [
    // A one-tap start (task 5.30): a book on your list not yet begun, or one you have but never listed.
    ...(onStart && (status === "to_read" || status === "unlisted") ? [
      { label: "Start reading", onSelect: () => onStart("reading") },
      { label: "Start listening", onSelect: () => onStart("listening") },
    ] : []),
    // A Read book plans a reread (task 5.26): it stays Read, and the read that finishes it takes it off the plan.
    ...(status === "to_read" || status === "read" ? [{ label: "Plan for…", onSelect: (opener: HTMLButtonElement) => show({ sheet: "plan", opener }) }] : []),
    // The listen queue (task 5.14): at its end, an undo toast; not while Listening or Parked.
    ...(queueable(status) ? [{ label: "Queue to listen", onSelect: () => void queueListen(bookId, title) }] : []),
    // Put away on purpose (task 5.15): the status control's write, so its toast and Undo are the same.
    ...(onPark && parkable(status) ? [{ label: "Park", onSelect: (opener: HTMLButtonElement) => onPark(opener) }] : []),
    { label: "Follow…", onSelect: (opener) => show({ sheet: "follow", opener }) },
    ...(["physical", "audio"] as const).map((format): MenuItem => copies && copies[format] > 1 ? {
      label: `${OWNED_COPY[format].short} copies (${copies[format]})…`,
      // As `SheetLinks` opens a title: over the list, which keeps its scroll.
      onSelect: () => router.push(`/book/${encodeURIComponent(bookId)}#${COPIES_ID}`, { scroll: false }),
    } : {
      label: have[format] ? OWNED_COPY[format].disown : OWNED_COPY[format].own,
      onSelect: () => void toggle(format, !have[format]),
    }),
  ];

  return (
    <>
      <span ref={wrap} className="row-more" data-hand-on={MORE.kind} onKeyDown={oncePerPress}>
        <Menu label={`More for ${title}`} className="row-more-btn" items={items}>
          ⋯
        </Menu>
        {open?.sheet === "follow" && (
          <FollowSheet bookId={bookId} title={title} opener={open.opener} onClose={() => setOpen(null)} onFail={onFail} />
        )}
        {open?.sheet === "plan" && (
          <PlanPickerSheet bookId={bookId} title={title} opener={open.opener} onClose={() => setOpen(null)} onFail={onFail}
            onUndone={() => comesBack(`${MORE.kind}:${bookId}`)} />
        )}
      </span>
      {failed && (
        <LoadFailed what={failed.sheet === "plan" ? "the plan picker" : "Follow"} to={failed.opener} onRetry={() => show(failed)} />
      )}
    </>
  );
}
