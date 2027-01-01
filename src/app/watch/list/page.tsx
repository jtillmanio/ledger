import type { Metadata } from "next";
import Link from "next/link";
import AddToTitleShelf from "@/components/AddToTitleShelf";
import { DashboardVerbs, HeaderVerbs, ThumbBar } from "@/components/ThumbBar";
import TitleRow, { titleFacts } from "@/components/TitleRow";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchFilters from "@/components/WatchFilters";
import { PutBack, ViewsRow, WatchViewsProvider } from "@/components/WatchViews";
import WatchSearch from "@/components/WatchSearch";
import { RefreshWhereToWatch } from "@/components/WhereToWatch";
import { watchFacets, watchList, watchViewRows, watchViews, type ListRow, type ViewRow, type WatchFacets, type WatchView } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { WATCH_LIST_PATH, filterWords, isFiltered, parseViewId, parseWatchFilter } from "@/lib/watch-filters";
import { personHref } from "@/lib/watch-person";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch list · Ledger" };

// The watch list, at /watch/list since 8.7 (TASK-196) made /watch the dashboard. With nothing tracked, it is the TMDB search at full width, three example queries and the attribution,
// never a *no items* message (task 8.2, TASK-185; frame B27; D-28). The thumb bar then holds *Save to inbox*
// (task 1.8b), the fallback when TMDB has nothing; once something is tracked it holds *+ Add*, which opens
// /watch/add, and the page is the watch list (task 8.3, TASK-187; frame B16): every film and show with its
// facts, a show's derived progress, and the status, day and rating in place. The facets (the whole list's
// counts, and what the chips offer) say whether anything is tracked, so the list may come back empty under a
// filter (TASK-188): then the filters stay and the page says nothing matches, with a way to clear them. The
// filters are `?kind=…&genre=…` (`src/lib/watch-filters.ts`). TMDB is credited at the foot of every /watch page
// (8.1, its free tier's condition).
//
// Saved views (task 8.3, TASK-190; frames B16–B18): the toolbar row above the controls lists them, and
// `?view=<id>` opens one. Its filters set the chips, its members are `watchViewRows`' (*filter ∪ added −
// removed*, TASK-189): a row there by hand carries a grey *added* tag, and the titles taken out list under a
// collapsed *Removed from this view*, each with *Put back*. A view with nothing in it is an empty slate whose one
// action opens the whole list, where every row's ⋯ has *Add to view…*. An id that names no view opens the plain
// list. Reads: without a view, the list, the facets and the views together (one wave); with one, the views first
// (the open view's filters are among them), then its list and the facets (two waves; test/query-budget.test.ts).
//
// *Add these N to a shelf…* (task 8.6, TASK-202; frames B16, B18): under the rows of a saved view or a filtered list,
// it puts every title shown onto a title shelf in the list's order (`AddToTitleShelf`). The shelf doesn't follow
// the filter afterwards (D-229 (4)). The whole list has none: a filter or a view says what *these* are.
//
// Where to watch (task 8.9, TASK-205; D-74, MR-Q22): *Refresh where to watch · N titles* under the rows asks TMDB
// for the titles shown, only on that tap; the *Where to watch* filter (`provider=`) reads each title's latest
// snapshot, and a saved view can hold it.
export default async function WatchList({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUserId();
  const params = await searchParams;
  const viewId = parseViewId(params);
  const known = viewId ? await watchViews() : null;
  const view: WatchView | null = known?.find((v) => v.id === viewId) ?? null;
  const filter = view ? view.filters : parseWatchFilter(params);
  let views: WatchView[];
  let rows: (ListRow | ViewRow)[];
  let removed: ListRow[] = [];
  let facets: WatchFacets;
  if (view) {
    let list;
    [list, facets] = await Promise.all([watchViewRows(view), watchFacets(filter.person)]);
    ({ rows, removed } = list);
    views = known!;
  } else if (known) {
    [rows, facets] = await Promise.all([watchList(filter), watchFacets(filter.person)]);
    views = known;
  } else {
    [rows, facets, views] = await Promise.all([watchList(filter), watchFacets(filter.person), watchViews()]);
  }
  const tracking = facets.total > 0;
  const filtered = isFiltered(filter);
  const names = views.map((v) => ({ id: v.id, name: v.name }));
  const current = view ? { id: view.id, name: view.name } : null;
  const byHand = rows.filter((r) => "added" in r && r.added).length;
  const words = view ? filterWords(view.filters, facets.person) : null;
  // A row's ⋯ has something to offer: a view to add to, or the view to take it out of.
  const menu = current !== null || names.length > 0;
  return (
    <DashboardVerbs config={{ kind: "empty", verb: tracking ? { label: "+ Add", href: "/watch/add" } : { label: "Save to inbox", href: "/inbox" } }}>
      <main>
        <header className="pagehead">
          <div className="titlerow">
            <h1 tabIndex={-1}>Watch</h1>
            {tracking ? <span className="unit">time · seasons</span> : <span className="small muted">Films and shows, by the season.</span>}
          </div>
          <HeaderVerbs />
        </header>
        {tracking ? (
          <WatchViewsProvider views={names} current={current}>
            <ViewsRow views={names} current={current} filter={filter} filtered={filtered} />
            <div className="dash-cols watch-cols">
              <aside className="dash-side watch-side" aria-label="Filters">
                <WatchFilters filter={filter} facets={facets} />
              </aside>
              <div className="dash-main">
                {view ? (
                  // B16's line: the view's definition after its count, its filters and then what it holds by
                  // hand. A view with no filters is all by hand, which its rows' tags say, so it has neither.
                  <p className="lede watch-count">
                    <span className="mono">{rows.length}</span> in <b>{view.name}</b>
                    {words && <>: {words}{byHand > 0 && <>, plus <span className="mono">{byHand}</span> added by hand</>}</>}.
                  </p>
                ) : filtered ? (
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
                  <>
                    <div className="rows title-rows">
                      {rows.map((row) => <TitleRow key={row.id} row={row} added={"added" in row && row.added} menu={menu} />)}
                    </div>
                    {(view || filtered) && <AddToTitleShelf titleIds={rows.map((r) => r.id)} />}
                    <RefreshWhereToWatch titleIds={rows.map((r) => r.id)} />
                  </>
                ) : view ? (
                  <div className="slate view-empty">
                    <b>{filtered ? `Nothing in ${view.name} now.` : `Nothing in ${view.name} yet.`}</b>
                    <p>Add titles to it with <i>Add to view…</i> on any title&rsquo;s ⋯ in the whole list.</p>
                    <Link href={WATCH_LIST_PATH} prefetch={false} className="btn">Open the whole list</Link>
                  </div>
                ) : (
                  <div className="empty watch-empty">
                    <b>Nothing matches these filters.</b>
                    <Link href={WATCH_LIST_PATH} prefetch={false} className="btn sec">Clear filters</Link>
                  </div>
                )}
                {removed.length > 0 && (
                  <details className="view-removed">
                    <summary>Removed from this view <span className="n">{removed.length}</span></summary>
                    <ul className="view-removed-list">
                      {removed.map((r) => {
                        const facts = titleFacts(r);
                        return (
                          <li key={r.id} className="view-removed-row" data-title-id={r.id}>
                            <span className="rb">
                              <span className="row-title">{r.name}</span>
                              {r.person && (
                                <span className="row-sub">
                                  {r.kind === "tv" ? "Created by" : "Directed by"}{" "}
                                  {r.person_id ? <Link href={personHref(r.person_id)} prefetch={false}>{r.person}</Link> : r.person}
                                </span>
                              )}
                              {facts && <span className="row-sub">{facts}</span>}
                            </span>
                            <PutBack titleId={r.id} name={r.name} />
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
              </div>
            </div>
          </WatchViewsProvider>
        ) : (
          <WatchSearch first />
        )}
        <TmdbCredit />
      </main>
      <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
