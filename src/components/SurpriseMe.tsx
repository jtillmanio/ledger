"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import BookPlace from "@/components/BookPlace";
import { bookInitials } from "@/components/Cover";
import CoverImage from "@/components/CoverImage";
import type { QuarterSurprise, SurpriseBook } from "@/db/plan-recipe-queries";
import { subParts } from "@/lib/format";
import { fitsRoom } from "@/lib/plan-draft";
import type { PlanFilterKey } from "@/lib/plan-filters";
import { kWords } from "@/lib/plan-rail";

/** The most draws one ask names as shown (the route's limit): the latest. */
const MAX_SHOWN = 200;

/** An open card. `answer` null: the first is on its way. The last answer stays, `busy`, while the next is asked for. */
type Card = {
  answer: QuarterSurprise | null;
  /** The filters it was asked with, as a sentence (*Horror and Paper*), "" with none: what it says is about those. */
  inWords: string;
  busy: boolean;
  /** The ask failed: its line. */
  failed: string | null;
  /** The book was planned, started or removed elsewhere since: it can't be put in, only passed. */
  refused: boolean;
};

const length = (b: SurpriseBook) => `${b.estimated ? "~" : ""}${kWords(b.words ?? 0)} words`;
const over = (a: { fitting: number }) => (a.fitting === 1
  ? "It’s the only book that fits, so here it is again." : "You’ve seen every book that fits, so it starts over.");

/**
 * Why nothing fits (task 5.64): the limit in the way, counted when there are several, then the room when no filter would
 * help. `inWords` is the filters in force as a sentence (*Horror and Paper*), "" with none; `name` the quarter, *Q1*.
 */
export function nothingFits(a: Extract<QuarterSurprise, { book: null }>, name: string, inWords: string): string {
  const makeRoom = ` Taking a book out of ${name} would make room.`;
  if (a.room <= 0) return `No room is left in ${name}.${makeRoom}`;
  const left = `the ${kWords(a.room)} left in ${name}`;
  const which = inWords ? `book that matches ${inWords}` : "book you could plan";
  const why = [
    { n: a.long, one: `is longer than ${left}`, many: ["is longer", "are longer"] },
    { n: a.unknown, one: "has no word count, so it can’t be measured against the room", many: ["has no word count", "have no word count"] },
    { n: a.waits, one: "waits for an earlier book in its series", many: ["waits for an earlier book in its series", "wait for an earlier book in their series"] },
  ].filter((w) => w.n > 0);
  if (why.length === 0) return inWords ? `Nothing on your list matches ${inWords}.` : "No book on your list is left to plan.";
  const parts = why.map((w) => `${w.n} ${w.many[w.n === 1 ? 0 : 1]}`);
  const line = why.length === 1
    ? `${why[0].n === 1 ? "The only" : "Every"} ${which} ${why[0].one}.`
    : `No ${which} fits ${left}: ${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}.`;
  return a.long > 0 && a.loosen.length === 0 && !a.clear ? line + makeRoom : line;
}

/** What an answer says aloud: the book and why it fits, or why nothing does. */
export function surpriseSaid(a: QuarterSurprise, name: string, inWords: string): string {
  if (a.book === null) return `Nothing fits. ${nothingFits(a, name, inWords)}`;
  const { title, author, why } = a.book;
  return `${a.startedOver ? `${over(a)} ` : ""}${title}${author ? ` by ${author}` : ""}. ${length(a.book)}, ${why.join(", ")}.`;
}

/**
 * *Surprise me*'s state on the open sheet (task 5.64, TASK-306, F-65, D-253): the card while it is open, and the books
 * drawn so far, which last until the sheet closes, so closing the card and opening it again repeats none. Nothing is
 * stored. A newer ask makes an older answer stale (`turn`).
 *
 * - `changed` draws again if the card is open now: the filters changed.
 * - `moved` is that the plan did, leaving `room`: it draws again when nothing had fitted, or the book shown (not yet
 *   put in, `placed`) fits no more; otherwise the card's figure follows.
 */
