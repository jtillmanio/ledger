import { Fragment } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import CarriedNotice from "@/components/CarriedNotice";
import Capture, { ResolvePick, WriteNote } from "@/components/Capture";
import { CloseOpener } from "@/components/QuarterCloseSheet";
import { carryOnRender, carrySkipped } from "@/db/carry";
import { bookNameDifferences } from "@/db/collection-queries";
import { lastTouchedRun } from "@/db/comics-queries";
import { startedSeriesCount } from "@/db/follow-queries";
import { planReminder, quarterClose } from "@/db/plan-queries";
import { parkedReview, unresolvedNotes } from "@/db/shared-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { quarterName } from "@/lib/format";
import {
  jotted, parkedMedia, parkedReviewLine, planReminderHref, planReminderLine, resolveHref, STARTED_HREF, startedSeriesLine,
} from "@/lib/inbox";
import { folds, leftFrom } from "@/lib/quarter-close";
import { NAMES_HREF, namesWaiting } from "@/lib/source-names";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Inbox · Ledger" };

/**
 * The quick-capture inbox (task 1.4b; architecture § Routes and data access, `/inbox`; mockup
 * `capture`): the capture field, then the notes still waiting, newest first,
 * each with **Resolve** into the add flow its kind names. Side by side from
 * 1024px, so jotting a note and clearing one are the same visit. When the
 * parked review is due (task 5.15, TASK-111, D-105), one *Parked review* row
 * with **Review** (a link to `/parked`) heads the list until it is done, and the
 * heading counts it, and, above it, one *Plan Q1 2027* row with **Plan** (a link to the plan page, its sheet open on
 * that quarter) while the next quarter is due to be planned (task 5.34, TASK-212, D-210). The dashboards' inbox chip
 * still counts notes only. A quarter that has ended and left books to decide adds one *Close Q4 2026* row with **Review**
 * (a button: it opens the review's sheet) above the plan's, unless the plan is due for the quarter they move into, when the
 * Plan row carries it (*· 2 left from Q4*; task 5.35, TASK-214, D-210). While any series you were partway through waits
 * for its one review, a *Series you've started* row (*84 series to decide*, **Review** a link to `/books/started`) sits
 * under *Parked review*, counted too (task 5.37, TASK-218, D-218). While Calibre or Hardcover calls any book something other than the name you
 * typed, one *Book names* row for all of them (*2 books are named differently in Calibre*, **Review** a link to their
 * list on the Calibre page) sits under it, counted too (task 5.56, TASK-290, D-251). A render on or after a quarter's first day runs the
 * carry first, as the books dashboard's does. The
 * queries go out together (task 0.9).
 */
