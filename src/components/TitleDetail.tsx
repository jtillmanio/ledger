import Link from "next/link";
import { Fragment } from "react";
import AddToFranchise from "@/components/AddToFranchise";
import AddToTitleShelf from "@/components/AddToTitleShelf";
import { bookInitials } from "@/components/Cover";
import { SheetHeading } from "@/components/RouteSheet";
import SeasonLink from "@/components/SeasonLink";
import TitleStatus from "@/components/TitleStatus";
import CheckNewSeasons from "@/components/CheckNewSeasons";
import WhereToWatch from "@/components/WhereToWatch";
import type { Credited, DetailSeason, HistoryWatch, TitleDetail as Title } from "@/db/watch-queries";
import { stillRunning } from "@/lib/watch-seasons";
import { franchiseHref } from "@/lib/franchises";
import { dayWhen, runtimeWords, seasonProgress, seasonsWords } from "@/lib/format";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { seasonHref } from "@/lib/watch-filters";
import { personHref } from "@/lib/watch-person";

/** The hero's poster: w342, sharp at 2× in its 112px box; the documented base, so rendering asks TMDB nothing. */
const POSTER_SIZE = "w342";

/** A watch day as a row says it: `2 Nov`, `3 Mar 2025` outside this year (an Eastern day, D-67). */
const day = (on: string | null) => dayWhen(on, on ? "exact" : "none");

/** A season's status, a glyph beside its word, never the glyph alone. */
const SEASON_WORDS: Record<string, { glyph: string; word: string }> = {
  watched: { glyph: "✓", word: "watched" },
  watching: { glyph: "◐", word: "watching" },
  to_watch: { glyph: "○", word: "to watch" },
};

/** A rating as the sheet prints it: *4.5 / 5*. */
const ratingWords = (r: number) => `${r} / 5`;

/** The hero's facts line: year, the first network or studio, and the length (a film's runtime; a show's seasons
 * and episodes from show_progress), as the list row's (`titleFacts`). */
