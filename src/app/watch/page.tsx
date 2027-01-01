import type { Metadata } from "next";
import { DashboardVerbs, HeaderVerbs, ThumbBar, type BarConfig } from "@/components/ThumbBar";
import ParkedReviewLine from "@/components/ParkedReviewLine";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchNow from "@/components/WatchNow";
import WatchPaused from "@/components/WatchPaused";
import WatchPosition from "@/components/WatchPosition";
import WatchSearch from "@/components/WatchSearch";
import WatchUpNext from "@/components/WatchUpNext";
import CheckNewSeasons from "@/components/CheckNewSeasons";
import {
  seasonsCheck, watchNow, watchPaused, watchPosition, watchTracksAny, watchUpNext, watchYearSoFar, type WatchNowRow,
} from "@/db/watch-queries";
import { parkedReview } from "@/db/shared-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { dayWhen } from "@/lib/format";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { parseUpNext, startHref, startVerb } from "@/lib/watch-filters";
import { nowMark } from "@/lib/watch-mark";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch · Ledger" };

/** The dashboard's lede, above the slots (§14.1): what is under way, in a sentence. */
function nowLede(row: WatchNowRow | undefined): string {
  if (!row) return "Nothing under way.";
  if (row.kind === "movie") return `Watching ${row.name}.`;
  const day = dayWhen(row.started_on, "exact");
  return `Season ${row.season_number} of ${row.name}${day ? `, started ${day}` : ""}.`;
}

/**
 * The watch dashboard (task 8.7, TASK-196; F-53; D-40, D-179, D-180, D-216, FP-D12; STYLE_GUIDE §14.1, frames
 * B1–B6 and B27). The slots in the order every dashboard keeps: **Now** (the one hero, the season as the unit),
 * **Up next** (a shelf of posters, *All · Film · TV* and genre chips, no Reorder), then the situation, **Paused**
 * (shows untouched for more than four weeks, grey rows with no nudge), and **2026 so far** (three counts, then *Review N parked →* while the parked review is due, task 8.8). From
 * 1024px the last two are the side column, the DOM order unchanged. **Position** (TASK-197) follows Up next in
 * main, in slot order (D-179): the first show in Now, franchise → seasons; with no show in Now there is none.
 * There is no *What's reachable* (D-216 (1)). The thumb bar: *Mark S2 watched · + Add* (D-180).
 *
 * The reads are TASK-195's and Position's, one statement each and all one wave, on the Eastern day. With nothing tracked the
 * page is the first run (B27): the TMDB search at full width, as /watch was before (task 8.2), never a *no
 * items* slate. The list is /watch/list. TMDB is credited at the foot (8.1).
 */
export default async function Watch({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const userId = await requireUserId();
  const filter = parseUpNext(await searchParams);
  const day = today();
  const year = Number(day.slice(0, 4));
  const [tracking, now, upNext, paused, soFar, positions, review, seasons] = await Promise.all([
    watchTracksAny(), watchNow(day), watchUpNext(filter, undefined, day), watchPaused(day), watchYearSoFar(year),
    watchPosition(day), parkedReview(userId), seasonsCheck(),
  ]);

  if (!tracking) {
    return (
      <DashboardVerbs config={{ kind: "empty", verb: { label: "Save to inbox", href: "/inbox" } }}>
        <main>
          <header className="pagehead">
            <div className="titlerow">
              <h1 tabIndex={-1}>Watch</h1>
              <span className="small muted">Films and shows, by the season.</span>
            </div>
            <HeaderVerbs />
          </header>
          <WatchSearch first />
          <TmdbCredit />
        </main>
        <ThumbBar variant="dash" />
      </DashboardVerbs>
    );
  }

  const hero = now[0];
  const next = upNext.rows[0];
  const show = now.find((r) => r.kind === "tv");
  const position = show ? positions.find((p) => p.id === show.id) : undefined;
  const config: BarConfig = {
    kind: "watch",
    mark: hero ? nowMark(hero) : null,
    start: next ? { ...startVerb(next), href: startHref(next) } : null,
  };

  return (
    <DashboardVerbs config={config}>
      <main className="watch-dash">
        <header className="pagehead">
          <div className="titlerow"><h1 tabIndex={-1}>Watch</h1></div>
          <HeaderVerbs />
        </header>
        <p className="dash-lede">{nowLede(hero)}</p>

        <div className="dash-cols">
          <div className="dash-main">
            <WatchNow rows={now} imageBase={DEFAULT_IMAGE_BASE} now={new Date().toISOString()} />
            <WatchUpNext upNext={upNext} filter={filter} imageBase={DEFAULT_IMAGE_BASE} />
            {position && <WatchPosition row={position} />}
          </div>

          <aside className="dash-side watch-side-col" aria-label="Paused and this year">
            <WatchPaused rows={paused} imageBase={DEFAULT_IMAGE_BASE} />

            {/* Three counts, all this year (§14.1 Rollup; D-216 (4): each watch counts, a rewatch in its own year). */}
            <section className="year-so-far watch-year" aria-labelledby="year-head" data-slot="rollup">
              <h2 id="year-head">{year} so far</h2>
              <dl>
                <div><dt>{soFar.films === 1 ? "film" : "films"}</dt><dd className="mono">{soFar.films.toLocaleString()}</dd></div>
                <div><dt>{soFar.seasons === 1 ? "season" : "seasons"}</dt><dd className="mono">{soFar.seasons.toLocaleString()}</dd></div>
                <div><dt>{soFar.shows === 1 ? "show finished" : "shows finished"}</dt><dd className="mono">{soFar.shows.toLocaleString()}</dd></div>
              </dl>
              {/* The one parked review, while it is due and a film or show is parked (task 8.8, TASK-200, D-182, F4). */}
              <ParkedReviewLine due={review.due} count={review.watch} href="/parked#parked-watch" />
            </section>
            {/* *Checked 3 days ago · Check for new seasons* while a show is running (task 8.9, TASK-203, MR-Q22). */}
            <CheckNewSeasons shows={seasons.shows} checkedAt={seasons.checked_at} now={new Date().toISOString()}
              label="Check for new seasons" />
            <TmdbCredit />
          </aside>
        </div>
      </main>
      <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
