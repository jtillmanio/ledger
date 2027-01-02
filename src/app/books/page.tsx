import type { Metadata } from "next";
import Link from "next/link";
import BetweenBooks from "@/components/BetweenBooks";
import BooksNow, { nowLede } from "@/components/BooksNow";
import CalibreSyncLine from "@/components/CalibreSyncLine";
import ComingOutLine, { comingOutCounts } from "@/components/ComingOutLine";
import OnDeckRow from "@/components/OnDeckRow";
import ParkedReviewLine from "@/components/ParkedReviewLine";
import PlanReminderLine from "@/components/PlanReminderLine";
import PlanShelf from "@/components/PlanShelf";
import CarriedNotice from "@/components/CarriedNotice";
import QuarterCloseLine from "@/components/QuarterCloseLine";
import QuarterPaceLine from "@/components/QuarterPaceLine";
import QuarterStrip from "@/components/QuarterStrip";
import { DashboardVerbs, HeaderVerbs, ThumbBar, type BarConfig } from "@/components/ThumbBar";
import { booksInHand, keepGoing, lastFinish, onDeck, quarterShelf, yearSoFar } from "@/db/book-dashboard-queries";
import { planAcceptance, planCapacity, planReminder, quarterBlocks, quarterClose, quarterPace, unplannedInHand } from "@/db/plan-queries";
import { inboxCount, lastCalibreSync, parkedReview, readingSettings, wantedReleases } from "@/db/shared-queries";
import { carryOnRender, carrySkipped } from "@/db/carry";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { decisionState } from "@/lib/plan-rail";
import { folds } from "@/lib/quarter-close";
import { BOOKS_NEXT_HREF } from "@/lib/status-tabs";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Books · Ledger" };

/** How many On deck rows the side rail shows; *All N* opens the rest on Status. */
const DECK_ROWS = 3;
/** How many books *Or keep going* lists between books (task 2.2d). */
const KEEP_ROWS = 3;

/**
 * The books dashboard (task 2.2, F-22; feel pass D-40, STYLE_GUIDE §14.1–§14.2, §14.6). Five
 * slots, in this order: Now (the book in hand, or *Between books*), *Up next in Qn*, *This
 * quarter*, *On deck*, *2026 so far*; then the thumb bar. From 1024px the first three are main
 * and the last two the side rail, the DOM order unchanged. Never the backlog. This year and
 * this quarter are the Eastern day's (task 1.16).
 */
