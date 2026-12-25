"use client";

import BookPlace from "@/components/BookPlace";
import BookStatus from "@/components/BookStatus";
import { ArtCover } from "@/components/Cover";
import { Headphones } from "@/components/nav/Icons";
import ReorderList from "@/components/ReorderList";
import { StatusBookContent } from "@/components/StatusBookRow";
import { bookSub, quarterName, subParts, wordsK, type Precision } from "@/lib/format";

/** On deck's `reading_plan.period`: ranked like a quarter since task 5.33 (D-210). */
const ON_DECK = "on_deck";

/** A planned book as one quarter's list draws it. `ordinal` is its stored place in the quarter.
 * `listened`: it has a listen, for the headphones glyph (task 1.23). */
export type QuarterBook = {
  id: string; title: string; ordinal: number; author: string | null;
  series: string | null; series_position: number | null; universe: string | null;
  word_count: number | null; listened?: boolean; cover_url: string | null;
  /** The ids of its author, series and universe: the place line's names link to their pages (task 5.9b). */
  author_id?: string | null; series_id?: string | null; universe_id?: string | null;
  /** A Read book's planned reread, On deck (task 5.39, D-218) or in the quarter (task 5.32): the row says *Reread* and
   * its control starts from Read. */
  reread?: boolean;
  status?: string; finished_on?: string | null; finished_on_precision?: Precision;
  started_on?: string | null; started_on_precision?: Precision;
};

/** One call to `/api/plan`: move a book to a place in its own quarter. Rejects when it didn't save. */
async function planMove(bookId: string, period: string, to: number) {
  const res = await fetch("/api/plan", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ bookId, period, to }),
  });
  if (!res.ok) throw new Error(`plan PATCH ${res.status}`);
}

/**
 * One quarter of the books Up next tab (task 1.9; mockup `status`, desktop
 * frame): the books in the order you gave them, each with the queue's drag
 * handle and a ⋯ menu of *Move to top · Move up · Move down*. There is one list
 * per quarter and a list only reorders inside itself, so a row never drags into
 * another quarter (that is Move, 2.3's sheet). No *Remove*: taking a book out of
 * the plan is 2.3's too. Each handle names its quarter, and the help line is for
 * screen readers, once per list.
 *
 * On deck (task 5.33, TASK-208, D-210) is ranked the same way: `period="on_deck"`
 * names the list *On deck*, or *On deck, Fantasy* for one of 4.5b's genre
 * sections (`section`), and each row keeps On deck's own content (its cover and
 * the title's link, `StatusBookContent`) between the handle and the ⋯. A
 * section reorders inside itself: a move lands on the stored rank of the row it
 * lands on (`ReorderList`), so books in other sections keep their order.
 *
 * A quarter's reread of a Read book (task 5.32) has the same grey *Reread* tag, beside the title
 * so a long one is cut and the tag never is.
 */
export default function PlanQuarter({ period, rows, section }: {
  period: string; rows: QuarterBook[];
  /** On deck's genre section this list draws (`No genre` too), or none for the whole of On deck. */
  section?: string;
}) {
  const deck = period === ON_DECK;
  const name = deck ? (section ? `On deck, ${section}` : "On deck") : quarterName(period);
  const listId = deck && section ? `${period}-${encodeURIComponent(section)}` : period;
  // The status control (task 1.17b): a planned book is to read, so it starts at Reading from here; a reread's starts
  // from Read, with its dates (tasks 5.32, 5.39).
  const control = (b: QuarterBook) => (
    <BookStatus bookId={b.id} title={b.title} menu={false} glyph={false} listened={b.listened}
      {...(b.status && b.status !== "to_read" && { status: b.status })}
      {...(b.finished_on && { finishedOn: b.finished_on, precision: b.finished_on_precision })}
      {...(b.started_on && { startedOn: b.started_on, startPrecision: b.started_on_precision })} />
  );
  return (
    <ReorderList
      rows={rows}
      label={name}
      scopeLabel={` in ${name}`}
      helpId={`dnd-help-${listId}`}
      help={`Space lifts a row, arrows move it within ${name}, Space drops it, Esc cancels.`}
      helpHidden
      move={(id, to) => planMove(id, period, to)}
      renderBody={(b) => deck ? (
        // On deck's row as the tab draws it elsewhere (6.37's cover, 3.5's link), with its status control.
        <StatusBookContent book={b} control={control(b)} />
      ) : (
        <>
          <ArtCover url={b.cover_url} w={36} />
          <span className="qbody">
            <span className="title-tag">
              {/* A planned book is not in hand, so its glyph can only say *Listened* (task 1.23). */}
              <span className="qtitle">{b.title}{b.listened && <> <Headphones label="Listened" /></>}</span>
              {b.reread && <span className="bdg dn plan-reread">Reread</span>}
            </span>
            <span className="qmeta">
              {bookSub(b) && <span className="mono qplace"><BookPlace parts={subParts(b)} /></span>}
              {wordsK(b.word_count) && <span className="mono qwords">{wordsK(b.word_count)}</span>}
            </span>
            {control(b)}
          </span>
        </>
      )}
    />
  );
}
