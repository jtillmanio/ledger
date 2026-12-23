"use client";

import {
  createContext, Fragment, lazy, type ReactNode, Suspense, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BookPlace from "@/components/BookPlace";
import CloseRows from "@/components/CloseRows";
import LookBack from "@/components/LookBack";
import Menu from "@/components/Menu";
import PlanDraft, { useQuarterDraft } from "@/components/PlanDraft";
import PlanFilters from "@/components/PlanFilters";
import PlanRecipe from "@/components/PlanRecipe";
import { acceptYear, undoAccept } from "@/components/RebalanceSheet";
import Sheet, { useSheetClose, useSheetStep } from "@/components/Sheet";
import SurpriseMe, { useSurprise } from "@/components/SurpriseMe";
import { useUndo } from "@/components/Undo";
import type {
  PeriodCapacity, PlanEverything, PlanSearchHit, PlanSuggestion, QuarterClose, SuggestionReason,
} from "@/db/queries";
import type { PlanMove } from "@/db/writes";
import { placeTag, quarterName, subParts } from "@/lib/format";
import { opensLabel, type Opens } from "@/lib/plan-open";
import {
  hasPlanFilters, NO_PLAN_FILTERS, planFilterQuery, planFilterSentence, planFilterWords, type PlanFilters as PlanFilterSet,
} from "@/lib/plan-filters";
import { kWords } from "@/lib/plan-rail";
import { DEFAULT_PLAN_VIEW, isPlanView, PLAN_VIEWS, type PlanView } from "@/lib/settings";
import { useSearch } from "@/lib/use-search";

const FinishSeries = lazy(() => import("@/components/FinishSeries"));

/** The groups' headings, in `SUGGESTION_REASONS` order (the roadmap entry 2.10b's, and task 5.59's four). */
export const GROUP_NAMES: Record<SuggestionReason, string> = {
  catch_up: "Catch up before the next one",
  next_in_series: "Next in a series you’re reading",
  next_on_shelf: "Next on a shelf you’re reading",
  from_author: "From authors you’re reading",
  from_read_author: "From authors you’ve read",
  on_deck: "On deck",
  owned_unread: "Owned and unread",
  waiting_longest: "Waiting longest",
  like_favourites: "Like your favourites",
  coming_out: "Coming out in this period",
  recently_added: "Recently added",
  fits_room: "Fits the room left",
  genre_change: "A change of genre",
};

/** A group shows this many rows, then *More*. */
export const GROUP_SHOWS = 5;

/** The sheet's two views (task 5.38c, D-220), as its switch names them. */
export const VIEW_NAMES: Record<PlanView, string> = { recommended: "Recommended", by_reason: "By reason" };

/** The groups *Recommended* ranks into one list (TASK-225's sources, and *Catch up*, task 5.59): the rest stay headings below it. */
const RANKED: readonly SuggestionReason[] = [
  "catch_up", "next_in_series", "next_on_shelf", "from_author", "from_read_author", "on_deck",
];
const BELOW = (Object.keys(GROUP_NAMES) as SuggestionReason[]).filter((r) => !RANKED.includes(r));

/** The sheet's lede, by view and by target: each whole, as the copy pass (6.27) cites them. */
const LEDE: Record<PlanView, { year: string; quarter: string }> = {
  recommended: {
    year: "Ranked by what you’ve read or put On deck most recently. Add a book to the year or to a specific quarter.",
    quarter: "Ranked by what you’ve read or put On deck most recently. Tap each book to add it.",
  },
  by_reason: {
    year: "Grouped by reason. Add a book to the year or to a specific quarter.",
    quarter: "Grouped by reason. Tap each book to add it.",
  },
};

/** Where a placement goes, as a row says it: `Q2` for a quarter, the bare year for a year. */
const short = (period: string) => (period.includes("-Q") ? period.slice(5) : period);
/** A period as the sheet names it: *Q2 2027*, *2027*, *On deck*. */
const periodName = (period: string) => (period === "on_deck" ? "On deck" : quarterName(period));

/** The filters in force as a sentence: *Horror and Paper*. */
const wordsOf = (filters: PlanFilterSet, genreName: string | null) =>
  planFilterSentence(planFilterWords(filters, genreName).map((f) => f.word));

type PlanSheetApi = { open: (target: string, opener: HTMLElement) => void; target: string | null };
const PlanSheetContext = createContext<PlanSheetApi | null>(null);

export function usePlanSheet() {
  const ctx = useContext(PlanSheetContext);
  if (!ctx) throw new Error("usePlanSheet needs a <PlanSheetHost> above it");
  return ctx;
}

const WIDE = "(min-width:1024px)";
function useWide() {
  return useSyncExternalStore(
    (change) => {
      const mq = window.matchMedia(WIDE);
      mq.addEventListener("change", change);
      return () => mq.removeEventListener("change", change);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/** False on the server and while the page hydrates, true after: what only the browser can draw (the sheet is a portal) waits for it. */
function useHydrated() {
  return useSyncExternalStore(() => () => {}, () => true, () => false);
}

/** The year's figures the budget line reads: the page's own `planCapacity`, so the line and the rail agree. */
export type PlanFigures = {
  year: number;
  total: PeriodCapacity;
  /** Each quarter with the day it opens while it is closed (task 5.34, TASK-211): the chips of a year's sheet draw a closed one disabled. */
  quarters: (PeriodCapacity & Partial<Opens>)[];
  /** The year is accepted as a stretch year and still within it (task 2.7, the page's `decisionState`). */
  settled: boolean;
  /**
   * The quarter *Plan the next quarter* is due for (task 5.34, TASK-212, `planReminder`), or null. A sheet opened on
   * it puts *On deck* first and offers *Done planning*.
   */
  due?: string | null;
  /**
   * The quarter that has just ended while its review is due and is one step with the plan for `due` (task 5.35, TASK-214,
   * `folds`), or null. A sheet opened on `due` then starts with a *Left from Q4* group: the books to decide.
   */
  leftFrom?: string | null;
  /** The quarters whose sheet opens with how the last one went (task 5.62, `lookBackPeriods`). */
  lookBack?: readonly string[];
};

/** *Finish this series* open in the sheet (task 5.63): the series, and the quarter it plans into. */
type Finishing = { id: string; name: string; period: string };
/** The sheet's way in to *Finish this series* and out of it, wherever it is drawn. */
type FinishStep = { finish: Finishing | null; onFinish: (series: Finishing) => void; onBack: () => void };

/**
 * The planning sheet's host on `/books/plan` (task 2.10b, F-65, F-68; mockup `plan`): it owns which target is
 * open (a year, `2027`, or a quarter, `2027-Q2`) and the control that opened it. Below 1024px the sheet is the
 * shared `Sheet` over the page (focus on its heading, Tab trapped, focus back to the opener, R1-11); from 1024px
 * it is a side rail beside the plan rail, which traps nothing, so each placement is seen landing on the rail.
 * The page's server render passes the year's figures; every placement refreshes it, so the budget line and the
 * rail redraw together without a reload.
 *
 * *Finish this series* (task 5.63, D-34) takes the sheet's heading and body, with *‹ Back to planning* above them. In the
 * shared sheet it is a step, so the browser's Back returns to planning too; the side rail has no history entry of its own.
 */
export function PlanSheetHost({ figures, initial = null, children }: {
  figures: PlanFigures; initial?: string | null; children: React.ReactNode;
}) {
  // `undefined` until the reader opens or closes it: then the sheet is the one the link asked for (`initial`), once the
  // page is hydrated (the shared `Sheet` is a portal, so it can't draw on the server). That first target is kept in state,
  // so the refresh a placement makes (the URL no longer names it) can't close the sheet.
  const [asked] = useState(initial);
  const [chosen, setChosen] = useState<{ target: string; opener: HTMLElement | null } | null | undefined>(undefined);
  const hydrated = useHydrated();
  const open = useMemo(
    () => (chosen === undefined ? (hydrated && asked ? { target: asked, opener: null } : null) : chosen),
    [chosen, hydrated, asked],
  );
  const wide = useWide();
  const [finish, setFinish] = useState<Finishing | null>(null);
  const openSheet = useCallback((target: string, opener: HTMLElement) => {
    setFinish(null);
    setChosen({ target, opener });
  }, []);
  const close = useCallback(() => {
    // A sheet the link opened has no control to give focus back to: the quarter's own button, else the heading.
    if (open?.opener === null) {
      const target = open.target;
      setTimeout(() => (document.querySelector<HTMLElement>(`[data-plan-target="${target}"]`)
        ?? document.querySelector<HTMLElement>(".plan-page h1"))?.focus({ preventScroll: false }), 0);
    }
    setChosen(null);
    setFinish(null);
  }, [open]);
  // The link's `?plan=` has done its work: the router drops it, so a reload or Back doesn't open the sheet again. Through
  // the router, not `history.replaceState`: its tree would keep the parameter, and a refresh after a Back would then
  // reload the document (task 5.63). The shared sheet waits for it (`settled`), so its history entry goes on top.
  const router = useRouter();
  useEffect(() => {
    if (initial === null) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("plan")) return;
    url.searchParams.delete("plan");
    router.replace(`${url.pathname}${url.search}`, { scroll: false });
  }, [initial, router]);
  const settled = initial === null;
  const heading = finish ? `Finish ${finish.name}` : open ? `Plan ${periodName(open.target)}` : "";
  const leave = useCallback(() => setFinish(null), []);

  return (
    <PlanSheetContext.Provider value={{ open: openSheet, target: open?.target ?? null }}>
      <div className="plan-layout" data-planning={open && wide ? "true" : undefined}>
        <div className="plan-main">{children}</div>
        {open && wide && (
          <SideRail key={open.target} heading={heading} opener={open.opener} onClose={close}
            lead={finish && <BackToPlanning onBack={leave} />}>
            {(done) => <PlanBody target={open.target} figures={figures} onDone={done} finish={finish} onFinish={setFinish} onBack={leave} />}
          </SideRail>
        )}
      </div>
      {open && !wide && settled && (
        <Sheet key={open.target} heading={heading} opener={open.opener} onClose={close}
          lead={finish && <StepBack onLeave={leave} />}>
          <InSheet target={open.target} figures={figures} finish={finish} onFinish={setFinish} onLeave={leave} />
        </Sheet>
      )}
    </PlanSheetContext.Provider>
  );
}

function InSheet({ target, figures, finish, onFinish, onLeave }: {
  target: string; figures: PlanFigures; finish: Finishing | null; onFinish: (series: Finishing) => void; onLeave: () => void;
}) {
  const close = useSheetClose();
  const step = useSheetStep();
  return (
    <PlanBody target={target} figures={figures} onDone={close} finish={finish}
      onFinish={(series) => { onFinish(series); step.open(onLeave); }}
      onBack={() => { if (!step.back()) onLeave(); }} />
  );
}

function BackToPlanning({ onBack }: { onBack: () => void }) {
  return <button type="button" className="btn sm pf-quiet fs-back" onClick={onBack}>‹ Back to planning</button>;
}

/** The shared sheet's: it takes the step back, or just leaves when the sheet was the side rail when the step opened. */
function StepBack({ onLeave }: { onLeave: () => void }) {
  const step = useSheetStep();
  return <BackToPlanning onBack={() => { if (!step.back()) onLeave(); }} />;
}

/**
 * From 1024px: the sheet as a side rail. Its heading takes focus when it opens and Esc or *Done* closes it, with
 * focus back on the opener; nothing behind it goes inert and Tab is not trapped (the rail stays usable beside it).
 */
function SideRail({ heading, lead, opener, onClose, children }: {
  heading: string; lead: ReactNode; opener: HTMLElement | null; onClose: () => void; children: (done: () => void) => React.ReactNode;
}) {
  const id = useId();
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus();
  }, []);
  const done = useCallback(() => {
    onClose();
    if (opener?.isConnected) opener.focus();
  }, [onClose, opener]);
  return (
    <aside className="plan-side" aria-labelledby={id}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); done(); } }}>
      {lead}
      <h2 ref={title} id={id} tabIndex={-1}>{heading}</h2>
      {children(done)}
    </aside>
  );
}

