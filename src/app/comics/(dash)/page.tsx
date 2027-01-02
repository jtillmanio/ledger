import type { Metadata } from "next";
import Link from "next/link";
import { DashboardVerbs, HeaderVerbs, ThumbBar, type BarConfig } from "@/components/ThumbBar";
import QueueButton from "@/components/QueueButton";
import QueueShelf from "@/components/QueueShelf";
import { requireUserId } from "@/lib/auth";
import { QUEUE_HREF } from "@/lib/status-tabs";
import { catalogTotals, inProgressRuns, nextUnread, readyNotQueued, readyToRead, upNext } from "@/db/comics-queries";
import { inboxCount } from "@/db/shared-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Comics · Ledger" };

function pct(n: number) { return `${Math.round(n * 100)}%`; }

// The comics dashboard (design §11): `/` redirects here or to the medium you last touched.
export default async function Comics() {
  const userId = await requireUserId();
  const [reading, ready, catalog, inbox, ahead, queue, unqueued] = await Promise.all([
    inProgressRuns(userId),
    readyToRead(userId, 12),
    catalogTotals(userId),
    inboxCount(userId),
    // The hero run's unread placements, for the thumb bar. Asked for in the
    // same wave as the run it belongs to (nextUnread with no run is that run).
    nextUnread(userId),
    // Slot 2, the Up next shelf (task 1.10): the queue's unstarted runs, in queue order.
    upNext(userId),
    // *Ready, not queued*'s size, the N of *All N* and *pick from N*: the status tab they open counts the same rows (task 1.9).
    readyNotQueued(userId, 1),
  ]);

  // Distinct issues: summing tracks would count a crossover once per track.
  const issuesRead = catalog.read;
  const issuesTotal = catalog.total;
  // The query is LIMITed for the list; the count is the whole list (R2-05).
  const readyTotal = ready[0]?.total ?? 0;
  const notQueued = unqueued[0]?.total ?? 0;

  // The thumb bar (task 1.8b): mark the hero run's next issue, else start the top of Up next
  // (STYLE_GUIDE §14.2), else the first ready run, else pick a run. Start navigates (R1-08).
  const hero = reading[0];
  const start = queue[0] ? { label: `Start ${queue[0].title}`, href: `/comics/${queue[0].id}#p-1` }
    : ready[0] ? { label: `Start ${ready[0].title}`, href: `/comics/${ready[0].id}` }
    : { label: "Pick a run", href: "/comics/runs" };
  const config: BarConfig = hero && ahead.run_id === hero.id && ahead.issues.length > 0
    ? {
      kind: "comics", runId: hero.id, title: hero.title,
      // COUNT() comes back from the database as a string; the toast adds one to it.
      read: Number(hero.read_issues), total: Number(hero.total_issues),
      upcoming: ahead.issues, single: ahead.single_series,
    }
    : { kind: "empty", verb: start };

  return (
    <DashboardVerbs config={config}>
    <main>
      {/* From 1024px this is the sticky glass band that holds the verbs (STYLE_GUIDE §14.6). */}
      <header className="pagehead">
        <div className="titlerow">
          <h1 tabIndex={-1}>Where you are</h1>
          <span className="unit">sequence · issues</span>
        </div>
        <HeaderVerbs />
      </header>
      <p className="muted small mono">
        {issuesRead.toLocaleString()} of {issuesTotal.toLocaleString()} issues read
        {" · "}{readyTotal} runs unlocked and waiting
      </p>
      <p className="small"><Link href="/comics/runs">All runs</Link></p>
      {/* Everything in the middle of and everything finished (task 5.12): a grey link, as the books rollup's. */}
      <p className="small progress-line">
        <Link href="/progress?medium=comics" prefetch={false}>In the middle of · Completed <span aria-hidden="true">→</span></Link>
      </p>
      {/* Notes jotted and not yet resolved (task 1.4b, mockup `dashextras`); none, no chip. */}
      {inbox > 0 && (
        <p className="inbox-line">
          <Link href="/inbox" className="chip inbox-chip"><span className="mono">{inbox}</span> in inbox</Link>
        </p>
      )}

      {/* From 1024px main and the side rail sit side by side (STYLE_GUIDE §14.6), so the
          shelf stops at main's edge (FP-D18); the slots keep their DOM order. */}
      <div className="dash-cols">
      <div className="dash-main">
      {reading.length > 0 && (
        <>
          {/* The status screen's In flight tab (task 1.9); the hero's Also reading row (2.4) links there too. */}
          <div className="slot-head">
            <h2>Mid-run</h2>
            <span className="mono n">{reading.length}</span>
            <span className="grow" />
            <Link href="/comics/status?tab=inflight" prefetch={false} className="btn sec">All {reading.length}</Link>
          </div>
          <div className="rows">
            {/* Each row opens its run at the resume pointer's row (task 1.6). */}
            {reading.map((r) => (
              <article key={r.id} className="row">
                <Link href={`/comics/${r.id}#p-${r.next_ordinal}`} className="row-link">
                  <span className="row-head">
                    <span className="row-title">{r.title}</span>
                    <span className="row-meta mono">
                      {r.read_issues}/{r.total_issues}
                    </span>
                  </span>
                  <span className="row-sub">{`Continue: ${r.next_label}`}</span>
                  <span className="measure"><span style={{ width: pct(r.pct) }} /></span>
                </Link>
              </article>
            ))}
          </div>
        </>
      )}

      <QueueShelf rows={queue} readyCount={notQueued} />
      </div>

      <aside className="dash-side" aria-labelledby="ready-head">
      <div className="slot-head">
        <h2 id="ready-head">Ready when you are</h2>
        <span className="grow" />
        {/* N is computed (D-7): the whole list's size, not the page this shows. */}
        {notQueued > 0 && <Link href={`${QUEUE_HREF}#ready`} prefetch={false} className="btn sec">All {notQueued}</Link>}
      </div>
      <p className="muted small">
        All prerequisites for these are read. Sorted by tier, then length.
      </p>
      {readyTotal > ready.length && (
        <p className="muted small mono">Showing {ready.length} of {readyTotal}.</p>
      )}
      <div className="rows">
        {ready.length === 0 && (
          <div className="empty">
            No runs are ready. Finish a run in progress, or view{" "}
            <Link prefetch={false} href="/comics/runs?readiness=ready_hard">runs with only soft prerequisites left</Link>.
          </div>
        )}
        {ready.map((r) => (
          <article key={r.id} className="row">
            <Link href={`/comics/${r.id}`} className="row-link">
              <span className="row-head">
                <span className="row-title">{r.title}</span>
                <span className="row-meta mono">{r.total_issues} iss</span>
              </span>
              <span className="row-sub">
                {[r.writers, r.tracks.join(", "), r.start_year].filter(Boolean).join(" · ")}
              </span>
              {/* Whys run 2-4 sentences; the first is written to stand alone, so a list
                  shows two lines and the run page shows the rest. */}
              {r.why && <span className="row-sub clamp-2">{r.why}</span>}
            </Link>
            {/* Outside the row's link, so a row is never a control nested in a link (mockup `queue`). */}
            <QueueButton runId={r.id} title={r.title} ordinal={r.queued_ordinal} />
          </article>
        ))}
      </div>
      </aside>
      </div>
    </main>
    <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
