"use client";

import Link from "next/link";
import { ArtCover } from "@/components/Cover";
import { useShelfPager } from "@/components/useShelfPager";
import type { UpNext, UpNextFilter, UpNextRow } from "@/db/watch-queries";
import { runtimeWords } from "@/lib/format";
import { WATCH_LIST_PATH, startHref, startVerb, titleHref, upNextHref } from "@/lib/watch-filters";

const POSTER_SIZE = "w342";

const KINDS = [{ label: "All", kind: undefined }, { label: "Film", kind: "movie" }, { label: "TV", kind: "tv" }] as const;

/** A card's mono line: *S1 · ABC · 2004*, *Film · 2h 46m*. */
function meta(row: UpNextRow): string {
  const parts = row.kind === "tv"
    ? [row.next_season !== null ? `S${row.next_season}` : null, row.network, row.release_year]
    : ["Film", runtimeWords(row.runtime)];
  return parts.filter((p) => p !== null && p !== "").join(" · ");
}

/**
 * Up next on the watch dashboard (task 8.7, TASK-196; D-179, R1-08; STYLE_GUIDE §14.1, frames B1–B6): a shelf
 * of posters, oldest added first, as `watchUpNext` reads them. No stored order and so no *Reorder* (D-179): the
 * slot's control is *All · Film · TV*, and under it grey genre chips with text (hue never names a genre on a
 * chip), counted for the kind chosen. Both are links to `/watch?kind=&genre=`, so the server reads the queue
 * again and nothing here holds state; a genre narrows the queue without reordering it. Each card's **Start S3**
 * (a film's **Start**) navigates to the show's season or the film's sheet and writes nothing: marking is the thumb
 * bar's. The row scrolls and snaps like the comics and books shelves, with ‹ › for a fine pointer.
 */
export default function WatchUpNext({ upNext, filter, imageBase }: {
  upNext: UpNext;
  filter: UpNextFilter;
  /** TMDB's image base, from the page: src/lib/tmdb.ts is server-only. */
  imageBase: string;
}) {
  const { row, pager, edge, page } = useShelfPager<HTMLUListElement>();
  const { rows, total, genres } = upNext;
  const narrowed = filter.kind !== undefined || filter.genre !== undefined;

  return (
    <section className="shelf-slot watch-next" aria-labelledby="up-next" data-slot="next">
      <div className="slot-head">
        <h2 id="up-next">Up next</h2>
        <span className="mono n">{total}</span>
        <span className="grow" />
        {pager && (
          <span className="pager">
            <button type="button" className="btn sec pg" aria-label="Earlier in Up next"
                    aria-disabled={edge.start || undefined} onClick={() => !edge.start && page(-1)}>‹</button>
            <button type="button" className="btn sec pg" aria-label="Later in Up next"
                    aria-disabled={edge.end || undefined} onClick={() => !edge.end && page(1)}>›</button>
          </span>
        )}
        <div className="seg" role="group" aria-label="Film or TV">
          {KINDS.map((k) => (
            // Choosing a kind starts its genres afresh: the chips are counted for the kind.
            <Link key={k.label} href={upNextHref({ kind: k.kind })} prefetch={false} scroll={false}
                  aria-current={filter.kind === k.kind || undefined}>{k.label}</Link>
          ))}
        </div>
      </div>
      {genres.length > 0 && (
        <div className="chips watch-genres" role="group" aria-label="Genre">
          {genres.map((g) => {
            const on = filter.genre === g.genre;
            return (
              <Link key={g.genre} href={upNextHref({ kind: filter.kind, genre: on ? undefined : g.genre })} prefetch={false}
                    scroll={false} className="chip" aria-current={on || undefined}>
                {g.genre}
              </Link>
            );
          })}
        </div>
      )}
      {rows.length === 0 ? (
        <div className="empty">
          {narrowed ? "Nothing up next here." : "Nothing up next. What you add to watch waits here, oldest first."}
          {narrowed && <> <Link href="/watch" prefetch={false} scroll={false}>Show all</Link></>}
        </div>
      ) : (
        <>
          <ul ref={row} className="shelf watch-shelf" aria-label="Up next, oldest added first">
            {rows.map((r) => {
              const poster = r.poster_path ? `${imageBase}${POSTER_SIZE}${r.poster_path}` : null;
              const verb = startVerb(r);
              return (
                <li key={r.id} className="card" data-title-id={r.id}>
                  <span className="cover"><ArtCover url={poster} w={112} /></span>
                  <span className="card-title">
                    <Link href={titleHref(r.id)} scroll={false} prefetch={false} className="card-link">{r.name}</Link>
                  </span>
                  <span className="card-meta mono">{meta(r)}</span>
                  <Link href={startHref(r)} scroll={false} prefetch={false} className="btn sec start" aria-label={verb.name}>
                    {verb.label}
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="shelf-foot">
            <Link href={WATCH_LIST_PATH} prefetch={false}>Oldest added first · All {total}</Link>
          </p>
        </>
      )}
    </section>
  );
}