/** A control that opens the planning sheet at `target`: *Plan 2027…*, *Plan this quarter…*, *Suggest*. */
export function PlanSheetButton({ target, className = "btn sec sm", children }: {
  target: string; className?: string; children: React.ReactNode;
}) {
  const { open, target: current } = usePlanSheet();
  return (
    <button type="button" className={className} data-plan-target={target} aria-expanded={current === target}
      onClick={(e) => open(target, e.currentTarget)}>
      {children}
    </button>
  );
}

/** The groups that follow *On deck* wherever it is drawn (task 5.59, mockup `plan`). */
const AFTER_DECK: readonly SuggestionReason[] = ["on_deck", "owned_unread", "waiting_longest", "like_favourites"];

/**
 * The groups' order: 2.10b's and 5.59's, with *On deck* moved up while the sheet is the reminder's quarter (task 5.34,
 * TASK-212): the books you already queued, in 5.33's rank, are what you plan from. *Catch up* still leads, since it has
 * a date, and *Owned and unread*, *Waiting longest* and *Like your favourites* still follow *On deck* (mockup `plan`).
 */
function groupOrder(deckFirst: boolean): SuggestionReason[] {
  const all = Object.keys(GROUP_NAMES) as SuggestionReason[];
  if (!deckFirst) return all;
  const rest = all.filter((r) => r !== "catch_up" && !AFTER_DECK.includes(r));
  return ["catch_up", ...AFTER_DECK, ...rest];
}

async function saveView(view: PlanView) {
  const res = await fetch("/api/settings", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ planView: view }),
  });
  if (!res.ok) throw new Error(`settings PATCH ${res.status}`);
}

/**
 * *Recommended · By reason* (task 5.38c, TASK-226, D-220; mockup `plan`): the sheet's view, a radio group labelled
 * *View* of two native radios, so the arrow keys move the choice. A choice shows its view at once and is kept in
 * `reading_settings.plan_view` (`PATCH /api/settings { planView }`), so the sheet opens on it next time. Choices go out
 * one at a time, so an older answer never lands over a newer one; a save that fails puts the view before back and
 * says so in the neutral error style. No Undo toast: the switch is its own undo.
 */
export function ViewSwitch({ view, onView }: { view: PlanView; onView: (view: PlanView) => void }) {
  const id = useId();
  const shown = useRef(view);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [failed, setFailed] = useState<PlanView | null>(null);

  function choose(next: PlanView) {
    const prior = shown.current;
    if (next === prior) return;
    setFailed(null);
    shown.current = next;
    onView(next);
    queue.current = queue.current.then(async () => {
      try {
        await saveView(next);
      } catch {
        if (shown.current !== next) return;
        shown.current = prior;
        onView(prior);
        setFailed(prior);
      }
    });
  }

  return (
    <div className="ps-view">
      <div className="ps-view-row" role="radiogroup" aria-labelledby={`${id}k`}>
        <span id={`${id}k`} className="ps-view-label">View</span>
        <span className="opts">
          {PLAN_VIEWS.map((v) => (
            <label key={v} className="opt">
              <input type="radio" name={`${id}view`} value={v} checked={view === v} onChange={() => choose(v)} />
              {VIEW_NAMES[v]}
            </label>
          ))}
        </span>
      </div>
      {failed && (
        <p className="neutral-error small" role="alert">
          <span aria-hidden="true">×</span> Couldn’t save the view. It’s back to {VIEW_NAMES[failed]}.
        </p>
      )}
    </div>
  );
}

/** *Done planning*'s refusal, under the foot: the server's line, in the neutral error style (never red on a dashboard). */
function PlanningError({ line }: { line: string }) {
  return <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {line}</p>;
}

/**
 * *Left from Q4* (task 5.35, TASK-214, D-210; mockup `plan`): the books the ended quarter left to decide, first in the sheet
 * for the quarter the plan is due for, each with the review's four verbs (`CloseRows`). Read from `GET /api/plan/close`
 * when the sheet opens; skeletons while it loads, a neutral error with *Try again*, and nothing when no book is left.
 * A decision refreshes the page, so the budget line and the rail redraw with the book that joined the quarter.
 */
function LeftFrom({ quarter, onDecided, onUndone }: { quarter: string; onDecided: () => void; onUndone: () => void }) {
  const [review, setReview] = useState<QuarterClose | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    fetch("/api/plan/close", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("close failed"))))
      .then((body: QuarterClose) => { if (live) setReview(body); })
      .catch(() => { if (live) setReview("failed"); });
    return () => { live = false; };
  }, [attempt]);
  if (review === "failed") {
    return (
      <div className="ps-error">
        <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load what’s left from {quarterName(quarter)}.</p>
        <button type="button" className="btn sec sm" onClick={() => { setReview(null); setAttempt((n) => n + 1); }}>Try again</button>
      </div>
    );
  }
  if (review === null) {
    return (
      <div className="ps-loading">
        <span className="sr-only" role="status">Loading what’s left from {quarterName(quarter)}</span>
        {[0, 1].map((n) => <span key={n} className="sk ps-sk" aria-hidden="true" />)}
      </div>
    );
  }
  if (review.decide.length === 0) return null;
  return (
    <section className="ps-group cl-left" data-reason="left_from" aria-labelledby="ps-left-from">
      <h3 id="ps-left-from" className="ps-k">Left from {quarter.slice(5)}</h3>
      <CloseRows books={review.decide} into={review.into} quarter={review.quarter} onDecided={onDecided} onUndone={onUndone} />
    </section>
  );
}

