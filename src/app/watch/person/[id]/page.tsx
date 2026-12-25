import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import AddToTitleShelf from "@/components/AddToTitleShelf";
import Cover from "@/components/Cover";
import PersonOtherWork from "@/components/PersonOtherWork";
import { titleHref } from "@/components/TitleRow";
import { TmdbCredit } from "@/components/TmdbCredit";
import { watchPerson } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { statusBadge } from "@/lib/watch-badge";
import { pageOrder, personGroups, personLede, personRowLine, personTotals } from "@/lib/watch-person";

export const dynamic = "force-dynamic";

/** w185, sharp at 2× in the row's 36px cover; the documented base, so rendering asks TMDB nothing. */
const POSTER_SIZE = "w185";

type Params = { params: Promise<{ id: string }> };

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(watchPerson);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireUserId();
  const { id } = await params;
  const person = await read(id);
  return { title: person ? `${person.name} · Ledger` : "Ledger" };
}

/**
 * A director's, creator's or cast member's page (task 8.10, TASK-206; F-54, frame B31 in
 * design/MR-B2-Watch-screens-2.dc.html): `/watch/person/{id}`, which every credited person has (nothing creates
 * one). The titles in your watchlist crediting them, a group per role (Director, Creator, Cast), each newest first
 * with its status, and `watched / listed` in mono for the page and for each role. Read from what is stored alone
 * (`watchPerson`, one statement): opening it asks TMDB nothing (ui.md); *Their other work* is the search you start
 * (`PersonOtherWork`). *Add these to a shelf…* copies the page onto a title shelf in page order (task 8.6's
 * `AddToTitleShelf`, one write and one Undo): a shelf keeps them, the page keeps itself current. An unknown person
 * is not found.
 *
 * Not B31's back link to the title you came from, which the page can't know: *‹ Watch list*.
 */
export default async function PersonPage({ params }: Params) {
  const { id } = await params;
  await requireUserId();
  const person = await read(id);
  if (!person) notFound();
  const groups = personGroups(person.titles);
  const total = personTotals(person.titles);
  const ids = pageOrder(person.titles);

  return (
    <main className="book-page person-page">
      <p className="shelf-back"><Link href="/watch/list">‹ Watch list</Link></p>
      <h1 className="person-name">{person.name}</h1>
      <p className="lede person-lede">{personLede(groups)}</p>
      {total.listed > 0 && (
        <p className="person-total">
          <span className="mono person-figure">{total.watched} / {total.listed}</span>
          <span className="small muted">watched of the titles you listed</span>
        </p>
      )}

      {groups.map((g) => (
        <section key={g.role} className="person-role" aria-labelledby={`role-${g.role}`}>
          <div className="person-role-head">
            <h2 className="s" id={`role-${g.role}`}>{g.heading}</h2>
            <span className="mono small muted person-count">
              {g.watched} / {g.listed}<span className="sr-only"> watched</span>
            </span>
          </div>
          <ul className="group person-titles" aria-label={`${g.heading}: ${person.name}`}>
            {g.rows.map((r) => {
              const badge = statusBadge(r.status);
              const poster = r.poster_path ? `${DEFAULT_IMAGE_BASE}${POSTER_SIZE}${r.poster_path}` : null;
              return (
                <li key={r.id} className="row person-row" data-title-id={r.id} data-status={r.status}>
                  <Cover url={poster} pending={false} w={36} />
                  <div className="rb">
                    <span className="rt"><Link href={titleHref(r.id)} prefetch={false} className="book-link">{r.name}</Link></span>
                    <span className="row-sub">{personRowLine(r)}</span>
                  </div>
                  <span className={`bdg ${badge.tone}`}>
                    {badge.glyph && <span aria-hidden="true">{badge.glyph}</span>}{badge.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {ids.length > 0 && (
        <div className="person-shelf"><AddToTitleShelf titleIds={ids} /></div>
      )}
      <PersonOtherWork personId={person.id} name={person.name} />
      <TmdbCredit />
    </main>
  );
}
