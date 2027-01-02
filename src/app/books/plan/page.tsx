import type { Metadata } from "next";
import Link from "next/link";
import AddBooksButton from "@/components/AddBooksButton";
import PlaceThem from "@/components/PlaceThem";
import PlanQuarterRows from "@/components/PlanQuarterRows";
import PlanRail from "@/components/PlanRail";
import CarriedNotice from "@/components/CarriedNotice";
import { PlanSheetButton, PlanSheetHost } from "@/components/PlanSheet";
import YearDecision from "@/components/YearDecision";
import { carryOnRender, carrySkipped } from "@/db/carry";
import {
  planAcceptance, planCapacity, planRail, planReminder, planRows, quarterClose, quarterPace, unplannedInHand,
} from "@/db/plan-queries";
import { readingSettings } from "@/db/shared-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { lookBackPeriods } from "@/lib/look-back";
import { closedUntil } from "@/lib/plan-open";
import { decisionState, handBlocks, kWords, planYear, roomAhead } from "@/lib/plan-rail";
import { folds } from "@/lib/quarter-close";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Plan · Ledger" };

/**
 * Plan (task 2.10, F-23; mockup `plan`, STYLE_GUIDE §14 → Plan): the year as the full-size rail, every
 * book a legible block in its quarter, the quarter in focus listed with **Move** on each row, and one
 * honest line about the room left, and, when the year holds books with no quarter, the amber card with *Place
 * them* (task 2.8). Over capacity, the capacity card with *Rebalance* and *Accept as a stretch year*; once
 * accepted, the same card calm and grey with *Undo*, and the rail's overage hatched in grey (task 2.7,
 * `YearDecision`). The rail and the dashboard's strip read the same query
 * (`plan_capacity` through `planCapacity`), so their totals agree. This year by default, `?year=` for
 * the next four (the picker's five). The focus starts on this quarter, and on Q1 in a later year; this year,
 * the quarters already over fold under *Earlier this year* below the ones ahead (task 5.22).
 *
 * The planning sheet (task 2.10b, F-65, F-68): *Plan 2027…* in the header, *Plan this quarter…* on each quarter and
 * the room row's *Suggest* open it; `PlanSheetHost` draws it beside the rail from 1024px and over the page below.
 *
 * A quarter not open yet (task 5.34, TASK-211, D-210) is drawn closed with the day it opens, from your *Open the next
 * quarter* setting: no *Plan this quarter…*, no drop on the rail, and the room row and *Suggest* count open quarters only.
 *
 * The plan reminder (task 5.34, TASK-212, D-210): the dashboard line and the Inbox row link here with `?plan=2027-Q1`, and
 * the sheet opens on that quarter when it is an open quarter of the year shown. The quarter `planReminder` answers is
 * the one the sheet offers *Done planning* for, with *On deck* first, and its sheet opens with how the last quarter went
 * (task 5.62, `lookBackPeriods`).
 */
