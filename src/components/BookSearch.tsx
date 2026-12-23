"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useRef, useState } from "react";
import type { BookSearchAnswer } from "@/app/api/books/search/route";
import BookPlace from "@/components/BookPlace";
import { ResCheck } from "@/components/ChoiceBar";
import Cover, { Pending } from "@/components/Cover";
import NameFields, { type Name } from "@/components/NameFields";
import ReleaseDate, { dateFieldId, focusDate, ReleaseLine } from "@/components/ReleaseDate";
import type { LibraryHit } from "@/db/queries";
import type { Whole } from "@/components/WholeList";
import { addTo, type Target } from "@/lib/book-add";
import {
  authorList, bookName, chosenLibrary, chosenOf, renamed, type Chosen, type NamedBook, type TypedName,
} from "@/lib/book-choice";
import { Headphones } from "@/components/nav/Icons";
import { listenGlyph, placeTag, subParts } from "@/lib/format";
import { queueable } from "@/lib/status-tabs";
import type { HardcoverBook } from "@/lib/hardcover";
import { releaseOf, type ReleaseValue } from "@/lib/release-date";
import { useSearch } from "@/lib/use-search";

// Loaded on the first *Whole series* or *Everything by*, as the plan picker is: Add books opens on several
// pages, and none of them should carry the list until it opens (perf budget).
const WholeList = dynamic(() => import("@/components/WholeList"), {
  ssr: false, loading: () => <p className="small muted" role="status">Opening…</p>,
});

/** What a result's button says once its add is done, by result key. */
export type Outcome = "added" | "there";

/** A result tapped *Add to …*: a library book, or a Hardcover book. */
export type Pick = { kind: "library"; book: LibraryHit } | { kind: "hardcover"; book: NamedBook };

const shelfCount = (n: number) => `on ${n} ${n === 1 ? "shelf" : "shelves"}`;
const thousands = (words: number) => `${Math.round(words / 1000)}k`;
export const pickKey = (p: Pick) => (p.kind === "library" ? `lib:${p.book.id}` : `hc:${p.book.hardcoverId}`);

/**
 * Add books, *Search* (task 1.4c, 1.4f, 1.22; mockups `add`, `apistates`). It
 * searches as you type (`useSearch`: 3 characters and a 500 ms pause, or Enter
 * at once): your library first, then Hardcover, through
 * `POST /api/books/search`. Every result's primary button names where it goes
 * (*Add to Someday*), then the book, subtitle and all. Each row has one tag
 * saying where it came from, in text and in the row's name: a library book
 * where it sits (*Someday*, *Q1 2027*, *Unlisted · Calibre*), a Hardcover book
 * *Hardcover*. A Hardcover book's subtitle follows its title, muted. Loading,
 * rate-limited, not set up and error are each a `role="status"` line, once per
 * request; rate-limited counts Hardcover's wait down, holds the search, and
 * retries once at 0. *Add it by hand* always works, with the query carried
 * over as the title. *Queue to listen* (task 5.14) sits after *Year or quarter…* on
 * a result that is a book already: a library one (not while Listening or Parked),
 * or a Hardcover one once its add went through. It is a write of its own, with its
 * own toast, so it commits the add (one toast at a time, task 1.8b).
 * `initialQuery` pre-fills the field (an inbox note's text, task 1.4b) and
 * searches nothing until it is typed in or submitted. Every result has a
 * checkbox (task 5.55, TASK-287); the choice is Add books', so it outlives a
 * search. Above the results, *Whole series* and *Everything by* open a list
 * (`WholeList`) in place of them, the search and its results kept. A Hardcover
 * result not added yet has *Edit title or author* (task 5.56): the form takes the
 * buttons' place, and *Done* puts your name on the row, in its buttons and in the
 * add, with Hardcover's under it. A name that is a book you have is tagged *In your
 * library*. The names are Add books', so they outlive a search too.
 *
 * With *Coming out* chosen (task 5.57, D-252) a Hardcover result says its release date, or *No release date on
 * Hardcover*. A dated one is added with that date in one tap, and *Change date* opens its field. An add with no
 * date to send opens the field instead (Add books' `dating`), and is refused under it when pressed again. A library
 * result asks the same way, with no line: the search doesn't say whether Hardcover has a date for it.
 */