export default async function Books({ searchParams }: { searchParams?: Promise<{ carry?: string | string[] }> } = {}) {
  const userId = await requireUserId();
  const day = today();
  const year = Number(day.slice(0, 4));
  const q = Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1;
  const period = `${year}-Q${q}`;
  const quarter = `Q${q}`;

  // A quarter that has ended hands its books in hand to the one you're in, on the first render on or after the new
  // quarter's first day (task 5.35, TASK-213, D-210; idempotent, one read on every other day). It comes first: the reads
  // below must see the carried plan. A failure is logged and the page draws, as a dashboard must. `?carry=off` is the one
  // visit after the carried toast's Undo (TASK-214), which would otherwise carry them again.
  const carried = await carryOnRender(userId, day, carrySkipped((await searchParams)?.carry));

  // Your pace is read once: Now's evenings use it, and so does an empty year's capacity.
  const pace = readingSettings(userId);
  // One wave (architecture § Operational posture): Now's *Next in* rides on booksInHand, and
  // *Or keep going* (2.2d) leaves out the quarter's offer itself, so neither waits on another read. The rollup's
  // *Coming out* line (5.7) reads the page's own query, so its counts are the list's; the parked review's (5.15)
  // reads the same rule `/parked` and the Inbox do, and *Plan Q1 2027 →* (5.34) the same `planReminder` the Inbox row does.
  const [hand, last, shelf, blocks, unplanned, capacity, deck, soFar, settings, inbox, keep, acceptance, synced, wanted, review, quarterNow, planDue, closing] = await Promise.all([
    booksInHand(userId),
    lastFinish(userId),
    quarterShelf(userId, period),
    quarterBlocks(userId, period),
    unplannedInHand(userId, period, day),
    planCapacity(userId, year, pace),
    onDeck(userId, DECK_ROWS),
    yearSoFar(userId, year),
    pace,
    inboxCount(userId),
    keepGoing(userId, period, KEEP_ROWS, day),
    planAcceptance(year),
    lastCalibreSync(),
    wantedReleases(userId, day),
    parkedReview(userId),
    quarterPace(userId, day),
    planReminder(userId, day),
    quarterClose(userId, day),
  ]);
  // The quarter's review (task 5.35, TASK-214): its line, or folded into the plan's when that is due for the quarter you're in.
  const close = { quarter: closing.quarter, into: closing.into, due: closing.due, left: closing.decide.length };
  const folded = folds(planDue, close);
  // The strip's overage is grey once the year is accepted as a stretch year (task 2.7); the card itself is the plan page's.
  const settled = decisionState(capacity.year, acceptance?.acceptedTotal ?? null) === "settled";

  // Now is the most recent start; the others are its *Also reading* (5.29), from the same read.
  const hero = hand[0] ?? null;
  // Between books, the offer is the quarter's lowest-ordinal book still to read (D-37), a planned reread too (5.32).
  const offer = shelf[0] ?? null;
  const config: BarConfig = {
    kind: "books",
    book: hero && { id: hero.id, title: hero.title, status: hero.status },
    next: offer && { id: offer.id, title: offer.title, status: offer.reread ? "read" : "to_read" },
  };

  return (
    <DashboardVerbs config={config}>
    <main className="books-dash">
      {carried && <CarriedNotice into={carried.into} moves={carried.moves} />}
      {/* From 1024px the sticky glass band that holds the verbs (STYLE_GUIDE §14.6). */}
      <header className="pagehead">
        <div className="titlerow"><h1 tabIndex={-1}>Books</h1></div>
        <HeaderVerbs />
      </header>
      <p className="dash-lede">{hero ? nowLede(hero, day) : "No books in progress."}</p>
      {/* Beside the inbox chip, one plain grey line once the last Calibre sync is over a week old (task 4.4). */}
      <div className="dash-notes">
        {inbox > 0 && (
          <p className="inbox-line">
            <Link href="/inbox" className="chip inbox-chip"><span className="mono">{inbox}</span> in inbox</Link>
          </p>
        )}
        <CalibreSyncLine ranAt={synced} />
      </div>

      <div className="dash-cols">
        <div className="dash-main">
          {hero
            ? <BooksNow book={hero} settings={settings} next={hero.next_in} others={hand.slice(1)} />
            : <BetweenBooks last={last} offer={offer} quarter={quarter} today={day} keep={keep} />}
          <PlanShelf rows={shelf} period={period} quarter={quarter} />
          <QuarterStrip cap={capacity.quarters[q - 1]} blocks={blocks} unplanned={unplanned} inHand={hero?.id ?? null} settled={settled} />
          {/* The quarter you're in won't fit its days left (task 5.27): one amber line under the strip, grey once kept. */}
          {quarterNow?.warn && <QuarterPaceLine pace={quarterNow} />}
        </div>

        <aside className="dash-side books-side" aria-label="On deck and this year">
          <section aria-labelledby="deck-head" data-slot="situation">
            <div className="slot-head">
              <h2 id="deck-head" tabIndex={-1}>On deck</h2>
              <span className="mono n">{deck.total}</span>
              <span className="grow" />
              {deck.total > deck.rows.length && (
                <Link href={`${BOOKS_NEXT_HREF}#plan-deck`} prefetch={false} className="btn sec">All {deck.total}</Link>
              )}
            </div>
            {deck.rows.length === 0 ? (
              <p className="deck-empty">Nothing on deck. Books without a planned year appear here.</p>
            ) : (
              <div className="deck-list">
                {deck.rows.map((b) => <OnDeckRow key={b.id} book={b} period={period} quarter={`${quarter} ${year}`} />)}
                <p className="deck-note">No year yet. First in line when a quarter has room.</p>
              </div>
            )}
          </section>

          {/* Three counts, all this year (§14.1 Rollup). Plain text until Stats (6.2) exists. Then, when there is
              any, the books you're waiting for that are out or due this month (task 5.7, D-35): grey, a link. */}
          <section className="year-so-far" aria-labelledby="year-head" data-slot="rollup">
            <h2 id="year-head">{year} so far</h2>
            <dl>
              <div>
                <dt>{soFar.listened > 0 ? `books · ${soFar.listened} listened` : "books"}</dt>
                <dd className="mono">{soFar.books.toLocaleString()}</dd>
              </div>
              <div><dt>pages</dt><dd className="mono">{soFar.pages.toLocaleString()}</dd></div>
              <div><dt>new authors</dt><dd className="mono">{soFar.newAuthors.toLocaleString()}</dd></div>
            </dl>
            <ComingOutLine {...comingOutCounts(wanted, day)} />
            {/* Plan the next quarter, while it is due (task 5.34, D-210): grey, a link, after Coming out's line. */}
            {!folded && <QuarterCloseLine close={close} />}
            <PlanReminderLine period={planDue} close={folded ? close : null} />
            {/* The parked review, when it is due (task 5.15, D-105): grey, a link, after Coming out's line. */}
            <ParkedReviewLine due={review.due} count={review.books} />
            {/* Everything in the middle of and everything finished (task 5.12): a grey link, as *Coming out*'s line. */}
            <p className="progress-link">
              <Link href="/progress?medium=books" prefetch={false}>In the middle of · Completed <span aria-hidden="true">→</span></Link>
            </p>
          </section>
        </aside>
      </div>
    </main>
    <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
