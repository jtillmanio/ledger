import Link from "next/link";
import BookListTabs from "@/components/BookListTabs";
import ListSort from "@/components/ListSort";
import { seriesHref } from "@/components/BookPlace";
import EmptySlate from "@/components/EmptySlate";
import { fillShare } from "@/components/WhereItSits";
import type { SeriesShow, SeriesSummary } from "@/db/grouping-queries";
import { STARTED_HREF } from "@/lib/inbox";
import { listHref, type Dir, type ListSort as ListSortName } from "@/lib/list-sort";

// A series' own page (task 5.9): its address lives with the place line that links to it (TASK-125).
export { seriesHref };

export const SERIES_LEDE = "Every series you have books in, and the next one to read";

/**
 * One series' row: its name, how far through it you are (`read / total` in mono), its author, the next book
 * to read or *All read*, and a meter. The name is a link to the series' own page (task 5.9, 2 of 3), named by
 * the series, and its `row-link` overlay makes the whole row the target; the chevron says so.
 */
function SeriesRowItem({ s }: { s: SeriesSummary }) {
  return (
    <li className="row series-row">
      <div className="rb">
        <span className="rh">
          <Link className="row-link rt" href={seriesHref(s.id)}>{s.name}</Link>
          <span className="rm mono">{s.read} / {s.total}</span>
        </span>
        {s.author && <div className="rs">{s.author}</div>}
        {s.next ? (
          <div className="rs series-next">
            <span className="series-next-k">Next up</span>
            <span className="series-next-t">{s.next.title}</span>
            {s.next.position !== null && <span className="mono">#{s.next.position}</span>}
          </div>
        ) : s.read >= s.total ? (
          <div className="rs"><span aria-hidden="true">✓</span> All read</div>
        ) : null}
        {/* Filled with --ready, as every progress meter is (D-26). More read than the total draws full, and
            the count beside the name keeps the true figures. */}
        <span className="meter" aria-hidden="true"><i style={{ width: `${fillShare(s.read, s.total) * 100}%` }} /></span>
      </div>
      <span className="chev" aria-hidden="true">&#8250;</span>
    </li>
  );
}

/** The address of each cut: *Started* is the bare page, *All* is `?show=all` (task 5.9c), the order kept (5.47). */
const cutHref = (show: SeriesShow, sort: ListSortName, dir: Dir) => listHref("series", { show }, sort, dir);

const plural = (n: number) => `${n} series`;

/** *Started 4 · All 5*: real links, so a reload and Back keep the cut; the open one carries `aria-current`. */
function SeriesChips({ show, counts, sort, dir }: {
  show: SeriesShow; counts: { started: number; all: number }; sort: ListSortName; dir: Dir;
}) {
  return (
    <div className="filters genre-row series-chips" role="group" aria-label="Show">
      {(["started", "all"] as const).map((k) => (
        <Link key={k} prefetch={false} href={cutHref(k, sort, dir)} className="chip" aria-current={k === show || undefined}
              aria-label={`${k === "started" ? "Started" : "All"}, ${plural(counts[k])}`}>
          {k === "started" ? "Started" : "All"} <span className="n">{counts[k]}</span>
        </Link>
      ))}
    </div>
  );
}

/**
 * The Series page's body (task 5.9, 5.9c; mockup `series`): the series you have started or follow (*Started*,
 * the page's own address) or every series you have books in (*All*), each with `read / total`, a meter filled
 * with --ready (D-26) and the next book to read; in progress first, then not started, then complete (the
 * query's order). With no series at all it is an empty slate whose one action is *Add a book*; with none
 * started it names *All* and its count, never a blank page (the chips stay, so the way out is a tap). The
 * *Series · Universes* row (task 5.11b) is under the title in every state. While `started` (the series you were
 * partway through still waiting for their one review, task 5.37, TASK-218, D-218) is above 0, a grey *Review 84
 * series you've started →* under the list links to that review. *Sort* (task 5.47, D-227 (2)) sits in its own row
 * under the chips while there are rows to sort, *In progress first* by default; the chips keep it.
 */
export default function SeriesList({ series, show, counts, started = 0, sort = "in-progress", dir = "asc" }: {
  series: SeriesSummary[]; show: SeriesShow; counts: { started: number; all: number; universes: number };
  started?: number; sort?: ListSortName; dir?: Dir;
}) {
  const tabs = <BookListTabs current="series" counts={{ series: counts.all, universes: counts.universes }} />;
  if (counts.all === 0) {
    return (
      <main className="series-page">
        <h1 className="series-head">Series</h1>
        {tabs}
        <div className="series-list">
          <EmptySlate title="No series yet" href="/books/add" label="Add a book">
            A series shows up here once a book you add belongs to one.
          </EmptySlate>
        </div>
      </main>
    );
  }
  return (
    <main className="series-page">
      <div className="series-head">
        <h1>Series</h1>
        <p className="lede">{SERIES_LEDE}</p>
      </div>
      {tabs}
      <SeriesChips show={show} counts={counts} sort={sort} dir={dir} />
      {series.length > 0 && (
        <div className="filters list-sort" role="group" aria-label="Order">
          <ListSort list="series" params={{ show }} sort={sort} dir={dir} />
        </div>
      )}
      {series.length === 0 ? (
        <div className="series-list">
          <EmptySlate title="Nothing started yet" href={cutHref("all", sort, dir)} label={`All ${plural(counts.all)}`}>
            A series shows here once you read or start a book in it, or follow it.
          </EmptySlate>
        </div>
      ) : (
        <ul className="group series-rows series-list" aria-label={show === "all" ? "All series" : "Started series"}>
          {series.map((s) => <SeriesRowItem key={s.id} s={s} />)}
        </ul>
      )}
      {/* Under the list, so it moves no row when it arrives: the skeleton can't know whether it is drawn. */}
      {started > 0 && (
        <p className="series-started-line">
          <Link href={STARTED_HREF} prefetch={false}>
            Review {started.toLocaleString("en-US")} series you&apos;ve started <span aria-hidden="true">→</span>
          </Link>
        </p>
      )}
    </main>
  );
}
