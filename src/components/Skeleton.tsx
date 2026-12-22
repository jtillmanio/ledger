/**
 * Loading states for the routes' loading.tsx (task 0.9). A navigation paints
 * one of these at once, from the prefetched shell, instead of holding the old
 * screen until every query has answered; a cold Neon wake shows the skeleton,
 * not a frozen page. Each is the loaded geometry in --sunk (STYLE_GUIDE §9),
 * so nothing jumps when the content arrives. Server components, no state.
 *
 * Task 1.8d adds the pieces a dashboard is drawn from: `TelecardSkeleton`,
 * `RunRowsSkeleton`, `PlanRailSkeleton` and `SeasonRowsSkeleton`. They are
 * aria-hidden; the route's `loading.tsx` wraps them in `LoadingMain`, which is
 * busy for assistive tech and announces once. The telecard has no loaded
 * component yet (2.5b), so it is measured against test/e2e/fixtures/telecard.html;
 * the plan rail (2.2b) and the season rows (8.7, Paused's) are measured against
 * their loaded components.
 */
import { Fragment } from "react";
import RailLegend from "@/components/RailLegend";

/** The page a `loading.tsx` paints: busy, and one "Loading" for a screen reader. */
export function LoadingMain({ children }: { children: React.ReactNode }) {
  return (
    <main aria-busy="true">
      <span className="sr-only" role="status">Loading</span>
      {children}
    </main>
  );
}

export function Bar({ w, className = "" }: { w: string; className?: string }) {
  return <span className={`sk ${className}`} style={{ width: w }} />;
}

/** A list screen: title, count line, its filter chip groups, then rows of title
 * + sub-line. `filters` is how many lines of chips each group wraps to, so the
 * rows start where the loaded rows will. `dropdowns` draws the Library's row of
 * two dropdown chips (*Owned*, *Sort*, task 6.24) after the first group. */
export function ListSkeleton({ rows = 8, filters = [1], search = false, dropdowns = false, book = false }:
  { rows?: number; filters?: number[]; search?: boolean; dropdowns?: boolean; book?: boolean }) {
  return (
    <LoadingMain>
      <Bar w="9rem" className="sk-h1" />
      <Bar w="7rem" className="sk-line" />
      {search && <span className="sk sk-input" />}
      {filters.map((lines, g) => (
        <Fragment key={g}>
          <div className="filters" aria-hidden="true">
            {Array.from({ length: lines * 3 }, (_, n) => (
              <Bar key={n} w={`${5.5 + ((n * 7 + g) % 4) * 0.5}rem`} className="sk-chip" />
            ))}
          </div>
          {/* The Library's Owned and Sort chips, a row of their own under the status chips (task 6.24, MR-D20). */}
          {dropdowns && g === 0 && (
            <div className="filters" aria-hidden="true">
              <Bar w="6.5rem" className="sk-chip sk-dd" />
              <Bar w="7.5rem" className="sk-chip sk-dd" />
            </div>
          )}
        </Fragment>
      ))}
      {book ? <BookRowsSkeleton rows={rows} /> : <RunRowsSkeleton rows={rows} />}
    </LoadingMain>
  );
}

/** Library rows (task 4.3): the cover's box (28×42 in --sunk, as `RowCover` draws it), a title, a sub-line
 * and the status control, at the loaded row's geometry, so a cover arriving moves nothing. The row is
 * `.sk-bookrow`, not `.book-row`: a test counting the loaded rows must not count these. */
export function BookRowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="rows" aria-hidden="true">
      {Array.from({ length: rows }, (_, n) => (
        <div key={n} className="row sk-bookrow">
          <span className="sk rcv" />
          <span className="rb">
            <Bar w={`${50 + ((n * 17) % 35)}%`} className="sk-title" />
            <Bar w={`${35 + ((n * 23) % 30)}%`} className="sk-sub" />
            <Bar w="5.5rem" className="sk-bstatus" />
          </span>
        </div>
      ))}
    </div>
  );
}

/** Run rows: a title and a sub-line, as /comics/runs and the dashboard's lists draw them. */
export function RunRowsSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="rows" aria-hidden="true">
      {Array.from({ length: rows }, (_, n) => (
        <div key={n} className="row sk-row">
          <Bar w={`${55 + ((n * 17) % 35)}%`} className="sk-title" />
          <Bar w={`${35 + ((n * 23) % 30)}%`} className="sk-sub" />
        </div>
      ))}
    </div>
  );
}

/** The dashboard's telecard: kicker, name, byline, the telescope's svg box, its
 * caption and the three-line ladder. The svg keeps the telescope's 344:354
 * ratio, so it scales with the card instead of holding one width's pixels. */
