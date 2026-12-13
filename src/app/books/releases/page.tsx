import Link from "next/link";
import AddBooksButton from "@/components/AddBooksButton";
import { BookListSort } from "@/components/BookSort";
import EmptySlate from "@/components/EmptySlate";
import GotIt from "@/components/GotIt";
import BookPlace from "@/components/BookPlace";
import { RowCover, bookInitials } from "@/components/Cover";
import { bookHref } from "@/components/StatusBookRow";
import { wantedReleases, type WantedRelease } from "@/db/queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { bookSub, releaseDay, releaseMonth, subParts } from "@/lib/format";
import { parseBookListSort } from "@/lib/library-sort";

export const dynamic = "force-dynamic";

/** Add books as a sheet over the page, on *Coming out* with its date field (task 5.28): the page refreshes after an add. */
const COMING_OUT = { kind: "release" } as const;

/** The group's heading: *Out now*, the month as *December 2026*, or *No date yet*. */
const headingOf = (grp: string) => (grp === "out" ? "Out now" : grp === "none" ? "No date yet" : releaseMonth(grp));

/** The query's order, cut into its groups: *Out now*, each month, *No date yet*. */
function grouped(rows: WantedRelease[]): { grp: string | null; rows: WantedRelease[] }[] {
  const groups: { grp: string; rows: WantedRelease[] }[] = [];
  for (const r of rows) {
    const last = groups[groups.length - 1];
    if (last?.grp === r.grp) last.rows.push(r);
    else groups.push({ grp: r.grp, rows: [r] });
  }
  return groups;
}

/**
 * Coming out (task 5.7, D-35; mockup `releases`): the books you want when they come out, *Out now* first
 * (a date on or before today, Eastern), then a group per month, then *No date yet*. A book is wanted when it
 * has a release and no status of any kind; *Got it* moves it to Someday (`GotIt`). No month grid is drawn.
 * *Add a book* (task 5.28) opens Add books over the page on *Coming out*: beside the heading, secondary, since each
 * row's *Got it* is the primary verb; with nothing listed it is the empty slate's one action instead.
 *
 * The books take the Library's *Sort* (task 5.48, D-227 (2); `?sort=`, `?dir=`, nothing stored), *Release date* first,
 * its own order with its groups; any other sort is one list with no headings, each row keeping its date.
 */
export default async function ComingOutPage({ searchParams }: {
  searchParams: Promise<{ sort?: string | string[]; dir?: string | string[] }>;
}) {
  const [asked, userId] = await Promise.all([searchParams, requireUserId()]);
  const day = today();
  const sort = parseBookListSort("releases", asked.sort, asked.dir);
  const rows = await wantedReleases(userId, day, sort?.sort, sort?.dir);
  // The Eastern day as a moment, so "this year" in a row's date is the Eastern one (task 1.16).
  const now = new Date(`${day}T12:00:00Z`);

  if (rows.length === 0) {
    return (
      <main>
        <h1>Coming out</h1>
        <EmptySlate title="Nothing coming out"
          action={<AddBooksButton target={COMING_OUT} label="Add a book" className="btn sm rel-add" />}>
          Books that aren&apos;t out yet appear here. Tap Got it when you have one to move it to your list.
        </EmptySlate>
      </main>
    );
  }

  return (
    <main>
      <div className="rel-head">
        <h1>Coming out</h1>
        <AddBooksButton target={COMING_OUT} label="Add a book" className="btn sec sm rel-add" />
      </div>
      <div className="filters list-sort" role="group" aria-label="Order">
        <BookListSort base="/books/releases" list="releases" order={sort} />
      </div>
      {(sort ? [{ grp: null, rows }] : grouped(rows)).map(({ grp, rows: books }) => (
        <section key={grp ?? "sorted"} aria-labelledby={grp ? `rel-${grp}` : undefined} aria-label={grp ? undefined : "Coming out"}>
          {grp && (
            <h2 id={`rel-${grp}`} className="group-head">
              {headingOf(grp)} <span className="n mono">{books.length}</span>
            </h2>
          )}
          <div className="rows">
            {books.map((b) => (
              <GotIt key={b.id} bookId={b.id} title={b.title}>
                {/* The same box with or without a cover, so a cover arriving moves no row (task 4.3). */}
                <RowCover url={b.cover_url} text={bookInitials(b.title)} />
                <span className="rb">
                  <span className="row-head">
                    <span className="row-title">
                      <Link href={bookHref(b.id)} scroll={false} prefetch={false}>{b.title}</Link>
                    </span>
                    {b.release_date && <span className="row-meta mono">{releaseDay(b.release_date, now)}</span>}
                  </span>
                  {bookSub(b) && <span className="row-sub"><BookPlace parts={subParts(b)} /></span>}
                </span>
              </GotIt>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
