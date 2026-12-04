import Link from "next/link";
import { FollowName } from "@/components/BookPlace";
import BookStatus from "@/components/BookStatus";
import { ArtCover } from "@/components/Cover";
import { Headphones } from "@/components/nav/Icons";
import type { InHandBook, NextIn } from "@/db/queries";
import { dayWhen } from "@/lib/format";
import { bookHref } from "@/components/StatusBookRow";
import WhereItSits from "@/components/WhereItSits";
import type { ReadingSettings } from "@/lib/settings";

/** The books status screen's In flight tab (task 1.9), every book in hand: where *All in flight* leads (5.29). */
const IN_FLIGHT_HREF = "/books/status?tab=inflight";

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** A small count as a word, the way the feel pass's copy says it (§15): *nine days*. */
export const said = (n: number) => WORDS[n] ?? String(n);
const Said = (n: number) => said(n).charAt(0).toUpperCase() + said(n).slice(1);

/** Whole days from `from` to `to`, both Eastern calendar days (`2026-11-08`). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/**
 * The lede over Now (§15's voice: a sentence, not a tally): *Two weeks into The Fifth Season.*
 * From the start, an exact day; with none, *Reading* or *Listening to* the title.
 */
export function nowLede(book: Pick<InHandBook, "title" | "status" | "started_on" | "started_on_precision">, today: string): string {
  if (!book.started_on || book.started_on_precision !== "exact") {
    return `${book.status === "listening" ? "Listening to" : "Reading"} ${book.title}.`;
  }
  const days = Math.max(0, daysBetween(book.started_on, today));
  if (days === 0) return `Started ${book.title} today.`;
  const span = days < 7 ? (days === 1 ? "A day" : `${Said(days)} days`)
    : days < 14 ? "A week"
    : days < 60 ? `${Said(Math.floor(days / 7))} weeks`
    : `${Said(Math.floor(days / 30))} months`;
  return `${span} into ${book.title}.`;
}

/**
 * Evenings left for the whole book at your set pace (Q1, until 2.1b stores a position): its words
 * over minutes a day × words a minute, rounded up. Null with no word count: never a guess of 0.
 */
export function evenings(words: number | null, s: Pick<ReadingSettings, "minutesPerDay" | "wordsPerMinute">): number | null {
  if (!words || words <= 0) return null;
  return Math.max(1, Math.ceil(words / (s.minutesPerDay * s.wordsPerMinute)));
}

/** Now's foot: *Started 21 Sep · about 9 evenings at your pace*. Never a date to finish by. */
export function nowFoot(book: InHandBook, s: ReadingSettings, now = new Date()): string | null {
  const start = dayWhen(book.started_on, book.started_on_precision, now);
  const n = evenings(book.words, s);
  return [start && `Started ${start}`, n && `about ${n === 1 ? "one evening" : `${n} evenings`} at your pace`]
    .filter(Boolean).join(" · ") || null;
}

/**
 * *Also reading* (task 5.29, §14.1, D-40): the other books in hand, in one row, in the order given
 * (booksInHand's, after the hero). Each title is a link to its book's sheet (task 3.5b); a Listening one
 * carries the headphones glyph inside its link, so its name says *Listening* too (1.23, glyph plus text).
 * *All in flight* opens the status screen's In flight tab, which lists every one (1.9). None: nothing.
 */
export function AlsoReading({ books }: { books: Pick<InHandBook, "id" | "title" | "status">[] }) {
  if (books.length === 0) return null;
  return (
    <div className="now-also">
      <p className="now-also-text">
        <span className="now-also-kick">Also reading</span>
        {books.map((b) => (
          <span key={b.id} className="now-also-item">
            <span className="now-also-sep" aria-hidden="true"> · </span>
            {/* One inline span inside the link's 24px box, so a wrapped title keeps the glyph after its last word. */}
            <Link href={bookHref(b.id)} scroll={false} prefetch={false} className="book-link">
              <span className="now-also-name">
                {b.title}
                {b.status === "listening" && <> <Headphones label="Listening" /></>}
              </span>
            </Link>
          </span>
        ))}
      </p>
      <Link href={IN_FLIGHT_HREF} prefetch={false} className="btn sec now-also-all">All in flight</Link>
    </div>
  );
}

/**
 * Now (§14.1, task 2.2): the book in hand, the dashboard's only large thing. The cover, *Reading
 * now* (or *Listening now* with the headphones glyph, 1.23), the title in Newsreader, the author,
 * the page count in mono, and the foot. The title opens the book's sheet (task 3.5b). No page position, meter or sittings until 2.1b (Q1).
 * Under the band sits the book's status control (task 1.17b, D-131): its badge expands the
 * statuses and the date line, and *Reading* asks *Started*; no `⋯`, the dashboard has no row to act on.
 * *Where the book sits* (2.2g, redrawn by 6.21): a ladder inside the band, one row per level (universe or
 * author, series, subseries) with `read / total`; under the cover and text on the phone, in the text column
 * from 768px. 2.1b's meter, when it lands, goes in the band above them.
 * *Next in* (2.2d): when the book is in something you follow as Reading, one grey line under
 * the band names the next book there. Two links (task 5.9b, TASK-140): the follow's name to its page (a
 * subseries has none, so it stays text) and the title to the book's sheet (task 3.5b).
 * *Also reading* (5.29): with more than one book in hand, the others, after the foot; from 768px the foot
 * and the row split the footer 1 : 1, as the comics hero's *Since Tuesday* and *Also reading* do (§14.5, §14.6).
 */
export default function BooksNow({ book, settings, next = null, others = [] }: {
  book: InHandBook; settings: ReadingSettings; next?: NextIn | null;
  /** The other books in hand, in booksInHand's order (5.29). */
  others?: Pick<InHandBook, "id" | "title" | "status">[];
}) {
  const listening = book.status === "listening";
  const foot = nowFoot(book, settings);
  return (
    <section className="now-hero" aria-labelledby="now-kick" data-slot="now">
      <div className="now-band">
        <span className="now-cover" aria-hidden="true"><ArtCover url={book.cover_url} w={112} /></span>
        <div className="now-body">
          <span className="now-kick" id="now-kick">
            {listening ? "Listening now" : "Reading now"}
            {listening && <> <Headphones label="Listening" /></>}
          </span>
          {/* The title opens the book's sheet over the dashboard (task 3.5b, D-157); Back closes it where it was. */}
          <h2 className="now-name">
            <Link href={bookHref(book.id)} scroll={false} prefetch={false} className="book-link">{book.title}</Link>
          </h2>
          {book.author && <span className="now-by">{book.author}</span>}
          <span className="grow" />
          {book.pages ? <span className="now-pages"><b className="mono">{book.pages.toLocaleString()}</b> pages</span> : null}
        </div>
        <WhereItSits levels={book.levels} />
      </div>
      <div className="now-status">
        <BookStatus bookId={book.id} title={book.title} menu={false} glyph={false} status={book.status} listened={book.listened}
          startedOn={book.started_on} startPrecision={book.started_on_precision} />
      </div>
      {next && (
        <div className="now-next">
          <span className="now-next-text">
            Next in <span className="now-next-name"><FollowName kind={next.kind} id={next.entityId} name={next.name} /></span>
            : <Link href={bookHref(next.id)} scroll={false} prefetch={false} className="book-link">{next.title}</Link>
          </span>
          <span className="now-next-go" aria-hidden="true">›</span>
        </div>
      )}
      {(foot || others.length > 0) && (
        <div className="now-feet">
          {foot && <p className="now-foot">{foot}</p>}
          <AlsoReading books={others} />
        </div>
      )}
    </section>
  );
}