export default async function Plan({ searchParams }: { searchParams: Promise<{ year?: string | string[]; plan?: string | string[]; carry?: string | string[] }> }) {
  const userId = await requireUserId();
  const day = today();
  const thisYear = Number(day.slice(0, 4));
  const params = await searchParams;
  const year = planYear(params.year, day);
  // A quarter that has ended carries its books in hand on the first render of this page too (task 5.35, TASK-214), so the
  // plan shows them where they are; `?carry=off` is the one visit after the carried toast's Undo.
  const carried = await carryOnRender(userId, day, carrySkipped(params.carry));

  // One wave (architecture § Operational posture): none of the reads waits on another. Your pace starts
  // with them, so a year nothing is planned in (its capacity at your settings) costs no second round trip.
  const pace = readingSettings(userId);
  const [capacity, books, rows, unplanned, acceptance, settings, quarterNow, due, closing] = await Promise.all([
    // The same day as the closed quarters below (task 5.34), so a render at midnight can't read two.
    planCapacity(userId, year, pace, day),
    planRail(userId, year),
    planRows(userId, year),
    // The books in hand with no plan row (task 5.45b): in the quarter you're in, so any other year has none.
    unplannedInHand(userId, String(year), day),
    planAcceptance(year),
    pace,
    quarterPace(userId, day),
    planReminder(userId, day),
    quarterClose(userId, day),
  ]);

  // Each quarter with the day it opens while it is closed (task 5.34, TASK-211): drawn closed, and no book joins it.
  const quarters = capacity.quarters.map((q) => ({ ...q, opensOn: closedUntil(q.period, day, settings.planOpensWeeks) }));
  const open = quarters.filter((q) => q.opensOn === null);
  // `?plan=` opens the sheet on that quarter, only an open quarter of the year shown: a closed or malformed one opens nothing.
  const asked = typeof params.plan === "string" ? params.plan : null;
  const initial = open.find((q) => q.period === asked && asked.includes("-Q"))?.period ?? null;
  const focus = year === thisYear ? Math.floor((Number(day.slice(5, 7)) - 1) / 3) + 1 : 1;
  // The room row, and its *Suggest*, are about the quarters that take books: a closed one has no room to offer yet.
  const room = roomAhead(open, year, day);
  // *Suggest* opens the sheet at the quarter ahead with the most room (a quarter of this year already past is behind you).
  const ahead = open.filter((q) => year > thisYear || (q.quarter ?? 0) >= focus);
  const roomiest = ahead.reduce<(typeof ahead)[number] | null>((best, q) =>
    best === null || q.capacity - q.plannedWords > best.capacity - best.plannedWords ? q : best, null);
  const { year: total } = capacity;
  // The fifth lane's books, from the same view: what counts against the year less what counts against a quarter.
  const bare = {
    books: total.books - capacity.quarters.reduce((n, q) => n + q.books, 0),
    words: total.plannedWords - capacity.quarters.reduce((n, q) => n + q.plannedWords, 0),
  };
  const over = total.plannedWords - total.capacity;
  // Held or settled (task 2.7): the year against its capacity and its stretch-year acceptance, read, never stored.
  const decision = decisionState(total, acceptance?.acceptedTotal ?? null);

  return (
    <main className="plan-page">
      {carried && <CarriedNotice into={carried.into} moves={carried.moves} />}
      <PlanSheetHost key={year} initial={initial}
        figures={{ year, total, quarters, settled: decision === "settled", due,
          // The sheet for the quarter the plan is due for starts with *Left from Q4* while the review is one step with it.
          leftFrom: folds(due, closing) ? closing.quarter : null,
          lookBack: lookBackPeriods(due, day) }}>
      <div className="plan-head">
        <h1 tabIndex={-1}>Plan</h1>
        <div className="plan-head-acts">
          <PlanSheetButton target={String(year)}>Plan {year}…</PlanSheetButton>
          <AddBooksButton label="+ Add books" className="btn sm" />
        </div>
      </div>
      <p className="muted small mono plan-total">
        {total.books === 0 ? `${year}: nothing planned` : `${total.books} ${total.books === 1 ? "book" : "books"} · ${kWords(total.plannedWords)} of ${kWords(total.capacity)}`}
      </p>
      {/* A query-string chip is not prefetched, as the Library's are: a tap re-renders this same route. */}
      <nav className="filters" aria-label="Year">
        {Array.from({ length: 5 }, (_, i) => thisYear + i).map((y) => (
          <Link key={y} prefetch={false} href={y === thisYear ? "/books/plan" : `/books/plan?year=${y}`} className="chip"
            aria-current={y === year}>{y}</Link>
        ))}
      </nav>

      <PlanRail year={year} books={[...handBlocks(unplanned), ...books]} quarters={quarters} settled={decision === "settled"} />
      {decision !== "fits" && (
        <YearDecision year={year} state={decision} plannedWords={total.plannedWords} capacity={total.capacity}
          acceptedAt={acceptance?.acceptedAt ?? null} acceptedTotal={acceptance?.acceptedTotal ?? null} />
      )}
      {bare.books > 0 && (
        // Held (task 2.8; mockup `plan`): books in the year that no quarter holds yet. Amber, never red.
        <div className="decide plan-place">
          <span className="g" aria-hidden="true">?</span>
          <div className="dt">
            <b>{bare.books} {bare.books === 1 ? "book sits" : "books sit"} in {year} with no quarter — {kWords(bare.words)} words.</b>{" "}
            {over > 0
              ? `${year} is over by ${kWords(over)} including these. Placing them won't change that.`
              : `${year} has room for them, with ${kWords(-over)} to spare.`}
            <div className="btnrow"><PlaceThem year={year} className="btn sm" /></div>
          </div>
        </div>
      )}
      <PlanQuarterRows key={year} quarters={quarters} rows={rows} unplanned={unplanned} focus={focus} current={year === thisYear} room={room?.text ?? null}
        settled={decision === "settled"} suggest={roomiest?.period ?? null}
        pace={year === thisYear && quarterNow?.warn ? quarterNow : null} />
      </PlanSheetHost>
    </main>
  );
}
