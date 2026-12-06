import type { Metadata } from "next";
import Link from "next/link";
import Capture, { ResolvePick, WriteNote } from "@/components/Capture";
import { lastTouchedRun, parkedReview, planReminder, unresolvedNotes } from "@/db/queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { quarterName } from "@/lib/format";
import { jotted, parkedReviewLine, planReminderHref, planReminderLine, resolveHref } from "@/lib/inbox";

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
 * still counts notes only. The
 * queries go out together (task 0.9).
 */
export default async function Inbox() {
  const userId = await requireUserId();
  const day = today();
  const [notes, lastRun, review, planDue] = await Promise.all([
    unresolvedNotes(userId), lastTouchedRun(userId), parkedReview(userId), planReminder(userId, day),
  ]);
  const noRun = "No run to add issues to yet";
  const waiting = notes.length + (review.due ? 1 : 0) + (planDue ? 1 : 0);

  return (
    <main>
      <div className="inbox-2up">
        <div>
          <h1 className="t">Capture</h1>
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
              {planDue && (
                <li className="row note plan-reminder">
                  <span className="rb">
                    <span className="rh"><span className="rt">Plan {quarterName(planDue)}</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {planReminderLine(planDue, day)}</span>
                  </span>
                  <Link prefetch={false} href={planReminderHref(planDue)} className="btn sec sm" aria-label={`Plan ${quarterName(planDue)}`}>Plan</Link>
                </li>
              )}
              {review.due && (
                <li className="row note parked-review">
                  <span className="rb">
                    <span className="rh"><span className="rt">Parked review</span></span>
                    <span className="rs"><span className="bdg dn">books</span> {parkedReviewLine(review)}</span>
                  </span>
                  <Link prefetch={false} href="/parked" className="btn sec sm" aria-label="Review parked books">Review</Link>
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