export function useSurprise({ period, name, filterQuery, filterWords, onSay, onGone }: {
  period: string;
  /** *Q1*. */
  name: string;
  /** The filters in force, as a query and as a sentence, read when a request goes out. */
  filterQuery: () => string;
  filterWords: () => string;
  /** The spoken line: an answer, or "" as an ask goes out and the card closes. */
  onSay: (line: string) => void;
  /** The card moved on from this book, or closed. */
  onGone: (book: SurpriseBook) => void;
}) {
  const [card, setCard] = useState<Card | null>(null);
  // As last set, for an answer that lands after the render that asked.
  const now = useRef<Card | null>(null);
  const turn = useRef(0);
  const shown = useRef<string[]>([]);
  const show = (next: Card | null) => { now.current = next; setCard(next); };
  const gone = () => { const book = now.current?.answer?.book; if (book) onGone(book); };

  async function ask() {
    const mine = ++turn.current;
    const inWords = filterWords();
    show({ answer: null, inWords, refused: false, ...now.current, busy: true, failed: null });
    onSay("");
    // Any whole number: the draw is as even as the seed is.
    const q = new URLSearchParams([["period", period], ["seed", String(Math.floor(Math.random() * 1_000_000_000))],
      ...shown.current.slice(-MAX_SHOWN).map((id): [string, string] => ["shown", id])]);
    try {
      const res = await fetch(`/api/plan/surprise?${q}${filterQuery()}`, { cache: "no-store" });
      const body = await res.json().catch(() => null) as (QuarterSurprise & { error?: string }) | null;
      if (turn.current !== mine) return;
      if (!res.ok || !body) {
        show({ ...now.current!, busy: false, failed: (res.status === 409 && body?.error) || "Couldn’t pick a book." });
        return;
      }
      gone();
      if (body.book) shown.current = [...shown.current, body.book.id];
      show({ answer: body, inWords, busy: false, failed: null, refused: false });
      onSay(surpriseSaid(body, name, inWords));
    } catch {
      if (turn.current === mine) show({ ...now.current!, busy: false, failed: "Couldn’t pick a book." });
    }
  }

  function close() {
    if (!now.current) return;
    turn.current++;
    gone();
    show(null);
    onSay("");
  }

  return {
    card,
    /** The book on the card, or null. */
    book: card?.answer?.book ?? null,
    start: () => { void ask(); },
    another: () => { if (now.current && !now.current.busy) void ask(); },
    close,
    changed: () => { if (now.current) void ask(); },
    moved: (room: number, placed: (id: string) => boolean) => {
      const c = now.current;
      if (!c || c.refused) return;
      const a = c.answer;
      if (c.busy || !a?.book) { void ask(); return; }
      if (placed(a.book.id)) return;
      if ((a.book.words ?? 0) > room) { void ask(); return; }
      show({ ...c, answer: { ...a, room, book: { ...a.book, why: [fitsRoom(room), ...a.book.why.slice(1)] } } });
    },
    /** Whether the card shows this book now, for a write that lands after the render that sent it. */
    shows: (id: string) => now.current?.answer?.book?.id === id,
    /** This book can't be put in any more; no matter if the card has another by now. */
    refuse: (id: string) => { if (now.current?.answer?.book?.id === id) show({ ...now.current, refused: true }); },
  };
}
export type SurpriseState = ReturnType<typeof useSurprise>;

/**
 * The card (task 5.64; mockup `plan`, frames `surprise` and `surprise-none`), under the sheet's row of controls: a book
 * with its cover, its line and why it fits, and *Put in Q1*, *Another* and *Close*; or why nothing fits, with each filter
 * worth taking off. *Put in* and its Undo are one button, so focus stays on it, and *Another* is the same button from one
 * book to the next. A control that goes with the redraw gives focus to *Another*, else to the card's heading.
 * The sheet's one spoken line says the pick (`surpriseSaid`): nothing here is live but the first load and a failure.
 */
