"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import BatchSheet, { type Upcoming } from "@/components/BatchSheet";
import { initialFinish } from "@/components/FinishDate";
import { comesBack, returning, useHandOn, type HandOnTo } from "@/components/HandOn";
import MarkButton from "@/components/MarkButton";
import type { RangeChoice } from "@/components/RangeSheet";
import { useUndo } from "@/components/Undo";
import { useBookWrite } from "@/components/useBookWrite";
import { Icon } from "@/components/nav/Icons";
import { issueName } from "@/lib/format";
import { BOOKS_NEXT_HREF } from "@/lib/status-tabs";
import { markPlacement, markRangeRead } from "@/lib/mark";
import { markWatched, type WatchMark } from "@/lib/watch-mark";

export type { Upcoming };

/**
 * What the three slots hold (D-25, task 1.8b). Slot 1 is the medium's mark
 * verb, primary; slot 2 its second verb; slot 3 `+` Add issues on the run
 * detail. Search left the dashboards' thumb bars for the phone's top bar and their
 * desktop headers for the sidebar and icon rail (6.25, D-178), so a dashboard has no
 * slot 3. What differs between media is what fills a slot, not the slot.
 */
export type BarConfig =
  /** A comics dashboard with a run in hand: Mark #141 read · + batch. */
  | { kind: "comics"; runId: string; title: string; read: number; total: number; upcoming: Upcoming[]; single: boolean }
  /** The run detail: Mark #141 read · Mark through… · + (Add issues). The page owns the rows, so it owns the writes. */
  | {
    kind: "run"; runId: string; title: string; upcoming: Upcoming[]; single: boolean;
    onMark: () => Promise<boolean>;
    onRange: (ids: number[], choice: RangeChoice) => Promise<void>;
  }
  /** Nothing in hand: Start {next}, with no batch or finish verb. */
  | { kind: "empty"; verb: { label: string; href: string } }
  /**
   * The books dashboard (task 2.2). With a book in hand: Log progress · ✓ finished, the
   * header *Finished it · Log pages*; logging waits for 2.1b's sessions. With none
   * (*Between books*): Start {the top of the plan}, or Pick a book with nothing planned.
   */
  | { kind: "books"; book: BookRef & { status: "reading" | "listening" } | null; next: NextBook | null }
  /**
   * The watch dashboard (task 8.7, TASK-196; D-179, D-180): *Mark S2 watched* for Now's first row (a film's
   * *Mark watched*) · *+ Add*. With nothing in Now, Up next's first *Start S1* or *Start*, which navigates and
   * never writes (R1-08); with nothing there either, *+ Add* alone. No slot 3: D-178 retired the search slot.
   */
  | { kind: "watch"; mark: WatchMark | null; start: { label: string; name: string; href: string } | null };

type BookRef = { id: string; title: string };
/** The top of the plan, with the status Undo names: `read` for a planned reread (task 5.32). */
type NextBook = BookRef & { status: "to_read" | "read" };
type Sheet = { start: "batch" | "through"; opener: HTMLElement | null };
type Api = { slots: (where: "bar" | "header") => { primary: React.ReactNode; second: React.ReactNode; third: React.ReactNode } };

const VerbsContext = createContext<Api | null>(null);

function useVerbs() {
  const ctx = useContext(VerbsContext);
  if (!ctx) throw new Error("HeaderVerbs and ThumbBar need a <VerbsProvider> above them");
  return ctx;
}

/** The mark verb for the next unread placement: what it says at rest and once marked. */
export function markVerb(next: Upcoming | undefined, single: boolean) {
  if (!next) return { idle: "All read", done: "All read" };
  const name = issueName(next.label, single);
  return { idle: `Mark ${name} read`, done: `✓ ${name} read` };
}

/** A verb whose screen doesn't exist yet: drawn in its slot, `aria-disabled`, with the reason as its title. */
function Waiting({ label, reason }: { label: string; reason: string }) {
  return (
    <button type="button" className="btn" aria-disabled="true" title={reason}>
      <span className="verb-text">{label}</span>
    </button>
  );
}

