import SeasonBack from "@/components/SeasonBack";
import { SheetHeading } from "@/components/RouteSheet";
import SeasonStatus from "@/components/SeasonStatus";
import { watchWords } from "@/components/TitleDetail";
import type { SeasonSheet } from "@/db/watch-queries";
import { dayWhen } from "@/lib/format";
import { titleHref } from "@/lib/watch-filters";

/** A watch day as a row says it (`2 Nov`, `3 Mar 2025` outside this year; an Eastern day, D-67). */
const day = (on: string | null) => dayWhen(on, on ? "exact" : "none");

/** The season's facts line, *12 episodes · 2025*: what TMDB gave, a missing part left out. */
export function seasonFacts(s: { episodes: number | null; air_year: number | null }): string | null {
  const parts = [
    s.episodes !== null ? `${s.episodes} ${s.episodes === 1 ? "episode" : "episodes"}` : null,
    s.air_year?.toString() ?? null,
  ].filter((p): p is string => Boolean(p));
  return parts.length > 0 ? parts.join(" · ") : null;
}

/**
 * One season of a show (task 8.4, TASK-192; F-29; docs/04-design.md § 13, frames B23–B24 in
 * design/MR-B2-Watch-screens-1.dc.html): drawn in the route sheet the show's opened (`as="sheet"`, under its `h2`,
 * *‹ show* in the sheetbar) or as the full page on a direct load (`as="page"`, under an `h1`). Everything is read
 * from what is stored (`watchSeason`): rendering asks TMDB nothing (ui.md).
 *
 * - **Hero**: *Season N*, its episodes and air year; **About** is TMDB's overview of the season, or a one-line
 *   placeholder at the same place.
 * - **Your record** and the footer's *Mark season N watched* are `SeasonStatus`'s, the season's own write.
 * - **Watch history**: each watch, oldest first, the first a *First watch* and the rest *Rewatch*es, and a season
 *   under way closes it, *Watching since*. Re-dating a watch is 8.4b's.
 */
export default function SeasonDetail({ sheet, as }: { sheet: SeasonSheet; as: "sheet" | "page" }) {
  const { title, season: s, history } = sheet;
  const H = as === "sheet" ? "h3" : "h2";
  const facts = seasonFacts(s);

  return (
    <div className="detail season-detail" data-detail={as} data-season={s.number}>
      <SeasonBack href={titleHref(title.id)} name={title.name} />
      <div className="detail-meta">
        <SheetHeading className="detail-title">Season {s.number}</SheetHeading>
        {facts && <p className="detail-place">{facts}</p>}
      </div>

      <H className="s">About</H>
      <div className="group detail-about">
        {s.overview
          ? <div className="detail-summary"><p>{s.overview}</p><p className="lede">From TMDB</p></div>
          : <p className="detail-summary lede detail-none">No overview yet.</p>}
      </div>

      <SeasonStatus seasonId={s.id} number={s.number} showName={title.name} status={s.status} startedOn={s.started_on}
        watchedOn={s.watched_on} rating={s.rating} notes={s.notes} as={as}>
        <H className="s">Watch history</H>
        <div className="group">
          {history.length === 0 && s.status !== "watching"
            ? <div className="empty"><b>Not watched yet</b>Each watch is listed here, rewatches too.</div>
            : (
              <ol className="detail-history title-history" aria-label={`Watches of ${title.name} season ${s.number}`}>
                {history.map((h, i) => {
                  const { what, when } = watchWords(h);
                  return (
                    <li key={h.id ?? `stored-${i}`} className="frow" data-rewatch={h.rewatch || undefined}>
                      <span className="v plain"><span className="title-what">{what}</span> · {when}</span>
                    </li>
                  );
                })}
                {s.status === "watching" && (
                  <li className="frow">
                    <span className="v plain">
                      <span className="title-what">Watching</span>{s.started_on ? ` · since ${day(s.started_on)}` : ""}
                    </span>
                  </li>
                )}
              </ol>
            )}
        </div>
      </SeasonStatus>
    </div>
  );
}
