"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import BookPlace from "@/components/BookPlace";
import { comesBack, HandOnButton, type HandOnTo } from "@/components/HandOn";
import QuarterPaceLine from "@/components/QuarterPaceLine";
import { PlanSheetButton } from "@/components/PlanSheet";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { bookHref } from "@/components/StatusBookRow";
import type { PeriodCapacity, PlanRow, QuarterPace, UnplannedBook } from "@/db/plan-queries";
import { quarterName, subParts } from "@/lib/format";
import { opensLabel, type Opens } from "@/lib/plan-open";
import { genreHue, kWords, quarterGroups } from "@/lib/plan-rail";

// Loaded on the first Move, as BookRowMenu loads it: the page carries none of the sheet until then.
const PlanPickerSheet = sheetCode(() => import("@/components/PlanPicker"));

/** How a count reads on a row: `~65k` when it rests on an estimate, *no count* when there is none. */
export function rowWords(row: Pick<PlanRow, "words" | "estimated">): string {
  return row.words === null ? "no count" : `${row.estimated ? "~" : ""}${kWords(row.words)}`;
}

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;

/** With no row left in the quarter, its heading takes focus (6.106). */
const MOVE: HandOnTo = { kind: "plan-move", rest: [".plan-open h2", "h1"] };

/** A quarter as the page draws it: `opensOn` is set while it is closed (task 5.34); the dashboard's figures carry none. */
type Quarter = PeriodCapacity & Partial<Opens>;
type Moving = { row: PlanRow; opener: HTMLButtonElement };

/**
 * The plan page's quarters under the rail (task 2.10, F-23; mockup `plan`): exactly one is open, listing
 * its books in `ordinal` order (D-37) with **Move** on each, which opens 2.3's picker for that book; the
 * other three are one summary row each, with their total, book count and room (an amber badge past
 * capacity, never red). Reordering inside a quarter stays on the Up next tab (1.9). The one empty state
 * the page has is `room`, the room left across the quarters ahead; no quarter draws one of its own.
 * A year accepted as a stretch year (task 2.7, `settled`) still says each quarter's overage, in grey.
 * Each quarter offers *Plan this quarter…*, and the room row *Suggest*, which open the planning sheet
 * (task 2.10b) there and at the quarter ahead with the most room. In the year you're in (`current`), the
 * quarter you're in comes first and the ones already over fold under *Earlier this year*, a closed
 * disclosure below the ones ahead (task 5.22); any other year is Q1–Q4. When the quarter you're in won't fit
 * its days left (`pace`, task 5.27), its amber line sits under that quarter, open or folded to its summary row.
 * A quarter not open yet (task 5.34, TASK-211, D-210) offers no *Plan this quarter…*: holding nothing it is one
 * grey row, *Q3 2027 · Opens 17 Jun*, with nothing to press; holding books planned before, it lists them as any
 * other, with *Opens …* where the button was.
 * The books in hand you didn't plan (`unplanned`, task 5.45b, D-224) come first in the quarter you're in, where they take
 * room: grey, tagged *Not planned*, with their words left. The row is a link to the book, with no **Move**: there is no
 * place to move it from. A picker that couldn't load (6.107) says so in the book's row, with *Retry*.
 */
