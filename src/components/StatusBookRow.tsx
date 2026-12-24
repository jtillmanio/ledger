import Link from "next/link";
import BookPlace from "@/components/BookPlace";
import { bookInitials, RowCover } from "@/components/Cover";
import { Headphones } from "@/components/nav/Icons";
import { bookSub, listenGlyph, subParts, wordsK } from "@/lib/format";

/**
 * A book on a status tab that has no handle (task 1.9): In flight, a bare-year
 * lane, On deck with a genre chip chosen (task 5.33) and Done. With its `id`, the title is a link to the book
 * (task 3.5): a sheet over the tab, Back closing it where the tab was.
 * `meta` is the right-hand mono text; it defaults to the word count. `dates` is
 * a Done row's dates line (task 1.17): *Started 1 Mar · finished 17 Mar · 16 days*.
 * The headphones glyph (task 1.23) follows the title: *Listening* while the book
 * is, *Listened* once it has a listen. `action` (task 2.2f) is a control at the
 * row's end, in the same `.row-verbs` the queue rows use. `control` (task 1.17b) is the
 * book's status control, under the sub-line; the page fills it for the rows that carry one.
 * `reason` (task 5.5) is a *Stopped* row's: why the book was stopped, grey under the title;
 * with none, no line is drawn. With the ids of its author, series and universe (task 5.9b, TASK-141),
 * the sub-line's names are links to their pages (`BookPlace`). The book's cover (task 6.37) comes before the
 * text, in the Library's 28×42 box: the image, else the title's initials, decorative beside the title.
 */
/** A book's own route (task 3.5): its sheet from a list, its page on a direct load. */
export const bookHref = (id: string) => `/book/${encodeURIComponent(id)}`;

/** The book a status row draws. */
export type StatusRowBook = {
  /** Links the title to the book's sheet (task 3.5). */
  id?: string;
  title: string; author: string | null; series: string | null; series_position: number | null; universe: string | null;
  author_id?: string | null; series_id?: string | null; universe_id?: string | null;
  word_count: number | null;
  status?: string; listened?: boolean;
  cover_url?: string | null;
  /** A Read book's planned reread, On deck (task 5.39, D-218) or in a year's lane (task 5.32): a grey *Reread* tag follows the title. */
  reread?: boolean;
};

type RowText = {
  book: StatusRowBook;
  meta?: string | null;
  dates?: string | null;
  /** Why a stopped book was stopped: its note (task 5.5). */
  reason?: string | null;
  /** The status control under the row's text (task 1.17b). */
  control?: React.ReactNode;
};

export default function StatusBookRow({ action, ...text }: RowText & {
  /** A control at the row's end (task 2.2f: *Finished* on In flight). Without one the row is unchanged. */
  action?: React.ReactNode;
}) {
  return (
    <article className="row cover-row">
      <StatusBookContent {...text} />
      {action && <span className="row-verbs">{action}</span>}
    </article>
  );
}

/**
 * The row's cover and text, without the row around them: an On deck row on *Up next* (task 5.33,
 * TASK-208) draws them between the reorder handle and its ⋯ menu, so it keeps the cover (6.37) and the
 * title's link (3.5) every other status row has.
 */
export function StatusBookContent({ book, meta, dates = null, reason = null, control }: RowText) {
  const shown = meta === undefined ? wordsK(book.word_count) : meta;
  const glyph = listenGlyph(book.status ?? null, book.listened ?? false);
  const text = (
    <>
      <span className="row-head">
        <span className="row-title">
          {/* No prefetch: a tab can list hundreds, and the sheet's skeleton paints at once. */}
          {book.id
            ? <Link href={bookHref(book.id)} scroll={false} prefetch={false} className="book-link">{book.title}</Link>
            : book.title}
          {glyph && <> <Headphones label={glyph} /></>}
          {/* Grey, a fact about the row, never a state colour (task 5.39). */}
          {book.reread && <> <span className="bdg dn plan-reread">Reread</span></>}
        </span>
        {shown && <span className="row-meta mono">{shown}</span>}
      </span>
      {reason && <span className="row-reason">{reason}</span>}
      {bookSub(book) && <span className="row-sub"><BookPlace parts={subParts(book)} /></span>}
      {dates && <span className="row-dates">{dates}</span>}
      {control && <div className="row-control">{control}</div>}
    </>
  );
  return (
    <>
      <RowCover url={book.cover_url ?? null} text={bookInitials(book.title)} />
      <div className="rb row-text">{text}</div>
    </>
  );
}