export default function SurpriseMe({ s, name, words, placed, busy, error, onPut, onUndo, onTakeOff, onClose }: {
  s: SurpriseState & { card: Card };
  /** *Q1*. */
  name: string;
  /** Each filter in force, with its word. */
  words: readonly { key: PlanFilterKey; word: string }[];
  /** Where the book was put, as the sheet has it, or undefined. */
  placed: string | undefined;
  /** The sheet is writing. */
  busy: boolean;
  error: string | undefined;
  onPut: (book: SurpriseBook) => void;
  onUndo: (book: SurpriseBook) => void;
  /** Take a filter off; null, all of them. */
  onTakeOff: (key: PlanFilterKey | null) => void;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  /** A control pressed here may go with the redraw: focus is settled once it has. */
  const pressed = useRef(false);
  const { answer, failed, refused } = s.card;
  const loading = s.card.busy;
  useEffect(() => {
    if (!pressed.current || loading || busy) return;
    pressed.current = false;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    (root.current?.querySelector<HTMLElement>(".sup-another") ?? root.current?.querySelector<HTMLElement>("h3"))?.focus();
  }, [answer, failed, refused, loading, busy]);
  const press = (act: () => void) => () => { pressed.current = true; act(); };
  const wait = loading || busy || undefined;

  const close = <button type="button" className="btn sec sm" aria-disabled={busy || undefined} onClick={() => { if (!busy) onClose(); }}>Close</button>;
  const failure = failed && (
    <div className="ps-error">
      <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {failed}</p>
      <button type="button" className="btn sec sm" aria-disabled={wait} onClick={press(() => { if (!wait) s.start(); })}>Try again</button>
    </div>
  );
  const box = (body: ReactNode) => (
    <div ref={root} className="sup-card" role="region" aria-label="Surprise me" aria-busy={loading || undefined}>{body}</div>
  );

  if (!answer) {
    return box(<>
      {!failed && <div className="sup-pick"><span className="sk sup-sk-cover" aria-hidden="true" /><span className="sk sup-sk" aria-hidden="true" /></div>}
      {!failed && <span className="sr-only" role="status">Picking a book</span>}
      {failure}
      <div className="ps-acts">{close}</div>
    </>);
  }
  if (answer.book === null) {
    return box(<>
      <h3 className="sup-none" tabIndex={-1}>Nothing fits.</h3>
      <p className="sup-line">{nothingFits(answer, name, s.card.inWords)}</p>
      {failure}
      <div className="ps-acts">
        {words.filter((w) => answer.loosen.includes(w.key)).map((w) => (
          <button key={w.key} type="button" className="btn sec sm" aria-disabled={wait}
            onClick={press(() => { if (!wait) onTakeOff(w.key); })}>Take off {w.word}</button>
        ))}
        {answer.clear && (
          <button type="button" className="btn sec sm" aria-disabled={wait} onClick={press(() => { if (!wait) onTakeOff(null); })}>Clear the filters</button>
        )}
        {close}
      </div>
    </>);
  }

  const { book } = answer;
  const parts = subParts({
    author: book.author, author_id: book.authorId, universe: book.universe, universe_id: book.universeId,
    series: book.series, series_id: book.seriesId, series_position: book.seriesPosition,
  });
  const initials = bookInitials(book.title);
  return box(<>
    <p className="ps-k sup-k">How about this one</p>
    <div className="sup-pick">
      {book.coverUrl
        ? <CoverImage key={book.id} url={book.coverUrl} box="cv" placeholder="cv none" width={50} height={75}>{initials}</CoverImage>
        : <span className="cv none" aria-hidden="true">{initials}</span>}
      <div className="sup-body">
        <div className="ps-head">
          <h3 className="ps-title" tabIndex={-1}>{book.title}</h3>
          {book.unlisted && <span className="bdg dn ps-tag">Unlisted</span>}
          {book.reread && <span className="bdg dn ps-tag">Reread</span>}
        </div>
        {parts.length > 0 && <p className="ps-sub"><BookPlace parts={parts} /></p>}
        <p className="ps-why">{[length(book), ...book.why].join(" · ")}</p>
      </div>
    </div>
    {answer.startedOver && <p className="sup-line">{over(answer)}</p>}
    <div className="ps-acts">
      {placed && <span className="sup-in"><span aria-hidden="true">✓</span> In {name} ·</span>}
      {!refused && (
        <button key="put" type="button" className={placed ? "btn sec sm" : "btn sm"} aria-disabled={wait}
          onClick={press(() => { if (!wait) (placed ? onUndo : onPut)(book); })}>
          {placed
            ? <>Undo<span className="sr-only">: {book.title} back out of {name}</span></>
            : <>Put in {name}<span className="sr-only">: {book.title}</span></>}
        </button>
      )}
      <button key="another" type="button" className="btn sec sm sup-another" aria-disabled={wait}
        onClick={press(() => { if (!wait) s.another(); })}>Another</button>
      {close}
    </div>
    {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
    {failure}
  </>);
}
