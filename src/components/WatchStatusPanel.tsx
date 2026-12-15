import Link from "next/link";
import { bookInitials, RowCover } from "@/components/Cover";
import CheckNewSeasons from "@/components/CheckNewSeasons";
import EmptySlate from "@/components/EmptySlate";
import WatchMarkButton from "@/components/WatchMarkButton";
import type { DoneRow, InFlight, SeasonsCheck, StatusNext, StatusNextRow, StoppedRow, UpNextFilter, WatchDone } from "@/db/watch-queries";
import { dayWhen, monthWhen, runtimeWords, seasonProgress } from "@/lib/format";
import type { StatusTab } from "@/lib/status-tabs";
import { statusNextHref, startHref, startVerb, titleHref, WATCH_STATUS_PATH } from "@/lib/watch-filters";
import { nowMark } from "@/lib/watch-mark";

/** w185, as the list's rows (TitleRow): sharp at 2× in the 28×42 box. The base is TMDB's documented one, passed in
 * by the page (src/lib/tmdb.ts is server-only), so no page render asks TMDB anything (ui.md). */
const poster = (base: string, path: string | null) => (path ? `${base}w185${path}` : null);

const KINDS = [{ label: "All", kind: undefined }, { label: "Film", kind: "movie" }, { label: "TV", kind: "tv" }] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const parts = (...xs: (string | number | null | undefined)[]) => xs.filter((x) => x !== null && x !== undefined && x !== "").join(" · ");

/** The panel's rows, all read in the page's one wave. */
export type WatchStatusData = {
  inFlight: InFlight; next: StatusNext; done: WatchDone; filter: UpNextFilter;
  /** *Waiting for a new season*'s foot: when the running shows were last read (task 8.9, TASK-203). */
  seasons?: SeasonsCheck;
};

/** Each tab's count on the strip: the rows that tab draws (task 1.9). */
export function watchCounts({ inFlight, next, done }: WatchStatusData): Record<StatusTab, number> {
  return {
    inflight: inFlight.watching.length + inFlight.films.length + inFlight.waiting.length,
    next: next.rows.length,
    done: done.done.length + done.stopped.length,
  };
}

/** One film or show on a status tab: its poster box, the title (its sheet, D-223), a badge, the grey line, a
 * mono note at the right and a verb at the row's end. */
function Row({ id, name, cover, badge, sub, meta, action }: {
  id: string; name: string; cover: string | null; badge?: string; sub: string; meta?: string | null; action?: React.ReactNode;
}) {
  return (
    <article className="row cover-row watch-status-row" data-title-id={id}>
      <RowCover url={cover} text={bookInitials(name)} />
      <div className="rb row-text">
        <span className="row-head">
          <span className="row-title">
            {/* No scroll: the tab stays where it was under the sheet, and Back finds it there. */}
            <Link href={titleHref(id)} scroll={false} prefetch={false} className="book-link">{name}</Link>
            {/* Grey: a fact about the row, never a state colour (ui.md: DNF and Skip are grey; so is dropped). */}
            {badge && <> <span className="bdg dn">{badge}</span></>}
          </span>
          {meta && <span className="row-meta mono">{meta}</span>}
        </span>
        {sub && <span className="row-sub">{sub}</span>}
      </div>
      {action && <span className="row-verbs">{action}</span>}
    </article>
  );
}

/** A group on a tab: its heading with its count in mono, then its rows. */
function Group({ id, name, count, className, children, data, foot }: {
  id: string; name: string; count: string; className?: string; children: React.ReactNode; data: Record<string, string>;
  foot?: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={className} {...data}>
      <h2 id={id} className="group-head">{name} <span className="mono n">{count}</span></h2>
      <div className="rows">{children}</div>
      {foot}
    </section>
  );
}

