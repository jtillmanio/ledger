import type { Metadata } from "next";
import StatusTabs from "@/components/StatusTabs";
import WatchStatusPanel, { watchCounts } from "@/components/WatchStatusPanel";
import { seasonsCheck, watchDone, watchInFlight, watchStatusNext } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { parseTab } from "@/lib/status-tabs";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { parseUpNext, WATCH_STATUS_PATH } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch by status · Ledger" };

/**
 * Watch status (task 8.8, TASK-198; F-12, F-66, F-69; D-177, D-179, MR-D15; frames B7–B15 in
 * design/MR-B1-Watch-dashboard-2.dc.html): the 1.9 screen with film and TV rows, the same three tabs as comics
 * and books, in that order and under those names. *In flight* is the shows being watched, then the films, then
 * the shows waiting for a new season; *Up next* is what is to watch, oldest added first, narrowed by *All · Film
 * · TV* and a genre (`?kind=&genre=`, read as the dashboard's); *Done* is what is watched, by year, with the
 * dropped titles under *Stopped*. The three reads are one wave, so every tab's count is the rows it draws. The
 * loading state is ./loading.tsx and the error state the watch segment's (`/watch/error.tsx`).
 */
export default async function WatchStatus({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params] = await Promise.all([searchParams, requireUserId()]);
  const tab = parseTab(params.tab);
  const filter = parseUpNext(params);
  const [inFlight, next, done, seasons] = await Promise.all([
    watchInFlight(), watchStatusNext(filter), watchDone(), seasonsCheck(),
  ]);
  const data = { inFlight, next, done, filter, seasons };
  return (
    <main>
      <h1 tabIndex={-1}>Watch by status</h1>
      <StatusTabs base={WATCH_STATUS_PATH} tab={tab} counts={watchCounts(data)}>
        <WatchStatusPanel tab={tab} imageBase={DEFAULT_IMAGE_BASE} {...data} />
      </StatusTabs>
    </main>
  );
}