export default function BookSearch({
  level, target, outcomes, wheres, busy, onAdd, onPlan, onByHand, initialQuery = "", added = {}, onListen,
  chosen, full, revision, onCheck, onCheckAll, onUncheck, names = {}, onName,
  releases = {}, onRelease, dating = null, onDating,
}: {
  /** *Coming out*'s dates you chose (task 5.57), by result key; a result without one takes Hardcover's. */
  releases?: Record<string, ReleaseValue>;
  onRelease?: (key: string, value: ReleaseValue) => void;
  /** The result whose date field is open, and whether its add was refused for want of a date. */
  dating?: { key: string; refused: boolean } | null;
  /** *Change date*: opens a result's field, or closes it (null). */
  onDating?: (key: string | null) => void;
  /** The titles and authors you typed over Hardcover's (task 5.56), by Hardcover id. */
  names?: Record<number, TypedName>;
  /** *Done* on a result's name; absent, no result offers the edit. */
  onName?: (book: HardcoverBook, name: Name) => void;
  /** The keys of everything checked (task 5.55), whether another can be, and a count of adds since the sheet opened. */
  chosen: ReadonlySet<string>;
  full: boolean;
  revision: number;
  onCheck: (book: Chosen, on: boolean) => void;
  onCheckAll: (books: Chosen[]) => void;
  onUncheck: (keys: string[]) => void;
  /** The section heading level: 2 under the page's h1, 3 under the sheet's h2. */
  level: 2 | 3;
  initialQuery?: string;
  target: Target;
  outcomes: Record<string, Outcome>;
  /** Where a result was added when that wasn't `target` (its own *Year or quarter…*); read only once it has an outcome. */
  wheres: Record<string, Target>;
  /** The key of the result being added. */
  busy: string | null;
  onAdd: (pick: Pick) => void;
  /** *Year or quarter…* on a result (task 2.3): the plan picker for this book, its words as the sheet will add them. */
  onPlan: (pick: Pick, words: number | null, opener: HTMLElement) => void;
  onByHand: (title: string) => void;
  /** The book each added Hardcover result became, by result key: it can be queued once it exists (task 5.14). */
  added?: Record<string, string>;
  /** *Queue to listen* on a result with a book (task 5.14): a library result at once, a Hardcover one once added. */
  onListen?: (bookId: string, title: string) => void;
}) {
  const H = level === 2 ? "h2" : "h3";
  const uid = useId();
  const [left, setLeft] = useState(0);
  const retried = useRef(false);
  /** The next search is the countdown's own retry. */
  const auto = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const waiting = left > 0;
  /** The series or author open in place of the results (task 5.55). */
  const [whole, setWhole] = useState<Whole | null>(null);
  /** The offer that opened it, which focus goes back to. */
  const offer = useRef<HTMLElement | null>(null);
  /** The Hardcover result whose name is being edited (task 5.56), and the one whose button takes focus back. */
  const [naming, setNaming] = useState<number | null>(null);
  const named = useRef<number | null>(null);
  function closeName() {
    named.current = naming;
    setNaming(null);
  }

  function stopTimer() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  const search = useSearch<BookSearchAnswer>(async (query, signal) => {
    const res = await fetch("/api/books/search", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: query }), signal,
    });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json() as BookSearchAnswer;
  }, {
    initialQuery,
    hold: waiting,
    onSearch: () => {
      stopTimer();
      setLeft(0);
      setNaming(null);
      retried.current = auto.current;
      auto.current = false;
    },
    onAnswer: (answer, query) => {
      if (answer.status === "rate_limited") countDown(answer.retryIn ?? 60, query);
    },
  });
  const { q, state } = search;

  /** Hardcover's wait, counted down each second; at 0 the search is retried once. */
  function countDown(seconds: number, query: string) {
    const until = Date.now() + seconds * 1000;
    setLeft(seconds);
    timer.current = setInterval(() => {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(n);
      if (n > 0) return;
      stopTimer();
      if (retried.current) return;
      auto.current = true;
      search.run(query);
    }, 1000);
  }

  useEffect(() => stopTimer, []);
  useEffect(() => {
    if (whole || !offer.current) return;
    (offer.current.isConnected ? offer.current : input.current)?.focus();
    offer.current = null;
  }, [whole]);
  const answered = state.phase === "answered" ? state : null;
  // Enter on the query already out does nothing; on a newer one it searches at once.
  const busySearching = state.phase === "loading" && state.q === q.trim();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (waiting || busySearching) return;
    if (!search.submit()) input.current?.focus();
  }

  const byHand = (
    <button type="button" className="btn sec sm" onClick={() => onByHand(answered?.q ?? q.trim())}>Add it by hand</button>
  );
  const answer = answered?.answer;
  const library = answer?.library ?? [];
  const hardcover = answer?.hardcover ?? [];
  const offers: Whole[] = [
    ...(answer?.offers?.series ?? []).map((s) => ({ kind: "series" as const, ...s })),
    ...(answer?.offers?.authors ?? []).map((a) => ({ kind: "author" as const, ...a })),
  ];

  let line: React.ReactNode = null;
  let tone = "";
  if (state.phase === "loading") {
    line = <><span className="spin" aria-hidden="true" />Searching your library, then Hardcover…</>;
  } else if (answer?.status === "unconfigured") {
    tone = "err";
    line = (
      <>
        <span className="x" aria-hidden="true">×</span>
        <span>Hardcover isn&apos;t set up. Only your library was searched.</span>
        {byHand}
      </>
    );
  } else if (state.phase === "failed" || answer?.status === "error") {
    tone = "err";
    line = (
      <>
        <span className="x" aria-hidden="true">×</span>
        <span>{state.phase === "failed" ? "The search failed. Try again." : "Hardcover didn't respond."}</span>
        <button type="button" className="btn sec sm" onClick={() => search.run(state.phase === "failed" ? state.q : answered!.q)}>Try again</button>
        {byHand}
      </>
    );
  } else if (answer?.status === "rate_limited") {
    tone = "wait";
    line = waiting ? (
      <>
        <span aria-hidden="true">⏳</span>
        <span>Hardcover is busy. Retrying in <b className="mono">{left}s</b>.</span>
        {byHand}
      </>
    ) : (
      <><span>Hardcover is busy. Try again later.</span>{byHand}</>
    );
  } else if (answer?.status === "ok" && library.length + hardcover.length === 0) {
    line = <><span>Nothing in your library or on Hardcover for <b>{answered!.q}</b>.</span>{byHand}</>;
  }

  const row = (pick: Pick, i: number) => {
    const key = pickKey(pick);
    // The row is named by its title and its tag: where it came from is part of what it is.
    const id = `${uid}${pick.kind}${i}`;
    const done = outcomes[key];
    const { book } = pick;
    const lib = pick.kind === "library" ? pick.book : null;
    const hc = pick.kind === "hardcover" ? pick.book : null;
    const year = lib ? lib.published_year : hc!.year;
    const pages = lib ? lib.page_count : hc!.pages;
    // *author · universe · series #n* as every books row says it (`subParts`, task 2.2l, D-134), then its pages.
    // A library book's names link to their pages (task 5.9b); a Hardcover result has no universe and no ids, so
    // its names are text.
    const place = lib ?? { author: authorList(hc!.authors), universe: null, series: hc!.series, series_position: hc!.position };
    const parts = subParts(place);
    // Hardcover's subtitle belongs to Hardcover's title (task 5.56).
    const subtitle = hc && hc.hardcoverTitle === undefined ? hc.subtitle : null;
    const hardcovers = hc && (hc.hardcoverTitle ?? hc.hardcoverAuthor) !== undefined
      ? [hc.hardcoverTitle, hc.hardcoverAuthor].filter(Boolean).join(" · ") : null;
    const mine = hc ? names[hc.hardcoverId]?.mine ?? null : null;
    const editing = hc !== null && !done && naming === hc.hardcoverId;
    const label = addTo(done ? (wheres[key] ?? target) : target);
    // The words a plan total would gain: the stated count, else pages at your words per page (50 or more).
    const words = lib?.word_count ?? (pages && pages >= 50 && answer ? pages * answer.wordsPerPage : null);
    // The book this result is, once there is one: queueable (task 5.14).
    const bookId = lib ? (queueable(lib.status) ? lib.id : null) : added[key] ?? null;
    const says = done === "added" ? label.replace(/^Add/, "Added") : done === "there" ? "Already there"
      : busy === key ? "Adding…" : label;
    // Coming out's date (task 5.57): the field open here, or what the add will send.
    const coming = target.kind === "release";
    const theirs = hc?.releaseDate ?? null;
    const asking = coming && !done && dating?.key === key;
    const day = releaseOf(releases[key], theirs);
    const said = (asking ? undefined : day) ?? releaseOf(undefined, theirs);
    const canChange = coming && !done && onDating && (theirs !== null || (day !== undefined && !asking));
    const picked = lib ? chosenLibrary(lib.id, lib.title, lib.author) : chosenOf(hc!);
    return (
      <li key={key} className="row res" aria-labelledby={`${id}t ${id}g`}>
        <ResCheck name={bookName(picked.title, picked.author)} checked={chosen.has(picked.key)} full={full}
          onChange={(on) => onCheck(picked, on)} />
        <Cover url={lib ? lib.cover_url : hc!.coverUrl} pending={lib ? lib.pending : false} />
        <div className="rb">
          <span className="rh">
            {/* One run of text: the subtitle follows the title and wraps with it. */}
            <span id={`${id}t`}><span className="rt">{book.title}</span>{subtitle && <> <span className="rsub muted">{subtitle}</span></>}</span>
            {year && <span className="rm mono">{year}</span>}
          </span>
          {(parts.length > 0 || pages) && (
            <div className="rs res-place"><BookPlace parts={parts} />{pages ? `${parts.length > 0 ? " · " : ""}${pages} pages` : null}</div>
          )}
          {/* One tag a row, where it came from; the rest is plain text beside it. */}
          <div className="res-tags">
            <span className="tag" id={`${id}g`}>{lib ? placeTag(lib) : mine ? "In your library" : "Hardcover"}</span>
            {/* Beside the tag, not in it: the glyph is its own image, named (task 1.23). */}
            {lib && listenGlyph(lib.status, lib.listened) && <Headphones label={listenGlyph(lib.status, lib.listened)!} />}
            {lib && lib.shelves > 0 && <span className="small faint">{shelfCount(lib.shelves)}</span>}
            {hc?.pages && answer ? <span className="small faint">{`est ${thousands(hc.pages * answer.wordsPerPage)} words`}</span> : null}
            {lib?.pending && <Pending />}
          </div>
          {hardcovers && <div className="small muted res-theirs">On Hardcover: {hardcovers}</div>}
          {coming && (hc || said) && <ReleaseLine id={`${id}r`} day={said} />}
          {asking && onRelease && (
            <ReleaseDate id={key} of={book.title} describedBy={hc ? `${id}r` : undefined}
              value={releases[key] ?? { date: theirs ?? "", none: false }} error={dating.refused && day === undefined}
              onChange={(next) => onRelease(key, next)} />
          )}
          {!editing && (
          <div className="btnrow res-btns">
            {/* The name starts with what the button says, then whose button it is. */}
            <button type="button" className="btn sm res-add" aria-label={`${says}: ${book.title}${subtitle ? `: ${subtitle}` : ""}`}
              aria-disabled={done || busy !== null ? true : undefined} onClick={() => { if (!done && busy === null) onAdd(pick); }}>
              {done && <span aria-hidden="true">✓ </span>}{says}
            </button>
            {canChange && (
              <button type="button" className="btn sec sm res-date" aria-expanded={asking}
                aria-label={`Change date: ${book.title}`} aria-disabled={busy !== null ? true : undefined}
                onClick={() => {
                  if (busy !== null) return;
                  onDating(asking ? null : key);
                  if (!asking) focusDate(dateFieldId(key));
                }}>
                Change date
              </button>
            )}
            {/* The secondary route to a year or a quarter (task 2.3); the primary adds to the Add to chip. */}
            <button type="button" className="btn sec sm res-plan" aria-haspopup="dialog"
              aria-label={`Year or quarter…: ${book.title}${subtitle ? `: ${subtitle}` : ""}`}
              aria-disabled={done || busy !== null ? true : undefined}
              onClick={(e) => { if (!done && busy === null) onPlan(pick, words, e.currentTarget); }}>
              Year or quarter…
            </button>
            {onListen && bookId && (
              <button type="button" className="btn sec sm res-listen"
                aria-label={`Queue to listen: ${book.title}${subtitle ? `: ${subtitle}` : ""}`}
                onClick={() => onListen(bookId, book.title)}>
                Queue to listen
              </button>
            )}
            {hc && onName && !done && (
              <button type="button" className="btn sec sm res-name" aria-label={`Edit title or author: ${book.title}`}
                ref={(el) => {
                  if (!el || named.current !== hc.hardcoverId) return;
                  named.current = null;
                  el.focus();
                }}
                aria-disabled={busy !== null ? true : undefined} onClick={() => { if (busy === null) setNaming(hc.hardcoverId); }}>
                Edit title or author
              </button>
            )}
          </div>
          )}
        </div>
        {editing && (
          <NameFields name={{ title: hc.title, author: hc.authors[0] }} of={hc.title} save="Done" onCancel={closeName}
            onSave={(name) => { onName!(hc, name); closeName(); }} />
        )}
      </li>
    );
  };

  return (
    <>
    <div hidden={whole !== null}>
      <form className="isearch" role="search" onSubmit={submit}>
        <label htmlFor="book-q" className="add-label">Title or author</label>
        <div className="isearch-row">
          <input id="book-q" ref={input} type="search" className="txt" enterKeyHint="search" autoComplete="off"
            spellCheck={false} placeholder="the blade itself" value={q} onChange={(e) => search.change(e.target.value)} />
          <button type="submit" className="btn" aria-disabled={waiting || busySearching ? true : undefined}
            aria-describedby={waiting ? "book-search-wait" : undefined}>Search</button>
        </div>
      </form>
      <p className="small muted seg-note">Searches your library, then Hardcover.</p>
      <div role="status" aria-live="polite" id="book-search-wait">
        {line && <div className={`statusline${tone ? ` ${tone}` : ""}`}>{line}</div>}
      </div>

      {/* Said once, when a name you typed turns out to be a book you have (task 5.56, AC-2). */}
      <p className="sr-only" role="status">
        {hardcover.flatMap((b) => names[b.hardcoverId]?.mine ? [`${names[b.hardcoverId].title} is in your library.`] : []).join(" ")}
      </p>
      {state.phase === "loading" && (
        <div className="group results" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className="row res">
              <span className="cv sk" /><div className="rb"><span className="sk l1" /><span className="sk l2" /></div>
            </div>
          ))}
        </div>
      )}
      {offers.length > 0 && (
        <div className="res-offers">
          {offers.map((o) => (
            <button key={`${o.kind}${o.id}`} type="button" className="btn sec sm"
              onClick={(e) => { offer.current = e.currentTarget; setWhole(o); }}>
              {o.kind === "series" ? `Whole series: ${o.name}` : `Everything by ${o.name}`}
            </button>
          ))}
        </div>
      )}
      {library.length > 0 && (
        <>
          <H className="s">In your library<span className="more">{library.length}</span></H>
          <ul className="group results" aria-label="In your library">
            {library.map((book, i) => row({ kind: "library", book }, i))}
          </ul>
        </>
      )}
      {hardcover.length > 0 && (
        <>
          <H className="s">From Hardcover<span className="more">{`${hardcover.length} new`}</span></H>
          <ul className="group results" aria-label="From Hardcover">
            {hardcover.map((book, i) => row({ kind: "hardcover", book: renamed<NamedBook>(book, names[book.hardcoverId]) }, i))}
          </ul>
        </>
      )}
      {answer && library.length + hardcover.length > 0 && (
        <p className="small muted fallback">Not here? {byHand} Your search is used as the title.</p>
      )}
    </div>
    {whole && (
      <WholeList key={`${whole.kind}${whole.id}`} what={whole} level={level} target={target} releases={releases} chosen={chosen} full={full}
        revision={revision} onBack={() => setWhole(null)} onToggle={onCheck} onSelect={onCheckAll} onUnselect={onUncheck} />
    )}
    </>
  );
}