export default function PlanQuarterRows({ quarters, rows, unplanned = [], focus, current = false, room, settled = false, suggest, pace = null }: {
  /** Each quarter's figures, and the day it opens while it is closed (task 5.34). */
  quarters: Quarter[];
  rows: PlanRow[];
  /** The books in hand with no plan row, in the order they are drawn, each in the quarter you're in. */
  unplanned?: UnplannedBook[];
  /** The quarter open at first, 1–4: in the year you're in, the quarter you're in. */
  focus: number;
  /** The year shown is the one you're in: the quarters before `focus` fold under *Earlier this year* (task 5.22). */
  current?: boolean;
  /** The empty state's line, or null when no quarter ahead is empty. */
  room: string | null;
  /** The year is accepted as a stretch year: an overage is a decision made, so its badge is grey, not amber. */
  settled?: boolean;
  /** The quarter *Suggest* opens the planning sheet at: the one ahead with the most room. */
  suggest: string | null;
  /** The quarter you're in won't fit its days left (task 5.27): its line, drawn under that quarter. Null otherwise. */
  pace?: QuarterPace | null;
}) {
  const overBadge = settled ? "bdg dn" : "bdg bl";
  const [open, setOpen] = useState(focus);
  const [moving, setMoving] = useState<Moving | null>(null);
  /** The *Move* whose picker couldn't load. Its line goes with the button: one drawn again is another. */
  const [failed, setFailed] = useState<Moving | null>(null);
  function move(next: Moving) {
    setFailed(null);
    setMoving(next);
  }
  const [earlierOpen, setEarlierOpen] = useState(false);
  const earlierId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const changed = useRef(false);

  // Opening a quarter replaces the button that was tapped: focus follows to the quarter it opened.
  useEffect(() => {
    if (changed.current) heading.current?.focus();
  }, [open]);

  const { ahead, earlier } = quarterGroups(quarters, focus, current);

  // The pace line goes under the quarter it is about (task 5.27), whichever way that quarter is drawn. Every quarter
  // has the same wrapper, so a line that comes or goes redraws none of the rows, and focus stays on them (6.106).
  const drawQuarter = (cap: Quarter) => {
    const paced = pace?.period === cap.period ? pace : null;
    return (
      <div key={cap.period} className={paced ? "plan-paced" : undefined}>
        {quarterBlock(cap)}
        {paced && <QuarterPaceLine pace={paced} />}
      </div>
    );
  };

  const quarterBlock = (cap: Quarter) => {
    const n = cap.quarter ?? 0;
    const over = cap.plannedWords - cap.capacity;
    const name = quarterName(cap.period);
    // A quarter not open yet (task 5.34, TASK-211): its opening day where *Plan this quarter…* would be.
    const opens = cap.opensOn ? `Opens ${opensLabel(cap.opensOn)}` : null;
    if (opens && cap.books === 0) {
      // Nothing in it and nothing can join it yet: one row with the day it opens, nothing to press.
      return (
        <div key={cap.period} className="plan-sum-row" data-closed="true">
          <p className="plan-sum plan-closed" data-period={cap.period}>
            <b>{name}</b>
            <span className="plan-opens">{opens}</span>
          </p>
        </div>
      );
    }
    const planThis = opens ? <span className="plan-opens plan-this-closed">{opens}</span> : (
      <PlanSheetButton target={cap.period} className="btn sec sm plan-this">
        Plan this quarter…<span className="sr-only"> ({name})</span>
      </PlanSheetButton>
    );
    if (n !== open) {
      return (
        <div key={cap.period} className="plan-sum-row">
          <button type="button" className="plan-sum" aria-expanded="false" data-period={cap.period}
            onClick={() => { changed.current = true; setOpen(n); }}>
            <b>{name}</b>
            <span className="mono">{kWords(cap.plannedWords)}</span>
            <span className="plan-count">{books(cap.books)}</span>
            {over > 0
              ? <span className={overBadge}>over {kWords(over)}</span>
              : <span className="bdg dn">{kWords(-over)} room</span>}
          </button>
          {planThis}
        </div>
      );
    }
    const mine = rows.filter((r) => r.period === cap.period);
    const hand = unplanned.filter((b) => b.period === cap.period);
    return (
      <div key={cap.period} className="plan-open" data-period={cap.period}>
        <div className="plan-open-head">
        <h2 ref={heading} tabIndex={-1}>
          {name} · <span className="mono">{kWords(cap.plannedWords)} of {kWords(cap.capacity)}</span>
          {over > 0 && <span className={overBadge}>over {kWords(over)}</span>}
        </h2>
        {planThis}
        </div>
        {hand.length + mine.length > 0 && (
          <ul className="plan-rows">
            {hand.map((b) => (
              <li key={b.id} className="plan-row hand" data-book={b.id}>
                <Link href={bookHref(b.id)} scroll={false} prefetch={false} className="plan-hand">
                  <span className="row-head">
                    <span className="row-title">{b.title}</span>{" "}
                    <span className="bdg dn plan-reread">Not planned</span>{" "}
                    <span className="row-meta mono rm" data-wc={b.estimated ? "estimated" : undefined}>
                      {rowWords(b)}{b.words !== null && " left"}
                    </span>
                  </span>{" "}
                  {b.author && <span className="row-sub">{b.author}</span>}
                </Link>
              </li>
            ))}
            {mine.map((r) => (
              <li key={r.id} className="plan-row" data-book={r.id} style={{ "--hue": `var(${genreHue(r.genres)})` } as React.CSSProperties}>
                <span className="rb">
                  <span className="row-head">
                    <span className="row-title">{r.title}</span>
                    {/* A planned reread of a Read book (task 5.26): grey, a fact about the row, never a state colour. */}
                    {r.reread && <span className="bdg dn plan-reread">Reread</span>}
                    <span className="row-meta mono rm" data-wc={r.estimated ? "estimated" : undefined}>{rowWords(r)}</span>
                  </span>
                  <span className="row-sub">
                    <BookPlace parts={subParts({
                      author: r.author, author_id: r.authorId, universe: r.universe, universe_id: r.universeId,
                      series: r.series, series_id: r.seriesId, series_position: r.seriesPosition,
                    })} />
                  </span>
                </span>
                <HandOnButton focusId={`${MOVE.kind}:${r.id}`} to={MOVE} className="btn sec sm plan-move" aria-label={`Move ${r.title}`}
                  onClick={(e) => move({ row: r, opener: e.currentTarget })}>Move</HandOnButton>
                {failed?.row.id === r.id && failed.opener.isConnected && (
                  <LoadFailed what="the plan picker" to={failed.opener} onRetry={() => move(failed)} />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };

  return (
    <section className="plan-quarters" aria-label="Quarters">
      {ahead.map(drawQuarter)}
      {earlier.length > 0 && (
        // The quarters of this year already over (task 5.22): one closed group under the ones ahead. Opening
        // it leaves focus on its button; opening a quarter inside moves focus to that quarter's heading.
        <div className="plan-earlier">
          <button type="button" className="plan-earlier-btn" aria-expanded={earlierOpen} aria-controls={earlierId}
            onClick={() => setEarlierOpen((o) => !o)}>
            Earlier this year<span className="plan-earlier-chev" aria-hidden="true" />
          </button>
          <div id={earlierId} className="plan-earlier-list" hidden={!earlierOpen}>
            {earlier.map(drawQuarter)}
          </div>
        </div>
      )}
      {room && (
        <div className="plan-room">
          <p className="plan-room-line">{room}</p>
          <p className="plan-room-sub">Suggest finds books for the quarter with the most room.</p>
          {suggest && <PlanSheetButton target={suggest} className="btn sec sm plan-suggest">Suggest</PlanSheetButton>}
        </div>
      )}
      {moving && (
        <PlanPickerSheet bookId={moving.row.id} title={moving.row.title} opener={moving.opener} onClose={() => setMoving(null)}
          onUndone={() => comesBack(`${MOVE.kind}:${moving.row.id}`)} onFail={() => { setFailed(moving); setMoving(null); }} />
      )}
    </section>
  );
}