/** Pages arrive with 2.1b's sessions: until then *Log progress* is drawn and says so (Q1). */
export const LOG_WAITS = "Logging pages arrives with sessions (2.1b)";

/** Which verb takes focus when the page redraws after a finish or a start, or their undo. */
let refocus: "finish" | "start" | null = null;

/** Focus `el` if a write or an undo just swapped the verbs, and it is the one on screen. */
function useRefocus(kind: "finish" | "start", el: React.RefObject<HTMLButtonElement | null>) {
  useEffect(() => {
    if (refocus === kind && el.current && el.current.getClientRects().length > 0) {
      refocus = null;
      el.current.focus();
    }
  });
}

/**
 * A book write from the dashboard's verbs (task 2.2): through `useBookWrite`, the Library's and
 * In flight's own write, so the toast, its Undo and the finish offer are theirs (2.2c, 2.2f,
 * 2.2h). A refused or failed write says so with *Retry* and changes nothing (R1-07). Held from
 * the tap: a second tap writes nothing. *Or keep going*'s **Start** (2.2d) writes through it too,
 * so focus lands on the verb that replaces it.
 */
export function useBookVerb(args: Omit<Parameters<ReturnType<typeof useBookWrite>>[0], "onSaved" | "onUndone">,
  focus: { saved?: "finish" | "start"; undone?: "finish" | "start"; back?: string }) {
  const write = useBookWrite();
  const { fail } = useUndo();
  const busy = useRef(false);
  async function run() {
    if (busy.current) return;
    busy.current = true;
    const failed = (label: string) => { busy.current = false; fail({ label, retry: () => void run() }); };
    try {
      const done = await write({
        ...args,
        onSaved: () => { if (focus.saved) refocus = focus.saved; },
        onUndone: () => {
          if (focus.undone) refocus = focus.undone;
          if (focus.back) comesBack(focus.back);
          busy.current = false;
        },
      });
      if ("refused" in done) failed(`Not saved: ${done.refused}.`);
    } catch {
      failed(args.status === "read" ? `Couldn't finish ${args.name}.` : `Couldn't start ${args.name}.`);
    }
  }
  return run;
}

/** The finished book's button goes with it: focus goes to what the same bar offers next (6.106). */
const FINISH_BAR: HandOnTo = { kind: "books-finish-bar", rest: [".actionbar .btn:not([aria-disabled])", "h1"] };
const FINISH_HEADER: HandOnTo = { kind: "books-finish-header", rest: [".headverbs .btn:not([aria-disabled])", "h1"] };

/** *✓ finished* / *Finished it*: the book in hand, finished today (Eastern, exact) in one tap (Q4). The bar and the
 * header each draw one, so each has its own kind. */
function FinishVerb({ book, label, where }: { book: BookRef & { status: "reading" | "listening" }; label: string; where: "bar" | "header" }) {
  const to = where === "bar" ? FINISH_BAR : FINISH_HEADER;
  const id = `${to.kind}:${book.id}`;
  const el = useHandOn<HTMLButtonElement>(id, to);
  useRefocus("finish", el);
  const run = useBookVerb(
    { bookId: book.id, status: "read", name: book.title, was: book.status, finish: initialFinish(null) },
    { back: id },
  );
  return (
    <button type="button" ref={el} className="btn sec" data-hand-on={to.kind}
      // The name holds the words shown, and the two places show different ones (6.86).
      aria-label={where === "header" ? `Finished it, ${book.title}` : `Finished ${book.title}`}
      onClick={() => void run()} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>
      <span className="verb-text">{label}</span>
    </button>
  );
}

/** *Start {title}* between books: the top of the plan, to Reading, with Undo. Named in full. A planned reread (task
 * 5.32) is Read, so the same write is 1.5's *Read again* and its toast says *Was read*. */
