"use client";

import { useRouter } from "next/navigation";
import { useId, useRef } from "react";
import Cover from "@/components/Cover";
import InlineText, { Refused, type TextSave } from "@/components/InlineText";
import Menu from "@/components/Menu";
import { useMadeShelfFocus } from "@/components/NewShelf";
import ReorderList, { type MoveResult, type ReorderRow } from "@/components/ReorderList";
import { useUndo } from "@/components/Undo";
import type { ShelfRow } from "@/db/shelf-queries";
import { MAX_FIELD } from "@/lib/book-parse";
import { undoError } from "@/lib/undo-refusal";

/**
 * A shelf's page, its client parts (task 5.1; TASK-095's routes). Every write
 * goes through `PATCH /api/shelves/<id>`, which answers `{ change }`; sending
 * `{ undo: change }` back puts things as they were (409 when something changed
 * since), so each Undo is the write's own.
 */

/** A book shelf's routes (TASK-095); a title shelf's are `/api/watch/shelves` (task 8.6, D-229). */
export const BOOK_SHELVES_API = "/api/shelves";

/**
 * A write to the shelf, answered with its own undo; rejects when it didn't save. `api` is the shelf's routes:
 * a title shelf (task 8.6, TASK-202) sends the same bodies on `titleId` to `/api/watch/shelves/<id>`.
 */
export async function shelfWrite(shelfId: string, body: unknown, api = BOOK_SHELVES_API): Promise<{ undo: () => Promise<void> }> {
  const call = async (b: unknown) => {
    const res = await fetch(`${api}/${encodeURIComponent(shelfId)}`, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b),
    });
    // A rename to a name another shelf has (task 5.49): the route's words, *You already have a shelf called X.*
    if (res.status === 409 && !(b as { undo?: unknown }).undo) {
      const { error } = await res.json().catch(() => ({ error: "" })) as { error?: string };
      if (error) throw new Refused(error);
    }
    if ((b as { undo?: unknown }).undo && !res.ok) throw await undoError(res);
    if (!res.ok) throw new Error(`shelf PATCH ${res.status}`);
    return res.json() as Promise<{ change?: unknown }>;
  };
  const { change } = await call(body);
  if (!change) throw new Error("shelf PATCH: no change");
  return { undo: async () => { await call({ undo: change }); } };
}

/** How a book's status reads on its row: glyph and text, never colour alone. */
const STATUS: Record<string, string> = {
  read: "✓ Read", reading: "◐ Reading", listening: "◐ Listening", dnf: "DNF",
};

type Row = ReorderRow & ShelfRow;

/**
 * The shelf's books in shelf order, with 1.10's reorder controls (`ReorderList`:
 * a keyboard-operable handle, *Move to top · Move up · Move down*, drag with a
 * long-press route for touch). A row's ordinal is its place among the live
 * books, which is what a move's `to` counts, and each move's undo sends its
 * change back, so the whole order before it returns. Under each book, the note
 * that says why it is on this shelf, edited in place (`InlineText`); the same
 * book on another shelf keeps its own.
 *
 * The ⋯ also has *Remove from shelf* (task 5.1b, TASK-124): the book comes off
 * this shelf only, so the item isn't red (no loss: it stays in your library,
 * on its other shelves and in your plan), and its Undo puts it back where it
 * was with its note. `empty` is the shelf's empty state, drawn here so the last
 * book's Undo has a list to come back to.
 */
export default function ShelfBooks({ shelfId, shelfName, books, empty }: {
  shelfId: string; shelfName: string; books: ShelfRow[]; empty: React.ReactNode;
}) {
  async function move(id: string, to: number): Promise<MoveResult> {
    return shelfWrite(shelfId, { bookId: id, to });
  }

  const note = (bookId: string): TextSave => (text) => shelfWrite(shelfId, { bookId, note: text });

  const remove = {
    label: "Remove from shelf",
    danger: false,
    toast: (title: string) => `Removed ${title} from ${shelfName}`,
    run: async (bookId: string) => (await shelfWrite(shelfId, { bookId, remove: true })).undo,
  };

  return (
    <ReorderList<Row>
      rows={books.map((b, i) => ({ ...b, ordinal: i + 1 }))}
      move={move}
      remove={remove}
      empty={empty}
      label={`Books on ${shelfName}`}
      renderBody={(r) => (
        <>
          <Cover url={r.coverUrl} pending={false} w={36} />
          <span className="qbody">
            <span className="qtitle">{r.title}</span>
            {(r.author || (r.status && STATUS[r.status])) && (
              <span className="qmeta">
                {r.author && <span className="qplace">{r.author}</span>}
                {r.status && STATUS[r.status] && <span className="shelf-status">{STATUS[r.status]}</span>}
              </span>
            )}
            <InlineText
              value={r.note}
              label={`Note on ${r.title}`}
              add={{ text: "Add a note", context: `on ${r.title}` }}
              saved={`Saved the note on ${r.title}`}
              textClass="shelf-note"
              save={note(r.id)}
            />
          </span>
        </>
      )}
    />
  );
}

