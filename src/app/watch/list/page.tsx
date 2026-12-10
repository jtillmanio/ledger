import type { Metadata } from "next";
import Link from "next/link";
import { DashboardVerbs, HeaderVerbs, ThumbBar } from "@/components/ThumbBar";
import TitleRow from "@/components/TitleRow";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchFilters from "@/components/WatchFilters";
import WatchSearch from "@/components/WatchSearch";
import { watchFacets, watchList } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { WATCH_LIST_PATH, isFiltered, parseWatchFilter } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch list · Ledger" };

// The watch list, at /watch/list since 8.7 (TASK-196) made /watch the dashboard. With nothing tracked, it is the TMDB search at full width, three example queries and the attribution,
// never a *no items* message (task 8.2, TASK-185; frame B27; D-28). The thumb bar then holds *Save to inbox*
// (task 1.8b), the fallback when TMDB has nothing; once something is tracked it holds *+ Add*, which opens
// /watch/add, and the page is the watch list (task 8.3, TASK-187; frame B16): every film and show with its
// facts, a show's derived progress, and the status, day and rating in place. The facets (the whole list's
// counts, and what the chips offer) say whether anything is tracked, so the list may come back empty under a
// filter (TASK-188): then the filters stay and the page says nothing matches, with a way to clear them. The
// filters are `?kind=…&genre=…` (`src/lib/watch-filters.ts`); the list and the facets are one wave. TMDB is
// credited at the foot of every /watch page (8.1, its free tier's condition).
export default async function WatchList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUserId();
  const filter = parseWatchFilter(await searchParams);
  const [rows, facets] = await Promise.all([watchList(filter), watchFacets(filter.person)]);
  const tracking = facets.total > 0;
  const filtered = isFiltered(filter);
  return (
    <DashboardVerbs config={{ kind: "empty", verb: tracking ? { label: "+ Add", href: "/watch/add" } : { label: "Save to inbox", href: "/inbox" } }}>
      <main>
        <header className="pagehead">
          <div className="titlerow">
            <h1>Watch</h1>
            {tracking ? <span className="unit">time · seasons</span> : <span className="small muted">Films and shows, by the season.</span>}
          </div>
          <HeaderVerbs />
        </header>
        {tracking ? (
          <div className="dash-cols watch-cols">
            <aside className="dash-side watch-side" aria-label="Filters">
              <WatchFilters filter={filter} facets={facets} />
            </aside>
            <div className="dash-main">
              {filtered ? (
                <p className="lede watch-count">
                  <span className="mono">{rows.length}</span> of <span className="mono">{facets.total}</span> match.
                </p>
              ) : (
                <p className="lede watch-count">
                  <span className="mono">{facets.total}</span> tracked: <span className="mono">{facets.films}</span> {facets.films === 1 ? "film" : "films"},{" "}
                  <span className="mono">{facets.shows}</span> {facets.shows === 1 ? "show" : "shows"}.
                </p>
              )}
              {rows.length > 0 ? (
                <div className="rows title-rows">
                  {rows.map((row) => <TitleRow key={row.id} row={row} />)}
                </div>
              ) : (
                <div className="empty watch-empty">
                  <b>Nothing matches these filters.</b>
                  <Link href={WATCH_LIST_PATH} prefetch={false} className="btn sec">Clear filters</Link>
                </div>
              )}
            </div>
          </div>
        ) : (
          <WatchSearch first />
        )}
        <TmdbCredit />
      </main>
      <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