export function TelecardSkeleton() {
  return (
    <div className="telecard sk-telecard" aria-hidden="true">
      <Bar w="40%" className="sk-kick" />
      <Bar w="70%" className="sk-name" />
      <Bar w="50%" className="sk-by" />
      <span className="sk sk-tele" />
      <div className="sk-telecap">
        {["100%", "96%", "62%"].map((w, n) => <Bar key={n} w={w} className="sk-text" />)}
      </div>
      <div className="ladder">
        {[["60%", ""], ["75%", ""], ["85%", " two"]].map(([w, two], n) => (
          <div key={n}><Bar w={w} className={`sk-ladder${two}`} /></div>
        ))}
      </div>
    </div>
  );
}

/** The books plan rail: four quarter columns and the no-quarter column, each a
 * stack of blocks over its footer. The stack is the rail's height (230px on the phone,
 * 300px on desktop: `--rail-h`), its blocks standing from the foot. */
export function PlanRailSkeleton() {
  const stacks = [[26, 28, 34, 28, 54, 72], [27, 28, 26, 38, 40], [14, 9, 20, 48], [34, 27], [44, 48, 108]];
  return (
    <>
    {/* The drag readout's line (task 2.10, 2 of 2): drawn, empty, wherever a fine pointer shows it, so the rail
        below it lands where the skeleton's stood. */}
    <div className="dropdelta" aria-hidden="true" />
    <div className="planrail sk-planrail" aria-hidden="true">
      {stacks.map((blocks, q) => (
        <div key={q} className={q === stacks.length - 1 ? "qcol nq" : "qcol"}>
          <div className="qstack">
            {blocks.map((h, n) => <i key={n} className="sk" style={{ height: h }} />)}
          </div>
          <div className="qfoot">
            <Bar w="1.5rem" className="sk-qb" />
            <Bar w="2rem" className="sk-qm" />
            <Bar w="2.5rem" className="sk-qd" />
          </div>
        </div>
      ))}
    </div>
    {/* The legend is the loaded rail's, word for word, so its arrival shifts nothing (task 2.10). */}
    <RailLegend hidden />
    </>
  );
}

/** The watch dashboard's season rows, Paused's (`WatchPaused`, task 8.7): a 36×54 cover, the show's name and
 * its *S3 · last watched* line, then the note under the list. Re-measured against the loaded rows by TASK-197. */
export function SeasonRowsSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className="paused-list sk-paused" aria-hidden="true">
      <ul>
        {Array.from({ length: rows }, (_, n) => (
          <li key={n} className="paused-row">
            <span className="sk sk-pcover" />
            <span className="paused-text">
              <Bar w={`${40 + ((n * 19) % 30)}%`} className="sk-pname" />
              <Bar w={`${55 + ((n * 13) % 25)}%`} className="sk-psub" />
            </span>
          </li>
        ))}
      </ul>
      <p className="paused-note"><Bar w="12rem" className="sk-psub" /></p>
    </div>
  );
}

/** The run page: back link, title, credit line, series text, the why, the
 * read count, then the spine. Header heights vary too much to match (the spine
 * starts anywhere from 450px to 8,700px down at 412px wide, mostly because
 * blocked runs list their prerequisites first), so this is a typical first
 * screen: four lines of series text and nine of why. */
export function RunSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <LoadingMain>
      <Bar w="4.5rem" className="sk-line" />
      <Bar w="14rem" className="sk-h1" />
      <Bar w="70%" className="sk-line" />
      <div aria-hidden="true">
        {["95%", "90%", "93%", "60%"].map((w, n) => <Bar key={n} w={w} className="sk-mono" />)}
      </div>
      <div className="sk-para" aria-hidden="true">
        {["100%", "96%", "98%", "94%", "97%", "99%", "95%", "98%", "55%"].map((w, n) => <Bar key={n} w={w} className="sk-text" />)}
      </div>
      <Bar w="6rem" className="sk-line" />
      <h2>Issues</h2>
      <div className="group" aria-hidden="true">
        {Array.from({ length: rows }, (_, n) => (
          <div key={n} className="iss">
            <span className="chk"><i className="sk-dot" /></span>
            <span className="ib"><Bar w={`${45 + ((n * 19) % 40)}%`} className="sk-title" /></span>
            {/* The cover's box on every row, as the loaded rows have it (task 4.3). */}
            <span className="sk rcv" />
            <Bar w="1.25rem" className="sk-sub" />
          </div>
        ))}
      </div>
    </LoadingMain>
  );
}

/**
 * The books dashboard's Now (task 2.2): the hero's own box, its cover and lines in --sunk, so it
 * holds the loaded hero's size (`now-hero`, `now-band`, `now-cover`, `now-foot`). It stands for
 * *Between books* too, which the loading screen can't know is coming.
 */
export function BooksNowSkeleton() {
  return (
    <section className="now-hero sk-now" aria-hidden="true">
      <div className="now-band">
        <span className="now-cover"><span className="sk sk-fill" /></span>
        <div className="now-body">
          <Bar w="6rem" className="sk-now-kick" />
          <Bar w="80%" className="sk-now-name" />
          <Bar w="50%" className="sk-now-by" />
          <span className="grow" />
          <Bar w="7rem" className="sk-now-pages" />
        </div>
      </div>
      {/* The status control's badge (task 1.17b) holds its row's height. */}
      <div className="now-status"><Bar w="5rem" className="sk-now-status" /></div>
      {/* The foot fits one line at every width since the copy pass shortened it (6.27, TASK-165). */}
      <p className="now-foot"><Bar w="85%" className="sk-now-foot" /></p>
    </section>
  );
}

