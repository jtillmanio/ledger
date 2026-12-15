import Link from "next/link";
import { bookInitials, RowCover } from "@/components/Cover";
import TitleStatus from "@/components/TitleStatus";
import { TitleViewMenu } from "@/components/WatchViews";
import type { ListRow } from "@/db/watch-queries";
import { runtimeWords, seasonProgress, seasonsWords } from "@/lib/format";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { personHref } from "@/lib/watch-person";

/** A film's or show's sheet (task 8.4, TASK-191): `/watch/title/{id}` (D-157: never beside `/watch/add`). */
export const titleHref = (id: string) => `/watch/title/${id}`;

/** A poster is `${imageBase}${size}${posterPath}`: w185, as the add screen's, sharp at 2× in the row's box. */
const POSTER_SIZE = "w185";

/** The grey facts line (task 8.3, roadmap *Browsing shows the facts*): year, network or studio, and length: a
 * film's runtime (*2h 49m*) or a show's *3 seasons · 28 episodes* from show_progress. */
export function titleFacts(row: ListRow): string | null {
  const length = row.kind === "tv"
    ? seasonsWords(row.total_seasons ?? 0, row.total_episodes ?? 0)
    : runtimeWords(row.runtime);
  const parts = [row.release_year?.toString() ?? null, row.place, length].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** A show's derived progress (2.20): *1 of 3 seasons · next S2*, the next season left off once every one is
 * watched; null on a film or a show with no season known. Never a stored status. */
export function titleProgress(row: ListRow): string | null {
  if (row.kind !== "tv") return null;
  const progress = seasonProgress(row.watched_seasons ?? 0, row.total_seasons ?? 0);
  if (!progress) return null;
  return row.next_season !== null ? `${progress} · next S${row.next_season}` : progress;
}

/**
 * One title on the watch list (task 8.3, TASK-187; frame B16, design/MR-B2-Watch-screens-1.dc.html): its
 * poster (the documented TMDB image base, so the page calls no API, ui.md), the title, the director (a film)
 * or creator (a show) on the second line, the facts in grey, a show's derived progress, and the status control
 * (`TitleStatus`), which writes the status, day and rating in place. The title opens its sheet over the list, a
 * full page on a direct load (task 8.4, `/watch/title/[id]`); the director's or creator's name opens their page
 * (task 8.10, TASK-206; `/watch/person/[id]`).
 *
 * In a saved view (task 8.3, TASK-190; frame B16) a row there by hand carries a grey *added* tag (`added`: the
 * badge vocabulary for a level, never a state colour), and `menu` puts the row's ⋯ (`TitleViewMenu`: *Add to
 * view…*, *Remove from this view*) top right, as the Library's rows keep theirs.
 */
export default function TitleRow({ row, added = false, menu = false }: { row: ListRow; added?: boolean; menu?: boolean }) {
  const facts = titleFacts(row);
  const progress = titleProgress(row);
  const poster = row.poster_path ? `${DEFAULT_IMAGE_BASE}${POSTER_SIZE}${row.poster_path}` : null;
  return (
    <article className={menu ? "row cover-row title-row has-more" : "row cover-row title-row"} data-title-id={row.id}>
      <RowCover url={poster} text={bookInitials(row.name)} />
      <div className="rb row-text">
        <span className="row-head">
          <span className="row-title">
            {/* No scroll: the list stays where it was under the sheet, and Back finds it there (task 8.4, AC-1). */}
            <Link href={titleHref(row.id)} scroll={false} prefetch={false} className="book-link">{row.name}</Link>
          </span>
          {added && <span className="bdg dn added-tag">added</span>}
        </span>
        {row.person && (
          <span className="row-sub title-person">
            {row.kind === "tv" ? "Created by" : "Directed by"}{" "}
            {row.person_id
              ? <Link href={personHref(row.person_id)} prefetch={false} className="person-link">{row.person}</Link>
              : row.person}
          </span>
        )}
        {facts && <span className="row-sub title-facts">{facts}</span>}
        {progress && <span className="row-sub title-progress">{progress}</span>}
        <div className="row-control">
          <TitleStatus titleId={row.id} kind={row.kind} name={row.name} status={row.status} rating={row.rating}
            watchedOn={row.watched_on} seasons={row.seasons} />
        </div>
      </div>
      {menu && <TitleViewMenu titleId={row.id} name={row.name} />}
    </article>
  );
}