export function heroFacts(t: Title): string | null {
  const length = t.kind === "tv" ? seasonsWords(t.total_seasons ?? 0, t.total_episodes ?? 0) : runtimeWords(t.runtime);
  const parts = [t.release_year?.toString() ?? null, t.places[0] ?? null, length].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** A show's derived progress (2.20): *1 of 3 seasons · next S2*; null on a film or a show with no season. */
export function showProgress(t: Title): string | null {
  if (t.kind !== "tv") return null;
  const progress = seasonProgress(t.watched_seasons ?? 0, t.total_seasons ?? 0);
  if (!progress) return null;
  return t.next_season !== null ? `${progress} · next S${t.next_season}` : progress;
}

/** A season's line: *8 episodes · 2018 · ✓ watched 10 Jan 2025*, its start while it is under way. */
export function seasonLine(s: DetailSeason): string {
  const words = SEASON_WORDS[s.status] ?? { glyph: "", word: s.status.replace(/_/g, " ") };
  const when = s.status === "watched" ? day(s.watched_on) : s.status === "watching" ? day(s.started_on) : null;
  const state = `${words.glyph} ${words.word}${when ? `${s.status === "watching" ? " since" : ""} ${when}` : ""}`.trim();
  const episodes = s.episodes !== null ? `${s.episodes} ${s.episodes === 1 ? "episode" : "episodes"}` : null;
  return [episodes, s.air_year?.toString() ?? null, state].filter(Boolean).join(" · ");
}

/** One history row: what it was (*First watch*, *Rewatch*) and when. */
export function watchWords(h: Pick<HistoryWatch, "watched_on" | "rewatch">): { what: string; when: string } {
  return { what: h.rewatch ? "Rewatch" : "First watch", when: day(h.watched_on) ?? "day unknown" };
}

function Fact({ k, children }: { k: string; children: React.ReactNode }) {
  return <div className="frow"><span className="k">{k}</span>{children}</div>;
}

/** People as the sheet names them, each a link to their page (task 8.10, TASK-206), comma-separated. A link leaves
 * the sheet (its scope is the title), so the person page opens in full. */
function People({ people }: { people: Credited[] }) {
  return people.map((p, i) => (
    <Fragment key={p.id}>
      {i > 0 && ", "}
      <Link href={personHref(p.id)} prefetch={false} className="person-link">{p.name}</Link>
    </Fragment>
  ));
}

/**
 * A film's or a show's detail (task 8.4, TASK-191; F-29; docs/04-design.md § 13, frames B20–B21 in
 * design/MR-B2-Watch-screens-1.dc.html): the book sheet's one layout, the hero, About, Details, a show's Seasons,
 * *Your record* and *Watch history*, in the route sheet over the list (`as="sheet"`, under its `h2`) and as the
 * full page on a direct load (`as="page"`, under an `h1`). Everything is read from what is stored (`watchTitle`),
 * and the poster from TMDB's documented image base: rendering asks TMDB nothing (ui.md).
 *
 * - **Hero**: the poster, the title, *Directed by* or *Created by*, the facts line, the genres as grey tags, and a
 *   show's derived progress.
 * - **About** is the overview, or a one-line placeholder at the same place.
 * - **Details**: released, runtime or seasons and episodes, studio or network, director or creator, the top five
 *   cast and TMDB's status. A fact the title doesn't have is left out, never a `—`. Every name, here and in the
 *   hero, links to the person's page (task 8.10, TASK-206).
 * - **Seasons** (a show): each season's episodes, year, status (glyph and word), its day and your rating; its name
 *   is a link that opens the season in this sheet (task 8.4, TASK-192).
 * - **Your record**: the list's own status control, open (`TitleStatus`, one write path; design § 13 *What this
 *   changes* 2), so a season changed here shows on the list row behind it; your note, as text; and *Add to
 *   shelf…* (task 8.6, TASK-202), the title shelves' picker for this one title (`AddToTitleShelf`): title
 *   shelves only, never a book shelf (D-229); *Franchises* (task 8.5, TASK-194), each franchise it is in as a link
 *   to its page, and *Add to franchise…* (`AddToFranchise`), for a film and a show alike; and *Where to watch* (task 8.9, TASK-205; frame B22), the stored US
 *   snapshot with its date, greyed and struck through after 30 days, and *Check now* (`WhereToWatch`).
 * - **Watch history**: every watch, oldest first, each the item's *First watch* or a *Rewatch*, with its day; a
 *   season under way closes it, *Watching since*. Re-dating a watch is 8.4b's.
 */
export default function TitleDetail({ title: t, as }: { title: Title; as: "sheet" | "page" }) {
  const H = as === "sheet" ? "h3" : "h2";
  const facts = heroFacts(t);
  const progress = showProgress(t);
  const poster = t.poster_path ? `${DEFAULT_IMAGE_BASE}${POSTER_SIZE}${t.poster_path}` : null;
  const tv = t.kind === "tv";
  const watching = t.seasons.filter((s) => s.status === "watching");
  const length = tv ? seasonsWords(t.total_seasons ?? 0, t.total_episodes ?? 0) : runtimeWords(t.runtime);
  const known = Boolean(t.release_year || length || t.places.length || t.people.length || t.cast.length || t.tmdb_status);
  const empty = t.history.length === 0 && watching.length === 0;
  // Where to watch is dated against this render's moment, which the row is handed so its first client render agrees.
  const rendered = new Date();

  return (
    <div className="detail title-detail" data-detail={as} data-kind={t.kind}>
      <div className="detail-hero">
        <span className="detail-cover cv" aria-hidden="true">
          {poster
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={poster} alt="" width={112} height={168} decoding="async" />
            : <span className="detail-initials">{bookInitials(t.name)}</span>}
        </span>
        <div className="detail-meta">
          <SheetHeading className="detail-title">{t.name}</SheetHeading>
          {t.people.length > 0 && <p className="detail-by">{tv ? "Created by" : "Directed by"} <People people={t.people} /></p>}
          {facts && <p className="detail-place">{facts}</p>}
          {t.genres.length > 0 && (
            <p className="detail-tags">{t.genres.map((g) => <span key={g} className="tag">{g}</span>)}</p>
          )}
          {progress && <p className="detail-place title-progress">{progress}</p>}
        </div>
      </div>

      <H className="s">About</H>
      <div className="group detail-about">
        {t.overview
          ? <div className="detail-summary"><p>{t.overview}</p><p className="lede">From TMDB</p></div>
          : <p className="detail-summary lede detail-none">No overview yet.</p>}
      </div>

      <H className="s">Details</H>
      <div className="group">
        {!known && <div className="empty">Nothing known about this {tv ? "show" : "film"} yet.</div>}
        {t.release_year ? <Fact k={tv ? "First aired" : "Released"}><span className="v mono">{t.release_year}</span></Fact> : null}
        {length && <Fact k={tv ? "Length" : "Runtime"}><span className="v mono">{length}</span></Fact>}
        {t.places.length > 0 && <Fact k={tv ? "Network" : "Studio"}><span className="v plain">{t.places.join(", ")}</span></Fact>}
        {t.people.length > 0 && <Fact k={tv ? "Created by" : "Director"}><span className="v plain"><People people={t.people} /></span></Fact>}
        {t.cast.length > 0 && <Fact k="Cast"><span className="v plain"><People people={t.cast} /></span></Fact>}
        {t.tmdb_status && <Fact k="Status on TMDB"><span className="v plain">{t.tmdb_status}</span></Fact>}
      </div>

      {tv && (
        <>
          <div className="detail-history-head">
            <H className="s">Seasons</H>
            {t.total_seasons !== null && t.total_seasons > 0 && (
              <span className="mono small muted">{t.watched_seasons ?? 0} / {t.total_seasons}</span>
            )}
          </div>
          <div className="group">
            {t.seasons.length === 0
              ? <div className="empty"><b>No seasons yet</b>TMDB lists none for this show.</div>
              : (
                <ol className="title-seasons" aria-label={`Seasons of ${t.name}`}>
                  {t.seasons.map((s) => (
                    <li key={s.id} className="frow title-season" data-status={s.status}>
                      <span className="k"><SeasonLink href={seasonHref(t.id, s.number)}>Season {s.number}</SeasonLink></span>
                      <span className="v plain">{seasonLine(s)}</span>
                      {s.rating !== null && <span className="bdg dn mono">{ratingWords(s.rating)}</span>}
                    </li>
                  ))}
                </ol>
              )}
          </div>
        </>
      )}

      <H className="s">Your record</H>
      <div className="group detail-record">
        <div className="frow detail-status">
          <span className="k">Status</span>
          <div className="detail-control">
            <TitleStatus titleId={t.id} kind={t.kind} name={t.name} status={t.status} rating={t.rating}
              watchedOn={t.watched_on} seasons={t.seasons} expanded />
          </div>
        </div>
        {t.notes && (
          <div className="frow detail-notes"><span className="k">Notes</span><p className="lede">{t.notes}</p></div>
        )}
        <div className="frow detail-shelves">
          <span className="k">Shelves</span>
          <AddToTitleShelf titleIds={[t.id]} one={t.name} className="btn sec sm" />
        </div>
        <div className="frow detail-franchises">
          <span className="k">Franchises</span>
          <span className="v plain detail-franchise-links">
            {t.franchises.length > 0
              ? t.franchises.map((f, i) => (
                // A link leaves the sheet (its scope is the title), so the franchise page opens in full.
                <Fragment key={f.id}>{i > 0 && ", "}<Link href={franchiseHref(f.id)} prefetch={false}>{f.name}</Link></Fragment>
              ))
              : "None"}
          </span>
          <AddToFranchise titleId={t.id} name={t.name} className="btn sec sm detail-act" />
        </div>
        <WhereToWatch titleId={t.id} name={t.name} snapshot={t.where} now={rendered.toISOString()} />
        {/* A show still running: when TMDB last answered for it, and *Check now* for a new season (task 8.9, TASK-203). */}
        {tv && stillRunning(t.tmdb_status) && (
          <CheckNewSeasons variant="row" shows={1} checkedAt={t.fetched_at ?? null} now={rendered.toISOString()}
            titleIds={[t.id]} name={t.name} />
        )}
      </div>

      <H className="s">Watch history</H>
      <div className="group">
        {empty
          ? <div className="empty"><b>Not watched yet</b>Each watch is listed here, rewatches too.</div>
          : (
            <ol className="detail-history title-history" aria-label={`Watches of ${t.name}`}>
              {t.history.map((h, i) => {
                const { what, when } = watchWords(h);
                return (
                  <li key={h.id ?? `stored-${i}`} className="frow" data-rewatch={h.rewatch || undefined}>
                    {h.season_number !== null && <span className="k">S{h.season_number}</span>}
                    <span className="v plain"><span className="title-what">{what}</span> · {when}</span>
                  </li>
                );
              })}
              {watching.map((s) => (
                <li key={`watching-${s.id}`} className="frow">
                  <span className="k">S{s.number}</span>
                  <span className="v plain">
                    <span className="title-what">Watching</span>{s.started_on ? ` · since ${day(s.started_on)}` : ""}
                  </span>
                </li>
              ))}
            </ol>
          )}
      </div>
    </div>
  );
}