export default async function Inbox({ searchParams }: { searchParams?: Promise<{ carry?: string | string[] }> } = {}) {
  const userId = await requireUserId();
  const day = today();
  const carried = await carryOnRender(userId, day, carrySkipped((await searchParams)?.carry));
  const [notes, lastRun, review, planDue, closing, started, named] = await Promise.all([
    unresolvedNotes(userId), lastTouchedRun(userId), parkedReview(userId), planReminder(userId, day), quarterClose(userId, day),
    startedSeriesCount(userId, day), bookNameDifferences(),
  ]);
  const noRun = "No run to add issues to yet";
  const close = { quarter: closing.quarter, into: closing.into, due: closing.due, left: closing.decide.length };
  const folded = folds(planDue, close);
  const closeRow = close.due && !folded;
  const names = namesWaiting(named);
  const waiting = notes.length + (review.due ? 1 : 0) + (planDue ? 1 : 0) + (closeRow ? 1 : 0) + (started > 0 ? 1 : 0)
    + (names.books > 0 ? 1 : 0);

  return (
    <main>
      {carried && <CarriedNotice into={carried.into} moves={carried.moves} />}
      <div className="inbox-2up">
        <div>
          <h1 className="t" tabIndex={-1}>Capture</h1>
          <p className="lede">Jot it now, sort it out later.</p>
          <Capture />
        </div>
        <div>
          <h2 className="s">Unresolved<span className="more">{waiting}</span></h2>
          {waiting === 0 ? (
            <div className="slate">
              <p><b>Your inbox is empty.</b> Note a run or book above to review later.</p>
              <WriteNote />
            </div>
          ) : (
            <ul className="group notes" aria-label="Unresolved notes">
              {closeRow && (
                <li className="row note close-review">
                  <span className="rb">
                    <span className="rh"><span className="rt">Close {quarterName(close.quarter)}</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {close.left.toLocaleString("en-US")} {close.left === 1 ? "book" : "books"} left to decide</span>
                  </span>
                  <CloseOpener quarter={close.quarter} className="btn sec sm">
                    Review<span className="sr-only"> {quarterName(close.quarter)}</span>
                  </CloseOpener>
                </li>
              )}
              {planDue && (
                <li className="row note plan-reminder">
                  <span className="rb">
                    <span className="rh"><span className="rt">Plan {quarterName(planDue)}</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {planReminderLine(planDue, day)}{folded ? ` · ${leftFrom(close)}` : ""}</span>
                  </span>
                  <Link prefetch={false} href={planReminderHref(planDue)} className="btn sec sm" aria-label={`Plan ${quarterName(planDue)}`}>Plan</Link>
                </li>
              )}
              {review.due && (
                <li className="row note parked-review">
                  <span className="rb">
                    <span className="rh"><span className="rt">Parked review</span></span>
                    {/* Every medium's count, a badge for each with something parked (task 8.8, TASK-200, D-182, F3). */}
                    <span className="rs">{parkedMedia(review).map((m) => <Fragment key={m}><span className="bdg dn">{m}</span>{" "}</Fragment>)}{parkedReviewLine(review)}</span>
                  </span>
                  <Link prefetch={false} href="/parked" className="btn sec sm" aria-label="Review parked items">Review</Link>
                </li>
              )}
              {started > 0 && (
                <li className="row note started-review">
                  <span className="rb">
                    <span className="rh"><span className="rt">Series you&apos;ve started</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {startedSeriesLine(started)}</span>
                  </span>
                  <Link prefetch={false} href={STARTED_HREF} className="btn sec sm" aria-label="Review series you've started">Review</Link>
                </li>
              )}
              {names.books > 0 && (
                <li className="row note names-review">
                  <span className="rb">
                    <span className="rh"><span className="rt">Book names</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {names.line}</span>
                  </span>
                  <Link prefetch={false} href={NAMES_HREF} className="btn sec sm" aria-label="Review books named differently">Review</Link>
                </li>
              )}
              {notes.map((n) => {
                const note = { id: n.id, text: n.raw_text };
                const href = n.kind === null ? null : resolveHref(note, n.kind, lastRun);
                return (
                  <li key={n.id} className="row note">
                    <span className="rb">
                      <span className="rh"><span className="rt">{n.raw_text}</span></span>
                      <span className="rs">
                        <span className="bdg dn">{n.kind ?? "unsure"}</span>{" "}
                        <time dateTime={new Date(n.created_at).toISOString()}>{jotted(n.created_at)}</time>
                      </span>
                    </span>
                    {n.kind === null ? (
                      <ResolvePick id={n.id} text={n.raw_text} links={[
                        { label: "Books", href: resolveHref(note, "books", lastRun) },
                        { label: "Comics", href: resolveHref(note, "comics", lastRun), reason: noRun },
                        { label: "Watch", href: resolveHref(note, "watch", lastRun) },
                        { label: "Music", href: resolveHref(note, "music", lastRun) },
                      ]} />
                    ) : href ? (
                      <Link prefetch={false} href={href} className="btn sec sm" aria-label={`Resolve: ${n.raw_text}`}>Resolve</Link>
                    ) : (
                      <span className="resolve">
                        <button type="button" className="btn sec sm" aria-disabled="true" aria-describedby={`why-${n.id}`}
                          aria-label={`Resolve: ${n.raw_text}`}>Resolve</button>
                        <span id={`why-${n.id}`} className="small muted">{noRun}</span>
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {/* Until New Run (3.2), a comics note resolves into Add issues (owner, 2026-10-09). */}
          <p className="lede inbox-foot">
            Resolving a comics note opens Add issues. Resolving a books note opens Add books with the note as the search.
          </p>
        </div>
      </div>
    </main>
  );
}