/**
 * The shelf's name, its page's heading. Arriving from *+ New shelf*'s *Create* (task 5.25), it takes
 * focus, once: `NewShelf` leaves the shelf's id under `MADE_SHELF`, and this clears it.
 *
 * *Rename* (task 5.49, D-227): the name edits in place, as the description does (`InlineText`, one
 * line): Enter saves with an Undo toast, Esc leaves it as it was, an empty name puts it back, and a
 * name another shelf has is refused in the toast, in the route's words. The id, and so the URL,
 * stays. At rest the heading reads the name alone; its button is described as *Rename shelf*, and
 * the field is named so. Beside it, the page's own ⋯ (`ShelfMenu`) holds *Delete shelf*.
 */
export function ShelfHeading({ shelfId, name }: { shelfId: string; name: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const hint = useId();
  useMadeShelfFocus(shelfId, heading);
  return (
    <div className="shelf-title">
      <h1 ref={heading} tabIndex={-1}>
        <InlineText
          value={name}
          label="Rename shelf"
          add={{ text: "Rename shelf" }}
          saved={(text) => `Renamed to ${text}`}
          multiline={false}
          required
          describedBy={hint}
          maxLength={MAX_FIELD}
          save={(text) => shelfWrite(shelfId, { name: text })}
        />
      </h1>
      <span id={hint} hidden>Rename shelf</span>
      <ShelfMenu shelfId={shelfId} name={name} />
    </div>
  );
}

/**
 * The shelf page's own ⋯ (task 5.49): *Delete shelf*, a soft delete whose Undo brings the shelf back
 * as it was, so it is no warning and nothing about it is red. After it, Shelves replaces this page
 * in the history (Back can't land on a shelf that is gone) with the toast; Undo puts the shelf back
 * and opens it again, its books in their order. Keyboard: the ⋯ opens with Enter or Space, the
 * arrows move, Esc closes (`Menu`).
 */
function ShelfMenu({ shelfId, name }: { shelfId: string; name: string }) {
  const router = useRouter();
  const undo = useUndo();
  const url = `/api/shelves/${encodeURIComponent(shelfId)}`;
  const send = (body: unknown) =>
    fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  async function remove() {
    let change: unknown;
    try {
      const res = await send({ delete: true });
      if (!res.ok) throw new Error(`shelf delete ${res.status}`);
      ({ change } = await res.json() as { change: unknown });
    } catch {
      undo.fail({ label: `Couldn't delete ${name}. It is as it was.`, retry: () => void remove() });
      return;
    }
    router.replace("/books/shelves");
    undo.push({
      label: `Deleted ${name}`,
      undo: async () => {
        const res = await send({ undo: change });
        if (!res.ok) throw await undoError(res);
        router.push(`/books/shelves/${encodeURIComponent(shelfId)}`);
      },
    });
  }

  return (
    <Menu label={`More for ${name}`} className="shelf-more" items={[{ label: "Delete shelf", onSelect: () => void remove() }]}>
      <span aria-hidden="true">⋯</span>
    </Menu>
  );
}

/**
 * What the shelf is for, under its name: drawn only when there is one, else a
 * quiet *Add a description*, never an empty line (the roadmap's Check). A title
 * shelf passes its routes as `api` (task 8.6).
 */
export function ShelfDescription({ shelfId, name, description, api }: {
  shelfId: string; name: string; description: string | null; api?: string;
}) {
  return (
    <InlineText
      value={description}
      label={`Description of ${name}`}
      add={{ text: "Add a description", context: `of ${name}` }}
      saved={`Saved the description of ${name}`}
      textClass="shelf-desc"
      save={(text) => shelfWrite(shelfId, { description: text }, api)}
    />
  );
}