function StartVerb({ book }: { book: NextBook }) {
  const el = useRef<HTMLButtonElement>(null);
  useRefocus("start", el);
  const run = useBookVerb({ bookId: book.id, status: "reading", name: book.title, was: book.status }, { saved: "finish", undone: "start" });
  const label = `Start ${book.title}`;
  return (
    <button type="button" ref={el} className="btn" aria-label={label} title={label}
      onClick={() => void run()} onKeyDown={(e) => { if (e.repeat) e.preventDefault(); }}>
      <span className="verb-text">{label}</span>
    </button>
  );
}

/** The watch mark leaves with the last title in Now: focus goes to the page's heading (6.106). */
const WATCH_VERB: HandOnTo = { kind: "watch-verb", rest: ["h1"] };

/** *Mark S2 watched* on the watch dashboard. The bar and the header each draw one, so each has its own id. */
function WatchVerb({ mark, where, refresh }: { mark: WatchMark; where: "bar" | "header"; refresh: () => void }) {
  const undo = useUndo();
  const id = `${WATCH_VERB.kind}:${where}`;
  const el = useHandOn<HTMLButtonElement>(id, WATCH_VERB);
  // MarkButton holds the label it was pressed with through its confirmation, as comics' does.
  return (
    <MarkButton ref={el} idle={mark.verb} done={`✓ ${mark.verb.replace(/^Mark /, "")}`}
      onMark={() => markWatched(mark, returning(undo, id), refresh)} />
  );
}

/**
 * One owner of the verbs for a screen, read by two places: the page header from
 * 1024px (`HeaderVerbs`) and the bottom bar below it (`ThumbBar`). Both are in
 * the markup and CSS chooses (D-77), so the state, the batch sheet and the
 * mark's writes are kept once, here. A dashboard wraps its `main` and its bar
 * in one; the run detail does the same around its spine.
 */