function InFlightTab({ inFlight: { watching, films, waiting }, base, seasons }: {
  inFlight: InFlight; base: string; seasons?: SeasonsCheck;
}) {
  if (watching.length + films.length + waiting.length === 0) {
    return (
      <EmptySlate title="Nothing on." href={`${WATCH_STATUS_PATH}?tab=next`} label="Open Up next">
        Shows and films you start land here.
      </EmptySlate>
    );
  }
  return (
    <>
      {watching.length > 0 && (
        <Group id="flight-watching" name="Watching" count={watching.length.toLocaleString()} data={{ "data-flight": "watching" }}>
          {watching.map((s) => (
            <Row key={s.id} id={s.id} name={s.name} cover={poster(base, s.poster_path)}
              sub={parts(`S${s.next_season} next`, seasonProgress(s.watched_seasons, s.total_seasons), s.network)}
              action={<WatchMarkButton mark={nowMark({ kind: "tv", id: s.id, name: s.name, season_id: s.season_id, season_number: s.next_season })} />} />
          ))}
        </Group>
      )}
      {films.length > 0 && (
        <Group id="flight-films" name="Films" count={films.length.toLocaleString()} data={{ "data-flight": "films" }}>
          {films.map((f) => (
            <Row key={f.id} id={f.id} name={f.name} cover={poster(base, f.poster_path)}
              sub={parts("Film", f.release_year, runtimeWords(f.runtime))}
              action={<WatchMarkButton mark={nowMark({ kind: "movie", id: f.id, name: f.name, season_id: null, season_number: null })} />} />
          ))}
        </Group>
      )}
      {waiting.length > 0 && (
        // In flight with nothing to start (MR-D15): grey, a grey *returning* badge, and no verb.
        <Group id="flight-waiting" name="Waiting for a new season" count={waiting.length.toLocaleString()}
          className="flight-waiting" data={{ "data-flight": "waiting" }}
          foot={seasons && (
            // The foot of B7, B8 and B15: *Checked 3 days ago · Check now*. The check runs only when asked (task 8.9, TASK-203).
            <CheckNewSeasons shows={seasons.shows} checkedAt={seasons.checked_at} now={new Date().toISOString()} />
          )}>
          {waiting.map((s) => (
            <Row key={s.id} id={s.id} name={s.name} cover={poster(base, s.poster_path)} badge="returning"
              sub={`S${s.last_season} watched · returning`} />
          ))}
        </Group>
      )}
    </>
  );
}

/** An Up next row's grey line: *Show · ABC · 2004 · 6 seasons*, *Film · Legendary · 2024 · 2h 46m*. */
const nextSub = (r: StatusNextRow) => r.kind === "tv"
  ? parts("Show", r.place, r.release_year, r.total_seasons !== null ? plural(r.total_seasons, "season") : null)
  : parts("Film", r.place, r.release_year, runtimeWords(r.runtime));

function UpNextTab({ next: { rows, genres }, filter, base }: { next: StatusNext; filter: UpNextFilter; base: string }) {
  const narrowed = filter.kind !== undefined || filter.genre !== undefined;
  if (rows.length === 0 && !narrowed) {
    return (
      <EmptySlate title="Nothing to watch next." href="/watch/add" label="Add a title">
        Add a film or a show you mean to watch.
      </EmptySlate>
    );
  }
  return (
    <>
      {/* Links, so the filter is in the URL and a reload keeps it; the chosen one carries aria-current. Choosing a
          kind starts its genres afresh: the chips are counted for the kind (as the dashboard's, D-179). */}
      <div className="watch-status-filters">
        <div className="seg" role="group" aria-label="Film or TV">
          {KINDS.map((k) => (
            <Link key={k.label} href={statusNextHref({ kind: k.kind })} prefetch={false} scroll={false}
                  aria-current={filter.kind === k.kind || undefined}>{k.label}</Link>
          ))}
        </div>
        {genres.length > 0 && (
          // Grey with text: hue never names a genre on a chip (ui.md).
          <div className="chips watch-genres" role="group" aria-label="Genre">
            {genres.map((g) => {
              const on = filter.genre === g.genre;
              return (
                <Link key={g.genre} href={statusNextHref({ kind: filter.kind, genre: on ? undefined : g.genre })} prefetch={false}
                      scroll={false} className="chip" aria-current={on || undefined}>{g.genre}</Link>
              );
            })}
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <EmptySlate title="Nothing up next here." href={statusNextHref({})} label="Show all">
          Nothing in Up next matches this filter.
        </EmptySlate>
      ) : (
        <Group id="next-queue" name="To watch · oldest added first" count={rows.length.toLocaleString()} data={{ "data-next": "" }}>
          {rows.map((r) => {
            const verb = startVerb(r);
            return (
              <Row key={r.id} id={r.id} name={r.name} cover={poster(base, r.poster_path)} sub={nextSub(r)}
                meta={`added ${monthWhen(r.added_on)}`}
                // Navigates to the season or the film's sheet and writes nothing, as the dashboard's (TASK-196).
                action={<Link href={startHref(r)} prefetch={false} className="btn sec sm" aria-label={verb.name}>{verb.label}</Link>} />
            );
          })}
        </Group>
      )}
    </>
  );
}