/** A cover shelf (comics' Up next, books' *Up next in Qn*): the slot head and `n` cards. */
export function ShelfSkeleton({ cards = 3 }: { cards?: number }) {
  return (
    <section className="shelf-slot" aria-hidden="true">
      <div className="slot-head"><Bar w="7rem" className="sk-head" /></div>
      <ul className="shelf">
        {Array.from({ length: cards }, (_, n) => (
          <li key={n} className="card">
            <span className="cover"><span className="sk sk-fill" /></span>
            <Bar w="90%" className="sk-card-title" />
            <Bar w="75%" className="sk-card-sub" />
            <Bar w="60%" className="sk-card-meta" />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** *This quarter*'s card: its head, the strip and the foot, at the loaded card's size. */
export function QuarterStripSkeleton() {
  return (
    <section className="quarter-slot" aria-hidden="true">
      <div className="slot-head"><Bar w="6rem" className="sk-head" /></div>
      <div className="qcard">
        <div className="qhead"><Bar w="4.5rem" className="sk-qhead" /></div>
        <span className="sk planrail strip" />
        <div className="qfigs"><Bar w="6rem" className="sk-qfigs" /><Bar w="6rem" className="sk-qfigs" /></div>
      </div>
    </section>
  );
}

/** Add books in its sheet while its code loads (task 1.30: it loads when the
 * sheet opens, not with the page). The sheet's frame and heading are already
 * drawn and focused; this is the body's loaded geometry, Search open: the
 * *Search · Paste a list · By hand* control, Add to's chips (wrapping as they
 * do), the search box and its note, *Or paste a list* with its box, *Review*
 * and its empty slate, and the sticky Cancel · Add bar. It is as tall as the
 * loaded body, so the sheet does not jump when the code arrives. */
export function AddBooksSheetSkeleton() {
  return (
    <div className="addb-sk" aria-busy="true">
      <span className="sr-only" role="status">Loading</span>
      <div aria-hidden="true">
        <span className="sk" style={{ width: "14rem", maxWidth: "100%", height: "2.125rem", marginTop: ".75rem", borderRadius: "var(--r-md)" }} />
        {/* Add to's two rows (task 5.54): the plan's places, then *Or a copy*; a chip is 44px tall under 768px. */}
        <div className="addto">
          {["2.75rem", "5.25rem", "4.5rem", "7.5rem", "4.25rem", "5.75rem"].map((w, i) => (
            <span key={i} className={i === 0 ? "sk sk-chip" : "sk sk-chip sk-addchip"} style={{ width: w, ...(i === 0 && { height: ".8125rem" }) }} />
          ))}
        </div>
        <div className="addto addto-copy">
          {["4.5rem", "6.5rem", "5.25rem", "6.5rem", "8rem"].map((w, i) => (
            <span key={i} className={i === 0 ? "sk sk-chip" : "sk sk-chip sk-addchip"} style={{ width: w, ...(i === 0 && { height: ".8125rem" }) }} />
          ))}
        </div>
        <span className="sk sk-title" style={{ width: "6rem", margin: "1rem 0 .375rem" }} />
        <span className="sk" style={{ height: "2.75rem", borderRadius: "var(--r-md)" }} />
        <Bar w="100%" className="sk-line" />
        <Bar w="40%" className="sk-line" />
        <span className="sk sk-title" style={{ width: "7rem", margin: "1.5rem 0 .5rem" }} />
        <span className="sk sk-title" style={{ width: "100%", margin: "1rem 0 .25rem" }} />
        <span className="sk sk-title" style={{ width: "50%", margin: "0 0 .375rem" }} />
        <span className="sk add-sk-text" style={{ height: "10.25rem", borderRadius: "var(--r-md)" }} />
        <Bar w="100%" className="sk-line" />
        <Bar w="30%" className="sk-line" />
        <span className="sk sk-title" style={{ width: "5rem", margin: "1.5rem 0 .5rem" }} />
        <span className="sk add-sk-slate" style={{ height: "9.6875rem" }} />
        {/* Outside .addb, so the sheet's own margin for it (globals.css .sheet .addb .add-bar) is given here. */}
        <div className="actionbar add-bar" style={{ margin: "1.25rem -.875rem 0" }}>
          <div className="add-buttons">
            <span className="sk" style={{ width: "5rem", height: "2.75rem", borderRadius: "var(--r-md)" }} />
            <span className="sk" style={{ flex: 1, height: "2.75rem", borderRadius: "var(--r-md)" }} />
          </div>
        </div>
      </div>
    </div>
  );
}