export function VerbsProvider({ config, refresh = () => {}, children }: {
  config: BarConfig;
  /** Fetches the page again after a write lands or is undone: a dashboard's counts follow the mark. */
  refresh?: () => void;
  children: React.ReactNode;
}) {
  const undo = useUndo();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const open = (start: Sheet["start"]) => (e: React.MouseEvent<HTMLButtonElement>) =>
    setSheet({ start, opener: e.currentTarget });

  const live = config.kind === "comics" || config.kind === "run" ? config : null;
  const first = live?.upcoming[0];
  const verb = live ? markVerb(first, live.single) : null;

  async function onMark() {
    if (config.kind === "run") return config.onMark();
    if (config.kind !== "comics" || !first) return false;
    const name = issueName(first.label, config.single);
    return markPlacement({
      placementId: first.placement_id, completed: true,
      label: `${name} read`, detail: `${config.read + 1} of ${config.total} in ${config.title}`,
      onSaved: refresh, onUndone: refresh,
    }, undo);
  }

  function range(ids: number[], choice: object) {
    if (config.kind === "run") return config.onRange(ids, choice as RangeChoice);
    if (config.kind !== "comics") return Promise.reject(new Error("no run"));
    return markRangeRead({
      runId: config.runId, ids, choice, title: config.title, read: config.read, total: config.total,
      onChange: refresh,
    }, undo);
  }

  const slots: Api["slots"] = (where) => {
    // Books name the same two verbs differently in the header than on the bar (design 14.6).
    const header = where === "header";
    switch (config.kind) {
      case "comics":
      case "run":
        return {
          primary: <MarkButton idle={verb!.idle} done={verb!.done} onMark={onMark} disabled={!first} />,
          second: config.kind === "comics"
            ? (
              <button type="button" className="btn sec" aria-haspopup="dialog" onClick={open("batch")}>
                <span className="verb-text">+ batch</span>
              </button>
            )
            : (
              <button type="button" className="btn sec" aria-haspopup="dialog" onClick={open("through")}>
                <span className="verb-text">Mark through…</span>
              </button>
            ),
          third: config.kind === "comics"
            // A dashboard has no slot 3: search is in the phone's top bar, the rail and the sidebar (6.25, D-178).
            ? null
            // No prefetch: the add screen's queries wait for the tap (task 1.3c).
            : (
              <Link prefetch={false} href={`/comics/${encodeURIComponent(config.runId)}/add`} className="iconbtn" aria-label="Add issues" title="Add issues">
                <Icon name="plus" />
              </Link>
            ),
        };
      case "empty":
        return {
          primary: (
            <Link href={config.verb.href} className="btn" title={config.verb.label} aria-label={config.verb.label}>
              <span className="verb-text">{config.verb.label}</span>
            </Link>
          ),
          second: null,
          third: null,
        };
      case "books":
        if (config.book) {
          return {
            primary: <Waiting label={header ? "Log pages" : "Log progress"} reason={LOG_WAITS} />,
            second: <FinishVerb key={config.book.id} book={config.book} label={header ? "Finished it" : "✓ finished"} where={where} />,
            third: null,
          };
        }
        // Between books there is no second verb: nothing is in hand to finish (§14.6).
        return {
          primary: config.next
            ? <StartVerb book={config.next} />
            : (
              <Link href={BOOKS_NEXT_HREF} prefetch={false} className="btn" aria-label="Pick a book">
                <span className="verb-text">Pick a book</span>
              </Link>
            ),
          second: null,
          third: null,
        };
      case "watch": {
        // No prefetch: the add screen waits for the tap, as comics' does (task 1.3c).
        const add = (primary: boolean) => (
          <Link href="/watch/add" prefetch={false} className={primary ? "btn" : "btn sec"}>
            <span className="verb-text">+ Add</span>
          </Link>
        );
        const { mark, start } = config;
        if (mark) {
          return {
            primary: <WatchVerb mark={mark} where={where} refresh={refresh} />,
            second: add(false),
            third: null,
          };
        }
        return {
          primary: start
            ? (
              <Link href={start.href} prefetch={false} className="btn" aria-label={start.name} title={start.name}>
                <span className="verb-text">{start.label}</span>
              </Link>
            )
            : add(true),
          second: start ? add(false) : null,
          third: null,
        };
      }
    }
  };

  return (
    <VerbsContext.Provider value={{ slots }}>
      {children}
      {sheet && live && (
        <BatchSheet
          start={sheet.start}
          title={live.title}
          upcoming={live.upcoming}
          single={live.single}
          opener={sheet.opener}
          onClose={() => setSheet(null)}
          onNext={(ids) => range(ids, { mode: "today" })}
          onThrough={range}
        />
      )}
    </VerbsContext.Provider>
  );
}

/** `VerbsProvider` for a server-rendered dashboard: its data is the page's, so a mark refreshes the page. */
export function DashboardVerbs({ config, children }: { config: BarConfig; children: React.ReactNode }) {
  const router = useRouter();
  return <VerbsProvider config={config} refresh={() => router.refresh()}>{children}</VerbsProvider>;
}

/**
 * The page header's verbs from 1024px (STYLE_GUIDE §14.6): the same three slots
 * in the reverse order, primary last, so *+ batch · Mark #141 read* (no Search, 6.25).
 * Hidden below 1024px by CSS, where the bottom bar has them.
 */
export function HeaderVerbs() {
  const { primary, second, third } = useVerbs().slots("header");
  return <div className="headverbs">{third}{second}{primary}</div>;
}

/**
 * The thumb bar (task 1.8b): fixed at the bottom of every dashboard and the run
 * detail, 44px targets, the mark verb first. A dashboard shows it from phone to
 * tablet and the header takes over at 1024px; the run detail keeps it at every
 * width (D-25, D-33). `variant` is that difference for CSS.
 */
export function ThumbBar({ variant }: { variant: "dash" | "run" }) {
  const { primary, second, third } = useVerbs().slots("bar");
  return <div className={`actionbar thumb ${variant}`}>{primary}{second}{third}</div>;
}