/** A Done row's grey line: *S2 · watched 12 Oct*, *Film · watched 26 Oct*; the day left off when unknown. */
function doneSub(r: DoneRow): string {
  const day = dayWhen(r.watched_on, "exact");
  return parts(r.kind === "tv" ? `S${r.last_season}` : "Film", day ? `watched ${day}` : null);
}

/** A Stopped row's grey line: *Dropped after S6* once a season was watched; else what it is. */
const stoppedSub = (r: StoppedRow) => r.kind === "tv"
  ? (r.watched_seasons ? `Dropped after S${r.watched_seasons}` : "Show")
  : parts("Film", r.release_year);

/** *2 films · 1 show*: what a year's heading counts, the rows under it. */
function yearCount(rows: DoneRow[]): string {
  const films = rows.filter((r) => r.kind === "movie").length;
  const shows = rows.length - films;
  return parts(films ? plural(films, "film") : null, shows ? plural(shows, "show") : null);
}

function DoneTab({ done: { done, stopped }, base }: { done: WatchDone; base: string }) {
  if (done.length + stopped.length === 0) {
    return (
      <EmptySlate title="Nothing watched yet." href={`${WATCH_STATUS_PATH}?tab=inflight`} label="Go to In flight">
        Finished seasons and films land here, by year.
      </EmptySlate>
    );
  }
  // By year, most recent first (the read's order), the undated last under *No year*.
  const years = new Map<string, DoneRow[]>();
  for (const r of done) {
    const key = r.year === null ? "No year" : String(r.year);
    years.set(key, [...(years.get(key) ?? []), r]);
  }
  return (
    <>
      {[...years.entries()].map(([year, rows]) => (
        <Group key={year} id={`done-${year.replace(/\s/g, "-")}`} name={year} count={yearCount(rows)} data={{ "data-year": year }}>
          {rows.map((r) => (
            <Row key={r.id} id={r.id} name={r.name} cover={poster(base, r.poster_path)} sub={doneSub(r)}
              meta={r.rating === null ? "—" : `${r.rating} / 5`} />
          ))}
        </Group>
      ))}
      {stopped.length > 0 && (
        // Finished is finished, even when it wasn't the ending you planned: collapsed at the foot, grey.
        <details className="stopped">
          <summary>Stopped <span className="mono n">{stopped.length}</span></summary>
          <div className="rows">
            {stopped.map((r) => (
              <Row key={r.id} id={r.id} name={r.name} cover={poster(base, r.poster_path)} badge="dropped" sub={stoppedSub(r)} />
            ))}
          </div>
        </details>
      )}
    </>
  );
}

/**
 * The watch status screen's panel (task 8.8, TASK-198; F-12; D-177, D-179, MR-D15; frames B7–B15 in
 * design/MR-B1-Watch-dashboard-2.dc.html): the selected tab's rows, under the 1.9 strip the page draws.
 * **In flight** is *Watching* (each show with its next season and its *Mark S4 watched*), *Films* (*Mark
 * watched*), then *Waiting for a new season*, grey, with no verb. **Up next** is *All · Film · TV* and the grey
 * genre chips over the tab, oldest added first, each with *added Mar 2024* and *Start S1* or *Start*. **Done** is by
 * year, each row its day and rating, with the dropped titles collapsed under *Stopped*. Each tab with nothing in
 * it is one slate with one primary action (B11–B13). Nothing here reads or stores anything; a film's start day and
 * a drop's day and reason aren't stored, so no row draws them.
 */
export default function WatchStatusPanel({ tab, imageBase, ...data }: WatchStatusData & { tab: StatusTab; imageBase: string }) {
  if (tab === "next") return <UpNextTab next={data.next} filter={data.filter} base={imageBase} />;
  if (tab === "done") return <DoneTab done={data.done} base={imageBase} />;
  return <InFlightTab inFlight={data.inFlight} base={imageBase} seasons={data.seasons} />;
}