/** A placement as it stands on its row: where it went, and its undo. */
type Placed = { to: string; undo: () => Promise<void> };

/** Books planned together: the line that says so, what its Undo is named, what the toast says once taken back, and the Undo. */
type Added = { line: string; out: string; tookOut: string; undo: () => Promise<void> };

/** A row's book: a suggestion, or a search match with its place tag as its line (task 2.10c). A match is next in no
 * follow, so it has no `follows` (task 5.51). */
type SheetBook = Omit<PlanSuggestion, "reason" | "rank" | "status" | "follows"> & {
  status: PlanSearchHit["status"]; follows?: string[];
};

/** The sheet's search starts at two letters: your own books only, never an API (task 2.10c, amending D-84's 3). */
const SEARCH_FROM = 2;
/** *Everything that matches* comes 20 at a time (`planEverything`). */
const EVERYTHING_PAGE = 20;

/**
 * The sheet's body: the budget line, then the suggestions grouped by why (`GET /api/plan/suggestions`, read once
 * when the sheet opens), each group five rows then *More*. A row's *Put in Q2* (for a year, the bare year and the
 * four quarter chips) is 2.3's write: `POST /api/plan` from Someday, or for an Unlisted book (or one with no status)
 * `POST /api/books`, which writes its `to_read` and its plan row in one transaction (1.21's promote). A planned book
 * offers *Move here* (`POST /api/plan` from its period). Each placement pushes its undo onto the 1.2 stack, its row
 * reads *✓ In Q2 · Undo*, and the sheet stays open. *Not now* hides a row for this sitting only.
 *
 * Above the budget line, the sheet's first control, is its search (task 2.10c): from two letters and a pause,
 * `GET /api/plan/search` lists your books by title or author that can go in the target, in place of the groups,
 * each placed as a suggestion is. No match is one line with the groups kept below; Esc in a field with text clears
 * it (and only then, so Esc in an empty field still closes the sheet); an empty field shows the groups again.
 *
 * Two views (task 5.38c, TASK-226, D-220), switched under the search and remembered (`ViewSwitch`): *Recommended*, one
 * ranked section of what you follow, authors you've read lately and On deck (the answer's `recommended`, already in
 * order, each row with its own reason line), then *Coming out*, *Recently added*, *Fits the room left* and *A change of
 * genre* as headings; or *By reason*, the groups above. *Left from Q4* (5.35) comes first in both.
 *
 * Book by book (task 5.51, D-227 (5)): placing a row that is a follow's next book (*Next in series*, *Next on shelf*;
 * its `follows`) asks `GET /api/plan/suggestions?next=` for those follows' next book now, and lists it beneath the
 * placed row, set in, with its own reason line, unless the sheet already shows it; placing that one does the same. A
 * polite live region names the new row, and focus stays on the placed row's Undo. A row beneath stays while the row
 * above it is placed, or while it (or one beneath it) is placed itself: Undo on the row above takes an unplaced one
 * away and leaves a placed one as it is.
 *
 * On the quarter the plan is due for, and one just begun, the sheet opens with how the last quarter went (task 5.62,
 * `LookBack`), before the search. A pace chosen there moves every budget, so the suggestions are read again.
 *
 * A quarter's sheet carries its recipe under the budget line (task 5.60, `PlanRecipe`): an open slot puts its filter
 * in force, alone, and the slots are read again after every placement and Undo.
 *
 * An open quarter's sheet offers *Draft my quarter* before *Filter* (task 5.61, `PlanDraft`): the draft stands in for the
 * view's switch and the groups, and its foot for the sheet's. Accepting it leaves one line with one Undo, and the
 * suggestions are read again. With no room the button is held, and says so.
 *
 * *Surprise me*, beside it on the same sheets (task 5.64, `SurpriseMe`), opens a card under that row with one book that
 * fits. It and the draft are never open together: it leaves the draft, as an open slot does, and drafting closes it. A
 * book put in from it is placed as a row's is, so its row, the card and the toast share one Undo; once the card moves on,
 * one the sheet lists nowhere joins *Placed just now*.
 *
 * A row in a series has a ⋯ with *Finish this series* (task 5.63, `FinishSeries`). While it is open the planning body
 * stays mounted and hidden, so its search, filters and placed rows are there on the way back, and focus returns to the ⋯,
 * or to the one line's Undo once the books are planned. A year's sheet plans into the last quarter open in it, and offers
 * it only while one is.
 */
