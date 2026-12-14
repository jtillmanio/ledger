"use client";

import Link from "next/link";
import Cover from "@/components/Cover";
import InlineText, { type TextSave } from "@/components/InlineText";
import ReorderList, { type MoveResult, type ReorderRow } from "@/components/ReorderList";
import { shelfWrite } from "@/components/ShelfBooks";
import type { ShelfTitleRow } from "@/db/watch-queries";
import { TITLE_SHELVES_API, titleKindLine } from "@/lib/title-shelves";

/** A film's or show's page (task 8.4): the full page here, since the shelf holds no sheet. */
const titleHref = (id: string) => `/watch/title/${encodeURIComponent(id)}`;

/** A title on the shelf, with its poster's address, which the page builds (`src/lib/tmdb.ts` is server-only). */
export type ShelfTitle = ShelfTitleRow & { poster: string | null };

type Row = ReorderRow & ShelfTitle;

/**
 * A title shelf's films and shows in shelf order (task 8.6, TASK-202; frame B30, design/MR-B2-Watch-screens-2.dc.html):
 * the book shelf's rows (`ShelfBooks`) on `titleId`. Each row has `ReorderList`'s keyboard-operable handle and
 * *Move to top · Move up · Move down*, drag with a long-press route for touch; its ⋯ also has *Remove from
 * shelf*, which isn't red (the title stays in your catalog and on its other shelves), with an Undo that puts it
 * back where it was with its note. Under each title, the note that says why it is on this shelf, edited in place.
 * A row's ordinal is its place among the live titles, which is what a move's `to` counts. `empty` is the shelf's
 * empty state, drawn here so the last title's Undo has a list to come back to.
 */
export default function ShelfTitles({ shelfId, shelfName, titles, empty }: {
  shelfId: string; shelfName: string; titles: ShelfTitle[]; empty: React.ReactNode;
}) {
  const write = (body: unknown) => shelfWrite(shelfId, body, TITLE_SHELVES_API);

  async function move(id: string, to: number): Promise<MoveResult> {
    return write({ titleId: id, to });
  }

  const note = (titleId: string): TextSave => (text) => write({ titleId, note: text });

  const remove = {
    label: "Remove from shelf",
    danger: false,
    toast: (title: string) => `Removed ${title} from ${shelfName}`,
    run: async (titleId: string) => (await write({ titleId, remove: true })).undo,
  };

  return (
    <ReorderList<Row>
      rows={titles.map((t, i) => ({ ...t, title: t.name, ordinal: i + 1 }))}
      move={move}
      remove={remove}
      empty={empty}
      label={`Titles on ${shelfName}`}
      renderBody={(r) => (
        <>
          <Cover url={r.poster} pending={false} w={36} />
          <span className="qbody">
            <span className="qtitle"><Link href={titleHref(r.id)} prefetch={false} className="book-link">{r.name}</Link></span>
            <span className="qmeta"><span className="qplace">{titleKindLine(r)}</span></span>
            <InlineText
              value={r.note}
              label={`Note on ${r.name}`}
              add={{ text: "Add a note", context: `on ${r.name}` }}
              saved={`Saved the note on ${r.name}`}
              textClass="shelf-note"
              save={note(r.id)}
            />
          </span>
        </>
      )}
    />
  );
}
