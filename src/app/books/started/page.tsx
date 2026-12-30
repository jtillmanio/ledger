import type { Metadata } from "next";
import StartedSeriesReview from "@/components/StartedSeries";
import { startedSeries } from "@/db/follow-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Series you've started · Ledger" };

/**
 * The series you were partway through, reviewed once (task 5.37, 2 of 2; TASK-218, D-218, F-68; mockup
 * `started`): a page, not a sheet, because the list may run past a hundred series. Every series `started_series`
 * lists today (Eastern, D-67), grouped by your last finish (`startedSeries`), each put On deck or skipped in
 * `StartedSeriesReview`. Reached from the Inbox's *Series you've started* row and, while it has rows, the Series
 * list's grey line; no nav item. One query (task 0.9).
 */
export default async function StartedPage() {
  const userId = await requireUserId();
  const series = await startedSeries(userId, today());
  return (
    <main className="started">
      {/* Focusable, so a decision on the last row has somewhere to put focus (the UX floor). */}
      <h1 tabIndex={-1}>Series you&apos;ve started</h1>
      <p className="lede">Each one once: put its next book On deck, or skip it.</p>
      <StartedSeriesReview series={series} />
    </main>
  );
}