function PlanBody({ target, figures, onDone, finish, onFinish, onBack }: {
  target: string; figures: PlanFigures; onDone: () => void;
} & FinishStep) {
  const router = useRouter();
  const { push, notify } = useUndo();
  const searchId = useId();
  // The filters in force (task 5.58): state of the open sheet, nothing stored; closing it drops them. `filtersRef` is what
  // the reads in flight ask with, `epoch` counts the changes, so an answer to older filters is told apart and dropped.
  const [filters, setFilters] = useState<PlanFilterSet>(NO_PLAN_FILTERS);
  const [genreName, setGenreName] = useState<string | null>(null);
  const filtersRef = useRef<PlanFilterSet>(NO_PLAN_FILTERS);
  const genreRef = useRef<string | null>(null);
  const epoch = useRef(0);
  const body = useRef<HTMLDivElement>(null);
  /** The pressed control is gone once the sheet redraws: focus goes to *Filter*, as the in-force row's *Clear* sends it. */
  const focusFilter = useRef(false);
  /** How many answers to the suggestions have landed: a page of *Everything that matches* asked before one is dropped. */
  const answers = useRef(0);
  const [hits, setHits] = useState<PlanSearchHit[] | null>(null);
  const search = useSearch<PlanSearchHit[]>(
    (q, signal) => fetch(`/api/plan/search?target=${target}&q=${encodeURIComponent(q)}${planFilterQuery(filtersRef.current)}`, { cache: "no-store", signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("search failed"))))
      .then((body: { hits: PlanSearchHit[] }) => body.hits),
    { minChars: SEARCH_FROM, onAnswer: setHits },
  );
  const typed = (text: string) => {
    if (text.trim().length < SEARCH_FROM) setHits(null);
    search.change(text);
  };
  const [rows, setRows] = useState<PlanSuggestion[] | "failed" | null>(null);
  // *Recommended*'s ranked rows and the view the sheet shows (task 5.38c): both from the same answer as `rows`.
  const [ranked, setRanked] = useState<PlanSuggestion[]>([]);
  const [view, setView] = useState<PlanView | null>(null);
  const [attempt, setAttempt] = useState(0);
  // *Everything that matches* (task 5.58): the rest of the books the filters leave, a page at a time; `done` once a page
  // came back short. The rows already in the sheet stay, `aria-busy`, while a changed filter's answer loads.
  const [everything, setEverything] = useState<{ books: PlanSearchHit[]; total: number; done: boolean } | null>(null);
  const [paging, setPaging] = useState<"idle" | "loading" | "failed">("idle");
  const [loading, setLoading] = useState(false);
  // *Placed just now*: books placed before a filter changed that the new answer no longer draws, each with its Undo.
  const [moved, setMoved] = useState<SheetBook[]>([]);
  const placedBooks = useRef<Record<string, SheetBook>>({});
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const [more, setMore] = useState<ReadonlySet<string>>(new Set());
  const [placed, setPlaced] = useState<Readonly<Record<string, Placed>>>({});
  // Book by book (task 5.51): the rows listed beneath each placed row, by its id, and the live region's line.
  const [after, setAfter] = useState<Readonly<Record<string, PlanSuggestion[]>>>({});
  // The rows beneath as last drawn, for an answer that lands after the render that asked (followOn).
  const afterNow = useRef(after);
  useEffect(() => { afterNow.current = after; }, [after]);
  // How many times each follow's next has been asked (followOn): an answer is stale once a newer ask for its follow is out.
  const asks = useRef(new Map<string, number>());
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});
  const [planning, setPlanning] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  // The review's group is what the sheet opened with: deciding the last book turns the review off, and the refresh that
  // follows must not take the group, and its Undo, away.
  const [leftFrom] = useState(figures.leftFrom ?? null);
  // The recipe is read again (task 5.60): after each placement and Undo here, and when the quarter's figures move under
  // the sheet (a move on the plan rail beside it, the Undo of a *Left from* decision).
  const [recipeReads, setRecipeReads] = useState(0);
  /** Decisions on *Left from Q4* made or taken back: the look back's figures are read again (task 5.62). */
  const [decisions, setDecisions] = useState(0);
  const recipeAgain = useCallback(() => setRecipeReads((n) => n + 1), []);
  // *Draft my quarter* (task 5.61): the draft while it is open, and the one just accepted, with what takes it back.
  const draft = useQuarterDraft({ period: target, filterQuery: () => planFilterQuery(filtersRef.current), onAdded });
  const [added, setAdded] = useState<Added | null>(null);
  const [addedError, setAddedError] = useState<string | null>(null);
  const draftButton = useRef<HTMLButtonElement>(null);
  const addedUndo = useRef<HTMLButtonElement>(null);
  // *Surprise me* (task 5.64): the card while it is open.
  const surprise = useSurprise({
    period: target, name: short(target), filterQuery: () => planFilterQuery(filtersRef.current),
    filterWords: () => wordsOf(filtersRef.current, genreRef.current), onSay: setSaid,
    onGone: (book) => {
      // Its row, if it has one, would say the card's error again.
      setError(book.id, null);
      if (!placedBooks.current[book.id] || drawnNow.current.has(book.id)) return;
      setMoved((m) => (m.some((b) => b.id === book.id) ? m : [...m, book]));
    },
  });
  const surpriseButton = useRef<HTMLButtonElement>(null);
  /** Every book a row is drawn for, as last drawn: a placed one that isn't among them joins *Placed just now*. */
  const drawnNow = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    drawnNow.current = new Set([...(Array.isArray(rows) ? rows : []), ...ranked, ...(everything?.books ?? []), ...Object.values(after).flat()].map((b) => b.id));
  }, [rows, ranked, everything, after]);
  /** The pressed control goes with the redraw: focus goes to the button that drafts, or to the accepted line's Undo. */
  const focusDraft = useRef<"draft" | "added" | null>(null);
  /** The ⋯ that opened *Finish this series*, its row's book, and whether it planned the books: where focus goes on the way back. */
  const finishFrom = useRef<{ opener: HTMLElement; book: string; planned: boolean } | null>(null);

  const year = Number(target.slice(0, 4));
  const isYear = !target.includes("-Q");
  const quarter = isYear ? null : figures.quarters[Number(target.slice(-1)) - 1];

  // The plan moved under an open draft: a match placed, an Undo, a move on the rail beside it. Its room and its books may
  // not be what they were, so it is drawn again once the page has the new figures. A *Left from* decision may change none
  // of them (the ended quarter can be last year's), so it asks for itself.
  const planNow = [figures.total, ...figures.quarters].map((p) => `${p.books}:${p.plannedWords}:${p.readBooks}:${p.capacity}`).join();
  const planSeen = useRef(planNow);
  useEffect(() => {
    if (planSeen.current === planNow) return;
    planSeen.current = planNow;
    draft.changed();
    if (quarter) surprise.moved(Math.floor(quarter.capacity - quarter.plannedWords), (id) => Boolean(placedBooks.current[id]));
  });

  const fq = planFilterQuery(filters);
  useEffect(() => {
    // The effect's own cleanup drops an answer to older filters: only the newest request sets anything.
    let live = true;
    fetch(`/api/plan/suggestions?target=${target}${fq}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("suggestions failed"))))
      .then((body: { suggestions: PlanSuggestion[]; recommended?: PlanSuggestion[]; view?: unknown; everything?: PlanEverything }) => {
        if (!live) return;
        setRows(body.suggestions);
        setRanked(body.recommended ?? []);
        setEverything(body.everything ? { ...body.everything, done: body.everything.books.length < EVERYTHING_PAGE } : null);
        setPaging("idle");
        setLoading(false);
        answers.current += 1;
        // A view chosen in this sitting stands through a *Try again*.
        setView((v) => v ?? (isPlanView(body.view) ? body.view : DEFAULT_PLAN_VIEW));
        if (epoch.current > 0) {
          // A filter changed: the books placed so far that this answer doesn't draw go to *Placed just now*, and the
          // rows beneath a placed row (5.51) give way to the answer's own.
          const drawn = new Set([...body.suggestions, ...(body.recommended ?? []), ...(body.everything?.books ?? [])].map((r) => r.id));
          setMoved(Object.values(placedBooks.current).filter((b) => !drawn.has(b.id)));
          setAfter({});
        }
      })
      .catch(() => { if (live) { setRows("failed"); setLoading(false); } });
    return () => { live = false; };
  }, [target, attempt, fq]);

  /** The quarter *Finish this series* plans into: this one, or the last open one of a year's sheet. */
  const finishIn = quarter ? (quarter.opensOn ? null : target) : figures.quarters.findLast((q) => !q.opensOn)?.period ?? null;
  const setError = (id: string, line: string | null) => setErrors((e) => {
    const next = { ...e };
    if (line === null) delete next[id]; else next[id] = line;
    return next;
  });
  const unplace = (id: string) => {
    delete placedBooks.current[id];
    setPlaced((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
  };

  /** Put a row's book in `to`; `drawn`, the one *Surprise me* shows, which is refused once it is planned elsewhere. */
  async function place(s: SheetBook, to: string, drawn = false) {
    if (busy) return;
    setBusy(s.id);
    setError(s.id, null);
    const asked = epoch.current;
    try {
      const undo = await (drawn ? writeDrawn(s, to) : write(s, to));
      recipeAgain();
      if (typeof undo === "object") {
        setError(s.id, undo.refused);
        surprise.refuse(s.id);
        // It was planned elsewhere: the page behind has old figures.
        router.refresh();
        return;
      }
      if (typeof undo === "string") {
        setError(s.id, undo === "already"
          ? `It’s already planned in ${periodName(to)}, and it is on your to-read list now.`
          : "That book has already been moved.");
        return;
      }
      placedBooks.current[s.id] = s;
      // One hidden with *Not now*, then put in from *Surprise me*'s card, is a row again.
      setHidden((h) => (h.has(s.id) ? new Set([...h].filter((id) => id !== s.id)) : h));
      // A filter changed while it was being written: its row may be gone from the new answer, so it joins *Placed just now*.
      // So does one the card moved on from meanwhile, if no row is drawn for it.
      const left = drawn && !surprise.shows(s.id) && !drawnNow.current.has(s.id);
      if (epoch.current !== asked || left) setMoved((m) => (m.some((b) => b.id === s.id) ? m : [...m, s]));
      setPlaced((p) => ({ ...p, [s.id]: { to, undo } }));
      push({
        label: `Put in ${periodName(to)}`, detail: s.title,
        undo: async () => {
          await undo();
          unplace(s.id);
          recipeAgain();
          router.refresh();
        },
      });
      router.refresh();
      if (s.follows?.length) void followOn(s);
    } catch {
      setError(s.id, "Couldn’t place it.");
    } finally {
      setBusy(null);
    }
  }

  /**
   * The next book of the follows `s` was next in (task 5.51): asked once its placement is written, so the server
   * counts it placed and answers the book after it. Listed beneath `s` unless the sheet already shows it elsewhere,
   * and named in the live region. A refused ask lists nothing: the sheet still works without it.
   */
  async function followOn(s: SheetBook) {
    const asked = epoch.current;
    const mine = s.follows!.map((f) => {
      const n = (asks.current.get(f) ?? 0) + 1;
      asks.current.set(f, n);
      return [f, n] as const;
    });
    try {
      const res = await fetch(
        `/api/plan/suggestions?target=${target}&next=${s.follows!.map(encodeURIComponent).join(",")}${planFilterQuery(filtersRef.current)}`,
        { cache: "no-store" },
      );
      if (!res.ok) return;
      const { next } = await res.json() as { next: PlanSuggestion[] };
      // The filters changed while it was asked: the answer is to older ones, and the new read lists its own.
      if (epoch.current !== asked) return;
      // A book of the same follow was placed meanwhile (book 1 placed again, then book 2 before book 1's answer
      // came): that newer ask answers where the follow is now, so this one changes nothing.
      if (mine.some(([f, n]) => asks.current.get(f) !== n)) return;
      // Beneath another row: read from the rows as they are now, not as they were when the ask went out.
      const beneathOthers = (a: Readonly<Record<string, PlanSuggestion[]>>) =>
        new Set(Object.entries(a).flatMap(([id, list]) => (id === s.id ? [] : list)).map((r) => r.id));
      const shown = new Set([
        ...(Array.isArray(rows) ? rows : []), ...ranked, ...(everything?.books ?? []), ...moved,
      ].map((r) => r.id));
      const elsewhere = beneathOthers(afterNow.current);
      const fresh = next.filter((n) => n.id !== s.id && !shown.has(n.id) && !elsewhere.has(n.id));
      // Merged, never replaced: a row already beneath `s` that is placed, or holds one placed, stays where it is
      // (book 1 undone and placed again keeps book 2's placed row, and book 3 beneath it). What is placed is read now,
      // not when the ask went out: book 2 can be placed while book 1's answer is on its way.
      setAfter((a) => {
        const holds = (n: PlanSuggestion): boolean => Boolean(placedBooks.current[n.id]) || (a[n.id] ?? []).some(holds);
        const kept = (a[s.id] ?? []).filter(holds);
        const ids = new Set([...kept.map((n) => n.id), ...beneathOthers(a)]);
        return { ...a, [s.id]: [...kept, ...fresh.filter((n) => !ids.has(n.id))] };
      });
      if (fresh.length > 0) setSaid(`Next: ${fresh.map((n) => `${n.title}, ${n.detail}`).join("; ")}`);
    } catch {
      // Nothing listed beneath; the placement itself stands.
    }
  }

  async function undoRow(s: SheetBook) {
    const p = placed[s.id];
    if (!p || busy) return;
    setBusy(s.id);
    setError(s.id, null);
    try {
      await p.undo();
      unplace(s.id);
      recipeAgain();
      // The toast's entry is this same placement: a toast with nothing to take back replaces it.
      notify(`Took it out of ${periodName(p.to)}`, s.title);
      router.refresh();
    } catch {
      setError(s.id, "Couldn’t undo it: it has moved since.");
    } finally {
      setBusy(null);
    }
  }

  /** The suggestions read again after many books were placed or taken back, or the budget moved (task 5.62): those placed singly keep their Undo (*Placed just now*). */
  function readAgain() {
    epoch.current += 1;
    setLoading(true);
    setAttempt((n) => n + 1);
    recipeAgain();
    router.refresh();
  }

  /** A draft was accepted. */
  function onAdded(count: number, takeBack: () => Promise<void>) {
    const books = `${count} ${count === 1 ? "book" : "books"}`;
    landed({
      label: `Added ${books} to ${periodName(target)}`, line: `Added ${books} to ${short(target)}`,
      out: `take the ${count} back out of ${short(target)}`, tookOut: `Took ${books} back out of ${periodName(target)}`,
    }, takeBack);
    focusDraft.current = "added";
  }

  /** A series was planned to its end (task 5.63): back to planning, with its line. */
  function onFinished(count: number, name: string, takeBack: () => Promise<void>) {
    const books = `${count} ${count === 1 ? "book" : "books"}`;
    landed({
      label: `Planned ${books}`, detail: name, line: `Planned ${books} of ${name}`,
      out: `take the ${count} back out of the plan`, tookOut: `Took ${books} back out of the plan`,
    }, takeBack);
    if (finishFrom.current) finishFrom.current.planned = true;
    onBack();
  }

  /** Many books went in at once: one line and one toast, sharing one Undo. */
  function landed({ label, detail, ...words }: Omit<Added, "undo"> & { label: string; detail?: string }, takeBack: () => Promise<void>) {
    const undo = async () => {
      await takeBack();
      // The line goes, and its Undo with it: Ctrl+Z and the toast's Undo leave focus there.
      if (addedUndo.current && document.activeElement === addedUndo.current) focusDraft.current = "draft";
      setAdded(null);
      setAddedError(null);
      readAgain();
    };
    setAdded({ ...words, undo });
    setAddedError(null);
    push({ label, detail, undo });
    readAgain();
  }

  async function undoAdded() {
    if (!added || busy) return;
    setBusy("draft");
    setAddedError(null);
    try {
      await added.undo();
      focusDraft.current = "draft";
      notify(added.tookOut);
    } catch {
      setAddedError("Couldn’t undo it: something has changed since.");
    } finally {
      setBusy(null);
    }
  }

  function closeDraft() {
    focusDraft.current = "draft";
    draft.close();
  }

  /**
   * *Done planning* (task 5.34, TASK-212, D-210, D-212): `POST /api/plan/planned` records the quarter's plan as made,
   * so the dashboard line and the Inbox row go once the page refreshes; its Undo is `DELETE`. An empty plan is allowed.
   * A refused write keeps the sheet open with the server's line. A second press (another tab) wrote nothing, so it has no Undo.
   */
  async function donePlanning() {
    if (finishing) return;
    setFinishing(true);
    setPlanning(null);
    try {
      const res = await fetch("/api/plan/planned", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ period: target }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null) as { error?: string } | null;
        setPlanning(body?.error ?? "Couldn’t record it.");
        return;
      }
      const { recorded } = await res.json() as { recorded: boolean };
      if (recorded) {
        push({
          label: `${periodName(target)} planned`,
          undo: async () => {
            const back = await fetch("/api/plan/planned", {
              method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ period: target }),
            });
            if (!back.ok) throw new Error(String(back.status));
            router.refresh();
          },
        });
      } else {
        notify(`${periodName(target)} was already planned`);
      }
      router.refresh();
      onDone();
    } catch {
      setPlanning("Couldn’t record it.");
    } finally {
      setFinishing(false);
    }
  }

  /**
   * A filter changed (task 5.58): the reads ask again with it, the old rows stay (`aria-busy`) until the answer, and a
   * search with two letters typed runs again. `name` is the genre's name when the change chose one. One that changes
   * nothing asks nothing.
   */
  function changeFilters(next: PlanFilterSet, name?: string | null) {
    if (changeFiltersOnly(next, name)) draft.changed();
  }
  function changeFiltersOnly(next: PlanFilterSet, name?: string | null): boolean {
    const same = planFilterQuery(next) === planFilterQuery(filtersRef.current);
    const sameGenre = (next.genre ?? "").toLowerCase() === (filtersRef.current.genre ?? "").toLowerCase();
    const named = next.genre === null ? null : name !== undefined ? name : sameGenre ? genreName : null;
    setGenreName(named);
    genreRef.current = named;
    if (same) return false;
    filtersRef.current = next;
    epoch.current += 1;
    setFilters(next);
    setLoading(true);
    const q = search.q.trim();
    if (q.length >= SEARCH_FROM) search.run(q);
    surprise.changed();
    return true;
  }

  /** An open recipe slot: the books that fill it. A draft gives way to them, and remembers what was kept. */
  function showSlot(slot: Partial<PlanFilterSet>, name: string | null) {
    draft.leave();
    changeFiltersOnly({ ...NO_PLAN_FILTERS, ...slot }, name);
  }

  /** The next 20 of *Everything that matches*, past the last book in the list (shown or not). */
  async function nextPage() {
    const list = everything;
    const last = list?.books.at(-1);
    if (!list || !last || paging === "loading") return;
    const asked = epoch.current;
    const got = answers.current;
    setPaging("loading");
    try {
      const res = await fetch(
        `/api/plan/suggestions?target=${target}${planFilterQuery(filtersRef.current)}&after=${encodeURIComponent(last.id)}`,
        { cache: "no-store" },
      );
      if (!res.ok) throw new Error("page failed");
      const body = await res.json() as { everything: PlanEverything };
      if (epoch.current !== asked || answers.current !== got) return;
      const have = new Set(list.books.map((b) => b.id));
      const fresh = body.everything.books.filter((b) => !have.has(b.id));
      setEverything((e) => e && {
        books: [...e.books, ...fresh.filter((b) => !e.books.some((x) => x.id === b.id))], total: body.everything.total,
        done: body.everything.books.length < EVERYTHING_PAGE,
      });
      setPaging("idle");
      // Focus moves to the first new row, as *More* does in a group.
      if (fresh[0]) setTimeout(() => document.querySelector<HTMLElement>(`.ps-everything li[data-book="${fresh[0].id}"] button`)?.focus(), 0);
    } catch {
      if (epoch.current === asked && answers.current === got) setPaging("failed");
    }
  }

  const sheetHeading = () => body.current?.closest(".sheet, .plan-side")?.querySelector<HTMLElement>("h2") ?? null;

  useEffect(() => {
    if (!focusFilter.current) return;
    focusFilter.current = false;
    body.current?.querySelector<HTMLElement>(".pf-open")?.focus();
  });

  useEffect(() => {
    const to = focusDraft.current;
    if (!to) return;
    // A year's sheet has no *Draft my quarter*: its heading.
    const el = to === "added" ? addedUndo.current
      : draftButton.current ?? (quarter && !quarter.opensOn ? null : sheetHeading());
    if (!el) return;
    focusDraft.current = null;
    el.focus();
  });

  // *Finish this series* opened: its heading takes focus. Closed: the ⋯ it came from, or the line's Undo once it planned.
  const finishOpen = finish !== null;
  useEffect(() => {
    if (finishOpen) {
      sheetHeading()?.focus();
      return;
    }
    const from = finishFrom.current;
    if (!from) return;
    finishFrom.current = null;
    // The browser's Back can be drawn before the line is: the line's Undo takes focus when it comes.
    if (from.planned) {
      if (addedUndo.current) addedUndo.current.focus();
      else focusDraft.current = "added";
      return;
    }
    // The row may have been drawn again meanwhile (the search answered): its ⋯ wherever the book is now, else the heading.
    const again = () => [...body.current?.querySelectorAll<HTMLElement>(".ps-row") ?? []]
      .find((li) => li.dataset.book === from.book)?.querySelector<HTMLElement>(".menubtn");
    (from.opener.isConnected ? from.opener : again() ?? sheetHeading())?.focus();
  }, [finishOpen]);

  // A row beneath stays while the row above is placed, or while it or one beneath it is placed (task 5.51).
  const keeps = (n: PlanSuggestion): boolean => Boolean(placed[n.id]) || (after[n.id] ?? []).some(keeps);
  const beneathOf = (id: string) => (after[id] ?? []).filter((n) => !hidden.has(n.id) && (placed[id] || keeps(n)));
  const rowOf = (s: SheetBook, beneath = false): ReactNode => (
    <Fragment key={s.id}>
      <Row s={s} target={target} year={year} isYear={isYear} placed={placed[s.id]} beneath={beneath}
        busy={busy !== null} error={s.id === surprise.book?.id ? undefined : errors[s.id]} opensOn={figures.quarters.map((q) => q.opensOn ?? null)}
        onPlace={(to) => void place(s, to)} onUndo={() => void undoRow(s)}
        onHide={() => setHidden((h) => new Set(h).add(s.id))}
        onFinish={finishIn && s.seriesId && s.series && s.status !== "read" ? (opener) => {
          finishFrom.current = { opener, book: s.id, planned: false };
          onFinish({ id: s.seriesId!, name: s.series!, period: finishIn });
        } : undefined} />
      {beneathOf(s.id).map((n) => rowOf(n, true))}
    </Fragment>
  );
  const found = search.state;
  // A book in *Placed just now* is drawn there and nowhere else, but for the one on *Surprise me*'s card.
  const placedNow = moved.filter((b) => !hidden.has(b.id) && b.id !== surprise.book?.id);
  const movedIds = new Set(moved.map((b) => b.id));
  const gone = (id: string) => hidden.has(id) || movedIds.has(id);
  // The last answer stays while a newer query loads, so the matches don't flicker back to the groups.
  const matches = (found.phase === "answered" || found.phase === "loading") && hits
    ? hits.filter((h) => !gone(h.id)) : [];
  const matching = matches.length > 0;
  const loaded = Array.isArray(rows) && rows.length > 0 ? rows : null;
  // The filters in force, and what they leave: the groups' books and *Everything that matches* together.
  const filtering = hasPlanFilters(filters);
  const total = filtering && Array.isArray(rows) ? rows.length + (everything?.total ?? 0) : null;
  const nothing = total === 0;
  const inWords = wordsOf(filters, genreName);
  const rest = (everything?.books ?? []).filter((b) => !gone(b.id));
  const shownView = view ?? DEFAULT_PLAN_VIEW;
  // *Recommended*: one ranked section, then the headings it doesn't rank; *By reason*: today's groups (task 5.38c).
  // The draft stands in for the view's switch and the groups, unless the search's matches stand in for it.
  const drafting = draft.on && !matching;
  const offersDraft = quarter !== null && !quarter.opensOn;
  const noRoom = quarter !== null && Math.floor(quarter.capacity - quarter.plannedWords) <= 0;
  const held = noRoom && !draft.on;
  const sections: ("recommended" | SuggestionReason)[] = shownView === "recommended"
    ? ["recommended", ...BELOW] : groupOrder(target === figures.due);

  return (<>
    {finish && (
      <Suspense fallback={<div className="ps-loading"><span className="sr-only" role="status">Loading the series</span></div>}>
        <FinishSeries series={finish} period={finish.period} onPlanned={(count, undo) => onFinished(count, finish.name, undo)} />
      </Suspense>
    )}
    <div ref={body} className="ps" hidden={finish !== null} aria-busy={loading || undefined}>
      <p className="lede ps-lede">{LEDE[shownView][isYear ? "year" : "quarter"]}</p>
      {quarter && figures.lookBack?.includes(target) && (
        <LookBack period={target} capacity={quarter.capacity} read={`${decisions}:${quarter.capacity}`} onPace={readAgain} />
      )}
      <form className="ps-search" role="search" aria-label="Find a book to plan"
        onSubmit={(e) => { e.preventDefault(); if (search.q.trim().length >= SEARCH_FROM) search.submit(); }}>
        <label htmlFor={`${searchId}q`} className="ps-search-label">Title or author</label>
        <input id={`${searchId}q`} type="search" className="txt" enterKeyHint="search" autoComplete="off" spellCheck={false}
          value={search.q} onChange={(e) => typed(e.target.value)}
          onKeyDown={(e) => {
            // Esc clears a field with text and stops there; in an empty field it reaches the sheet, which closes.
            if (e.key !== "Escape" || search.q === "") return;
            e.preventDefault();
            e.stopPropagation();
            typed("");
          }} />
      </form>
      <div className="ps-search-line" role="status" aria-live="polite">
        {found.phase === "loading" && <p>Searching your books…</p>}
        {found.phase === "answered" && found.answer.length === 0 && (
          <p>Nothing on your list matches “{found.q}”{filtering ? <> with {inWords}</> : null}.</p>
        )}
      </div>
      {found.phase === "failed" && (
        <div className="ps-error">
          <p className="neutral-error small" role="alert">
            <span aria-hidden="true">×</span> Couldn’t search your books.
          </p>
          <button type="button" className="btn sec sm" onClick={() => search.run(found.q)}>Try again</button>
        </div>
      )}
      {/* The view's switch (task 5.38c): after the search, which stays the first control; gone while matches stand in. */}
      {!matching && !drafting && (loaded || (filtering && Array.isArray(rows))) && view && <ViewSwitch view={view} onView={setView} />}
      <Budget target={target} figures={figures} />
      {quarter && (
        <PlanRecipe target={target} read={`${recipeReads}:${quarter.books}:${quarter.plannedWords}:${quarter.readBooks}`}
          onSlot={showSlot} drafted={draft.open} onChanged={draft.changed} />
      )}
      {/* The filters (task 5.58): the row, the panel and what is in force; the count is not drawn while matches stand in. */}
      <PlanFilters target={target} filters={filters} genreName={genreName} onFilters={changeFilters}
        matches={matching || loading || drafting ? null : total}
        lead={offersDraft && (<>
          {/* While a book is being put in, the card stays: its Undo, or its refusal, lands there. */}
          <button ref={draftButton} type="button" className="btn sec sm" aria-expanded={draft.on} aria-disabled={held || surprise.card && busy !== null || undefined}
            aria-describedby={held ? `${searchId}full` : undefined}
            onClick={() => { if (draft.on) closeDraft(); else if (!held && !(surprise.card && busy !== null)) { setAddedError(null); surprise.close(); setSaid(""); draft.start(); } }}>
            Draft my quarter
          </button>
          <button ref={surpriseButton} type="button" className="btn sec sm" aria-expanded={surprise.card !== null}
            aria-disabled={surprise.card && busy !== null || undefined}
            onClick={() => { if (surprise.card && busy !== null) return; if (surprise.card) surprise.close(); else { if (draft.on) draft.leave(); surprise.start(); } }}>
            Surprise me
          </button>
        </>)} />
      {offersDraft && surprise.card && (
        <SurpriseMe s={{ ...surprise, card: surprise.card }} name={short(target)} words={planFilterWords(filters, genreName)}
          placed={surprise.book ? placed[surprise.book.id]?.to : undefined} busy={busy !== null}
          error={surprise.book ? errors[surprise.book.id] : undefined}
          onPut={(book) => void place(book, target, true)} onUndo={(book) => void undoRow(book)}
          onTakeOff={(key) => changeFilters(key ? { ...filters, [key]: null } : NO_PLAN_FILTERS)}
          onClose={() => { surprise.close(); surpriseButton.current?.focus(); }} />
      )}
      {offersDraft && held && <p id={`${searchId}full`} className="pd-full">No room is left in {short(target)} to draft for.</p>}
      {added && !drafting && (
        <div className="pd-after">
          {/* Not live: the toast says it. */}
          <p className="pd-added">
            <span className="ok" aria-hidden="true">✓</span> {added.line}
            <button ref={addedUndo} type="button" className="btn sec sm" aria-disabled={busy !== null || undefined} onClick={() => void undoAdded()}>
              Undo<span className="sr-only">: {added.out}</span>
            </button>
          </p>
          {addedError && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {addedError}</p>}
        </div>
      )}
      {leftFrom && target === figures.due && <LeftFrom quarter={leftFrom}
        onUndone={() => { setDecisions((n) => n + 1); draft.changed(); }}
        onDecided={() => { setDecisions((n) => n + 1); recipeAgain(); draft.changed(); router.refresh(); }} />}
      {/* Books placed before a filter changed that the new answer no longer draws: still there, with their Undo. */}
      {!matching && placedNow.length > 0 && (
        <section className="ps-group" data-reason="placed" aria-labelledby={`${searchId}p`}>
          <h3 id={`${searchId}p`} className="ps-k">Placed just now</h3>
          <ul className="ps-rows">{placedNow.map((b) => rowOf(b))}</ul>
        </section>
      )}
      {matching && (
        <section className="ps-matches" aria-labelledby={`${searchId}m`}>
          <h3 id={`${searchId}m`} className="ps-k">Matches</h3>
          <ul className="ps-rows">{matches.map((h) => rowOf({ ...h, detail: placeTag(h) }))}</ul>
        </section>
      )}
      {drafting && quarter && (
        <PlanDraft draft={draft} name={short(target)} fullName={periodName(target)} planned={quarter.plannedWords}
          capacity={quarter.capacity} filtering={filtering} matches={loading ? null : total} onClose={closeDraft} />
      )}
      {!matching && !drafting && rows === null && (
        <div className="ps-loading">
          <span className="sr-only" role="status">Loading suggestions</span>
          {[0, 1, 2].map((n) => <span key={n} className="sk ps-sk" aria-hidden="true" />)}
        </div>
      )}
      {!matching && !drafting && rows === "failed" && (
        <div className="ps-error">
          <p className="neutral-error small" role="alert">
            <span aria-hidden="true">×</span> Couldn’t load the suggestions.
          </p>
          <button type="button" className="btn sec sm" onClick={() => { setRows(null); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      )}
      {/* *Surprise me*, while it is open, says that nothing matches itself. */}
      {!matching && !drafting && nothing && !surprise.card && (
        <div className="pf-none">
          <p className="pf-none-line" role="status"><b>Nothing matches {inWords}.</b></p>
          <button type="button" className="btn sec sm" onClick={() => { focusFilter.current = true; changeFilters(NO_PLAN_FILTERS, null); }}>Clear the filters</button>
        </div>
      )}
      {!matching && !drafting && !filtering && Array.isArray(rows) && rows.length === 0 && (
        <div className="ps-empty">
          <p className="ps-empty-line">Nothing to suggest for {periodName(target)}.</p>
          <p className="ps-empty-sub">Suggestions come from what you follow as Reading, authors you’ve read, On deck, releases and your to-read list.</p>
          <Link href="/books/list" prefetch={false} className="btn sm">Open the Library</Link>
        </div>
      )}
      {!matching && !drafting && loaded && sections.map((reason) => {
        const group = (reason === "recommended" ? ranked : loaded.filter((r) => r.reason === reason))
          .filter((r) => !gone(r.id));
        if (group.length === 0) return null;
        const open = more.has(reason);
        const shown = open ? group : group.slice(0, GROUP_SHOWS);
        const headingId = `ps-${reason}`;
        const name = reason === "recommended" ? VIEW_NAMES.recommended : GROUP_NAMES[reason];
        return (
          <section key={reason} className="ps-group" data-reason={reason} aria-labelledby={headingId}>
            <h3 id={headingId} className="ps-k">{name}</h3>
            <ul className="ps-rows">{shown.map((r) => rowOf(r))}</ul>
            {!open && group.length > GROUP_SHOWS && (
              <button type="button" className="btn sec sm ps-more" onClick={(e) => {
                // *More* goes once it is used: focus moves to the first row it showed.
                const list = e.currentTarget.parentElement?.querySelector("ul");
                setMore((m) => new Set(m).add(reason));
                setTimeout(() => list?.children[GROUP_SHOWS]?.querySelector<HTMLElement>("button")?.focus(), 0);
              }}>
                More<span className="mono"> ({group.length - GROUP_SHOWS})</span>
                <span className="sr-only"> in {name}</span>
              </button>
            )}
          </section>
        );
      })}
      {/* Under a filter, the rest of what it leaves (task 5.58): rows as the search's, 20 at a time, after the groups. */}
      {!matching && !drafting && filtering && everything && everything.total > 0 && (
        <section className="ps-group ps-everything" data-reason="everything" aria-labelledby={`${searchId}e`}>
          <h3 id={`${searchId}e`} className="ps-k">Everything that matches<span className="n"> {everything.total}</span></h3>
          <ul className="ps-rows">{rest.map((b) => rowOf({ ...b, detail: placeTag(b) }))}</ul>
          {paging === "failed" && (
            <div className="ps-error">
              <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load more.</p>
              <button type="button" className="btn sec sm" onClick={() => void nextPage()}>Try again</button>
            </div>
          )}
          {!everything.done && paging !== "failed" && (
            <button type="button" className="btn sec sm ps-more" aria-disabled={paging === "loading" || undefined}
              onClick={() => { if (paging !== "loading") void nextPage(); }}>
              More<span className="sr-only"> of everything that matches</span>
            </button>
          )}
        </section>
      )}
      {/* Names the row a placement listed beneath it (task 5.51), or says what the draft's last change did (5.61); always
          drawn, so a screen reader hears each change. */}
      <p className="sr-only ps-said" role="status" aria-live="polite">{draft.on ? draft.said : said}</p>
      {planning && <PlanningError line={planning} />}
      {!drafting && <div className="btnrow ps-foot">
        <button type="button" className="btn sec" onClick={onDone}>Done</button>
        {/* The quarter *Plan the next quarter* is due for (task 5.34, TASK-212, D-210): record that its plan is made. */}
        {target === figures.due && (
          <button type="button" className="btn" aria-disabled={finishing || undefined} onClick={() => void donePlanning()}>
            Done planning<span className="sr-only"> {periodName(target)}</span>
          </button>
        )}
      </div>}
    </div>
  </>);
}

/**
 * One placement through 2.3's writes; answers its undo, or `moved` when the book wasn't where the sheet saw it
 * (nothing written). An Unlisted book, or one with no status, goes through Add books' `{ use }` add to the period,
 * which promotes it to `to_read` and writes its plan row in one transaction; so does a Parked one, a search
 * match, which the add unparks with its undo (5.15). Every other book is a plan move: a Read match's plans its
 * reread (task 5.26), from Someday or from the period its reread is planned in.
 * `already`: that add found the book planned there already (another tab placed it), so it wrote no plan row and
 * has no undo, though it may have put the book on your list.
 */
async function write(s: SheetBook, to: string): Promise<(() => Promise<void>) | "moved" | "already"> {
  const json = { "content-type": "application/json" };
  if (s.unlisted || s.status === null || s.status === "parked") {
    const res = await fetch("/api/books", {
      method: "POST", headers: json, body: JSON.stringify({ item: { use: s.id }, destination: { kind: "period", period: to } }),
    });
    if (res.status === 409) return "moved";
    if (!res.ok) throw new Error(String(res.status));
    const entry = await res.json() as {
      destination: unknown; created: string[]; added: string[]; statused: string[]; promoted?: string[];
      unparked?: { bookId: string; parkedOn: string }[];
    };
    if (entry.added.length === 0) return "already";
    const { destination, created, added, statused, promoted = [], unparked = [] } = entry;
    return async () => {
      const back = await fetch("/api/books", {
        method: "DELETE", headers: json, body: JSON.stringify({ destination, created, added, statused, promoted, unparked }),
      });
      if (!back.ok) throw new Error(String(back.status));
    };
  }
  const res = await fetch("/api/plan", {
    method: "POST", headers: json, body: JSON.stringify({ bookId: s.id, from: s.period ?? "someday", to }),
  });
  if (res.status === 404) return "moved";
  if (!res.ok) throw new Error(String(res.status));
  const { move } = await res.json() as { move: PlanMove };
  return async () => {
    const back = await fetch("/api/plan", { method: "DELETE", headers: json, body: JSON.stringify({ move }) });
    if (!back.ok) throw new Error(String(back.status));
  };
}

/**
 * *Surprise me*'s own placement (task 5.64): the draft's write with this one book (`placeMany`), which refuses, naming
 * the place, a book planned, started or removed since. The row's write above would plan an Unlisted one a second time.
 */
async function writeDrawn(s: SheetBook, to: string): Promise<(() => Promise<void>) | { refused: string }> {
  const headers = { "content-type": "application/json" };
  const res = await fetch("/api/plan/draft", {
    method: "POST", headers, body: JSON.stringify({ period: to, books: [{ id: s.id, reread: s.status === "read" }] }),
  });
  if (res.status === 409) {
    const { error } = await res.json() as { error: string };
    return { refused: error };
  }
  if (!res.ok) throw new Error(String(res.status));
  const { undo } = await res.json() as { undo: unknown };
  return async () => {
    const back = await fetch("/api/plan/draft", { method: "DELETE", headers, body: JSON.stringify({ undo }) });
    if (!back.ok) throw new Error(String(back.status));
  };
}

/**
 * One suggestion's or search match's row (exported for test/plan-page.test.tsx: the sheet's rows are fetched in
 * the browser). Its line is the suggestion's reason, or a match's place tag (*Someday*, *Q3 2027*, *Parked*).
 */
export function Row({ s, target, year, isYear, placed, beneath = false, busy, error, opensOn = [], onPlace, onUndo, onHide, onFinish }: {
  s: SheetBook; target: string; year: number; isYear: boolean; placed: Placed | undefined;
  /** Listed beneath the row just placed, as its follow's next book (task 5.51): set in. */
  beneath?: boolean; busy: boolean;
  error: string | undefined; /** Per quarter, the day it opens while it is closed (task 5.34, TASK-211): drawn disabled. */
  opensOn?: readonly (string | null)[]; onPlace: (to: string) => void; onUndo: () => void; onHide: () => void;
  /** Its series can be finished from here (task 5.63): the row has a ⋯. */
  onFinish?: (opener: HTMLElement) => void;
}) {
  const reasonId = useId();
  const parts = subParts({
    author: s.author, author_id: s.authorId, universe: s.universe, universe_id: s.universeId,
    series: s.series, series_id: s.seriesId, series_position: s.seriesPosition,
  });
  const words = s.words === null ? "no count" : `${s.estimated ? "~" : ""}${kWords(s.words)}`;
  const wait = busy || undefined;
  const li = useRef<HTMLLIElement>(null);
  const first = useRef(true);
  // A placement replaces the button that was tapped, and its undo replaces Undo: focus follows to the row's new
  // first control (Undo, or the way to place it again), so the keyboard and Esc stay in the sheet.
  const where = placed?.to ?? null;
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const active = document.activeElement;
    if (active && active !== document.body && !li.current?.contains(active)) return;
    li.current?.querySelector<HTMLElement>(".ps-done button, .ps-acts button")?.focus();
  }, [where]);
  function hide() {
    // The row goes: focus moves on to the next row's first control, or to the sheet's heading.
    const next = li.current?.nextElementSibling?.querySelector<HTMLElement>("button")
      ?? li.current?.closest(".sheet, .plan-side")?.querySelector<HTMLElement>("h2");
    onHide();
    setTimeout(() => next?.focus(), 0);
  }
  return (
    <li ref={li} className={beneath ? "ps-row ps-beneath" : "ps-row"} data-book={s.id}
      data-placed={placed ? "true" : undefined} data-beneath={beneath ? "true" : undefined}>
      <div className="ps-head">
        <span className="ps-title">{s.title}</span>
        {s.unlisted && <span className="bdg dn ps-tag">Unlisted</span>}
        {/* A Read match plans a reread (task 5.26): the book stays Read. */}
        {s.status === "read" && <span className="bdg dn ps-tag">Reread</span>}
        <span className="mono ps-words" data-wc={s.estimated ? "estimated" : undefined}>{words}</span>
      </div>
      {parts.length > 0 && <p className="ps-sub"><BookPlace parts={parts} /></p>}
      <p className="ps-why">{s.detail}</p>
      {placed ? (
        <p className="ps-done">
          <span aria-hidden="true">✓</span> In {short(placed.to)} ·{" "}
          <button type="button" className="btn sec sm" aria-disabled={wait} onClick={onUndo}>
            Undo<span className="sr-only">: {s.title} back out of {periodName(placed.to)}</span>
          </button>
        </p>
      ) : (
        <div className="ps-acts">
          {s.period && <span className="bdg rg ps-planned">planned · {periodName(s.period)}</span>}
          {s.period ? (
            <button type="button" className="btn sm" data-to={target} aria-disabled={wait} onClick={() => onPlace(target)}>
              Move here<span className="sr-only">: {s.title} to {periodName(target)}</span>
            </button>
          ) : isYear ? (
            <span className="ps-chips" role="group" aria-label={`Put ${s.title} in`}>
              {[String(year), ...[1, 2, 3, 4].map((q) => `${year}-Q${q}`)].map((to, i) => {
                // A quarter not open yet is drawn as the picker draws it: disabled, with the day it opens as its text.
                const opens = i === 0 ? null : opensOn[i - 1] ?? null;
                if (opens) {
                  return (
                    <button key={to} type="button" className="chip ps-chip ps-closed" data-to={to} aria-disabled="true"
                      aria-describedby={`${reasonId}-${i}`}>
                      <span className="sr-only">Put {s.title} in </span>{short(to)}
                      <span className="ps-opens" id={`${reasonId}-${i}`}>Opens {opensLabel(opens)}</span>
                    </button>
                  );
                }
                return (
                <button key={to} type="button" className="chip ps-chip" data-to={to} aria-disabled={wait} onClick={() => onPlace(to)}>
                  <span className="sr-only">Put {s.title} in </span>{short(to)}
                </button>
                );
              })}
            </span>
          ) : (
            <button type="button" className="btn sm" data-to={target} aria-disabled={wait} onClick={() => onPlace(target)}>
              Put in {short(target)}<span className="sr-only">: {s.title}</span>
            </button>
          )}
          <button type="button" className="btn sec sm ps-not" onClick={hide}>
            Not now<span className="sr-only">: {s.title}</span>
          </button>
          {onFinish && (
            <Menu label={`More for ${s.title}`} className="menubtn" items={[{ label: "Finish this series", onSelect: onFinish }]}>⋯</Menu>
          )}
        </div>
      )}
      {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
    </li>
  );
}

/**
 * The budget line: the target's planned words against its capacity, as the page's `planCapacity` reads them, so
 * it moves with every placement. Over capacity it is amber (held: a decision not made yet), with *Accept as a
 * stretch year*, the capacity card's own write (`acceptYear`, task 2.7) with its undo on the 1.2 stack; a year
 * accepted reads calm. Whether it is settled is the page's `decisionState`, so the sheet and the card agree and
 * both move on the refresh that follows. Never red, and never *behind*.
 */
function Budget({ target, figures }: { target: string; figures: PlanFigures }) {
  const router = useRouter();
  const { push } = useUndo();
  const reasonId = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { year, total, quarters, settled } = figures;
  const period = target.includes("-Q") ? quarters[Number(target.slice(-1)) - 1] : total;
  const over = period.plannedWords - period.capacity;
  const yearOver = total.plannedWords > total.capacity;
  const held = over > 0 && !settled;
  const figure = `${kWords(period.plannedWords)} of ${kWords(period.capacity)}`;

  async function accept() {
    if (busy || !yearOver) return;
    setBusy(true);
    setError(null);
    const problem = await acceptYear(year);
    setBusy(false);
    if (problem) {
      setError(problem);
      return;
    }
    push({
      label: `${year} accepted as a stretch year`,
      undo: async () => {
        const back = await undoAccept(year);
        if (back) throw new Error(back);
        router.refresh();
      },
    });
    router.refresh();
  }

  return (
    <div className="ps-budget" data-over={held ? "true" : undefined} role="status" aria-live="polite">
      <p className="ps-line">
        <span className="ps-name">{periodName(target)}</span>
        <span className="mono ps-figure">
          {figure}{over > 0 ? ` · over ${kWords(over)}` : ` · ${kWords(-over)} room`}
        </span>
      </p>
      {over > 0 && settled && <p className="ps-note small">{year} is accepted as a stretch year.</p>}
      {held && (
        <div className="ps-stretch">
          <button type="button" className="btn sec sm" aria-disabled={!yearOver || busy || undefined}
            aria-describedby={yearOver ? undefined : reasonId} onClick={() => void accept()}>
            Accept as a stretch year
          </button>
          {!yearOver && <p id={reasonId} className="ps-note small">{year} still has room. No action is needed.</p>}
        </div>
      )}
      {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
    </div>
  );
}
