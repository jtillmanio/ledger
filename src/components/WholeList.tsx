"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { BookListAnswer, ListedBook } from "@/app/api/books/search/list/route";
import { ResCheck } from "@/components/ChoiceBar";
import Cover from "@/components/Cover";
import { ReleaseLine } from "@/components/ReleaseDate";
import type { Target } from "@/lib/book-add";
import { bookName, chosenOf, hadWords, selectable, type Chosen } from "@/lib/book-choice";
import { partText, placeParts } from "@/lib/format";
import type { ListKind } from "@/lib/hardcover";
import { releaseOf, type ReleaseValue } from "@/lib/release-date";
import { easternYear } from "@/lib/settings";

/** What a search offers to open: a series or an author, by Hardcover's id. */
export type Whole = { kind: ListKind; id: number; name: string };

export const wholeTitle = (kind: ListKind, name: string) => (kind === "series" ? name : `Everything by ${name}`);

const STATUS: Record<string, string> = {
  to_read: "To read", reading: "Reading", listening: "Listening", read: "Read", dnf: "Did not finish",
  unlisted: "Unlisted", parked: "Parked",
};

/** What you have of a listed book, in words: its copies, your status, *Coming out*. */
function have({ library }: ListedBook): string[] {
  if (!library) return [];
  const { owned, wanted, status, releasing } = library;
  const words = [
    owned.includes("physical") && "Owned on paper", owned.includes("audio") && "Audiobook owned",
    owned.includes("ebook") && "In Calibre", wanted.includes("physical") && "Wanted on paper",
    wanted.includes("audio") && "Audiobook wanted", status && (STATUS[status] ?? status), releasing && "Coming out",
  ].filter((w): w is string => Boolean(w));
  return words.length ? words : ["In your library"];
}

/**
 * A whole series, or everything by an author (task 5.55, TASK-287, D-250;
 * mockup `add`), opened from a search's offer. It asks Hardcover once, through
 * `POST /api/books/search/list`, on opening; after an add or its undo (`revision`)
 * it asks again quietly, which the server's cache answers. A series' main books
 * in order, then *Novellas and extras*; an author's by year. Each row has its
 * checkbox and says what you have. *Select all* checks the main books the
 * destination doesn't have, beside the count of them. With *Coming out* chosen each
 * row says its release date, yours once you chose one in the bar (task 5.57). Its heading takes focus on
 * opening. Loading, empty, rate-limited (the wait counted down, one retry), error
 * and not set up are each a `role="status"` line.
 */
export default function WholeList({ what, level, target, releases, chosen, full, revision, onBack, onToggle, onSelect, onUnselect }: {
  what: Whole;
  level: 2 | 3;
  target: Target;
  /** The release dates you chose, by key. */
  releases: Record<string, ReleaseValue>;
  /** The keys of everything checked. */
  chosen: ReadonlySet<string>;
  full: boolean;
  revision: number;
  onBack: () => void;
  onToggle: (book: Chosen, on: boolean) => void;
  onSelect: (books: Chosen[]) => void;
  onUnselect: (keys: string[]) => void;
}) {
  const H = level === 2 ? "h2" : "h3";
  const Sub = level === 2 ? "h3" : "h4";
  const uid = useId();
  const [state, setState] = useState<{ phase: "loading" } | { phase: "failed" } | { phase: "done"; answer: BookListAnswer }>(
    { phase: "loading" });
  const [left, setLeft] = useState(0);
  /** Bumped by a retry: the request is sent again. */
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const retried = useRef(false);

  function again() {
    setState({ phase: "loading" });
    setLeft(0);
    setAttempt((n) => n + 1);
  }

  useEffect(() => { heading.current?.focus(); }, []);

  // Once per opening, per retry and per add (`revision`); `what` never changes while this is mounted.
  useEffect(() => {
    const request = new AbortController();
    /** A list already drawn stays unless the new answer lists it. */
    const show = (next: typeof state) => setState((now) => (now.phase === "done" && now.answer.status === "ok"
      && !(next.phase === "done" && next.answer.status === "ok") ? now : next));
    void (async () => {
      try {
        const res = await fetch("/api/books/search/list", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ [what.kind]: what.id }), signal: request.signal,
        });
        if (!res.ok) throw new Error(String(res.status));
        const answer = await res.json() as BookListAnswer;
        if (request.signal.aborted) return;
        if (answer.status === "rate_limited") setLeft(answer.retryIn ?? 60);
        show({ phase: "done", answer });
      } catch {
        if (!request.signal.aborted) show({ phase: "failed" });
      }
    })();
    return () => request.abort();
  }, [what.kind, what.id, attempt, revision]);

  /** Hardcover's wait, counted down each second; at 0 the list is asked for once more. */
  const limited = state.phase === "done" && state.answer.status === "rate_limited" ? state.answer : null;
  useEffect(() => {
    if (!limited) return;
    const until = Date.now() + (limited.retryIn ?? 60) * 1000;
    const timer = setInterval(() => {
      const n = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setLeft(n);
      if (n > 0) return;
      clearInterval(timer);
      if (retried.current) return;
      retried.current = true;
      again();
    }, 1000);
    return () => clearInterval(timer);
  }, [limited]);

  const answer = state.phase === "done" ? state.answer : null;
  const books = answer?.status === "ok" ? answer.books : [];
  const extras = answer?.status === "ok" ? answer.extras : [];
  const { picks, had, unreleased } = selectable(books, target, easternYear());
  const keys = picks.map((b) => chosenOf(b).key);
  const all = keys.length > 0 && keys.every((k) => chosen.has(k));
  const none = keys.length === 0 || (full && !all);
  const count = books.length === 0 ? "" : [
    `${picks.length} of ${books.length}`, had > 0 && `${had} ${hadWords(target)}`, unreleased > 0 && `${unreleased} not out yet`,
  ].filter(Boolean).join(" · ");

  // The pressed button goes with its line: focus moves to the heading first. The countdown's own retry leaves it.
  const retry = (
    <button type="button" className="btn sec sm" onClick={() => { heading.current?.focus(); again(); }}>Try again</button>
  );
  let line: React.ReactNode = null;
  let tone = "";
  if (state.phase === "loading") {
    line = <><span className="spin" aria-hidden="true" />Asking Hardcover…</>;
  } else if (state.phase === "failed" || answer?.status === "error") {
    tone = "err";
    line = <><span className="x" aria-hidden="true">×</span><span>Hardcover didn&apos;t respond.</span>{retry}</>;
  } else if (answer?.status === "unconfigured") {
    tone = "err";
    line = <><span className="x" aria-hidden="true">×</span><span>Hardcover isn&apos;t set up.</span></>;
  } else if (answer?.status === "rate_limited") {
    tone = "wait";
    line = left > 0
      ? <><span aria-hidden="true">⏳</span><span>Hardcover is busy. Retrying in <b className="mono">{left}s</b>.</span></>
      : <span>Hardcover is busy. Try again later.</span>;
  } else if (books.length + extras.length === 0) {
    line = <span>Hardcover has nothing for this {what.kind}.</span>;
  }

  const row = (book: ListedBook) => {
    const picked = chosenOf(book);
    const id = `${uid}${book.hardcoverId}`;
    // Under the series' own heading a row says only its number; an author's says the series too (`placeParts`).
    const [place] = placeParts({ universe: null, series: book.series, series_position: book.position });
    const meta = [what.kind === "author" ? place && partText(place) : place?.position, book.year].filter(Boolean).join(" · ");
    const tags = have(book);
    return (
      <li key={book.hardcoverId} className="row res wl-row" aria-labelledby={id}>
        <ResCheck name={bookName(book.title, picked.author)} checked={chosen.has(picked.key)} full={full}
          onChange={(on) => onToggle(picked, on)} />
        <Cover url={book.coverUrl} pending={false} />
        <div className="rb">
          <span id={id}><span className="rt">{book.title}</span>{book.subtitle && <> <span className="rsub muted">{book.subtitle}</span></>}</span>
          {meta && <div className="rs">{meta}</div>}
          {tags.length > 0 && <div className="res-tags">{tags.map((t) => <span key={t} className="tag">{t}</span>)}</div>}
          {target.kind === "release" && (
            <ReleaseLine day={releaseOf(releases[picked.key], book.releaseDate) ?? releaseOf(undefined, book.releaseDate)} />
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="wl">
      <button type="button" className="btn sec sm wl-back" onClick={onBack}>‹ Results</button>
      <H ref={heading} tabIndex={-1} className="s wl-head">{wholeTitle(what.kind, answer?.name ?? what.name)}</H>
      <div role="status" aria-live="polite">
        {line && <div className={`statusline${tone ? ` ${tone}` : ""}`}>{line}</div>}
      </div>
      <div className="wl-tools" hidden={books.length === 0}>
        <button type="button" className="btn sec sm wl-all" aria-describedby={`${uid}count`} aria-disabled={none || undefined}
          onClick={() => { if (none) return; if (all) onUnselect(keys); else onSelect(picks.map(chosenOf)); }}>
          {all ? "Unselect all" : "Select all"}
        </button>
        <p role="status" id={`${uid}count`} className="small muted wl-count">{count}</p>
      </div>
      {state.phase === "loading" && (
        <div className="group results" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="row res">
              <span className="cv sk" /><div className="rb"><span className="sk l1" /><span className="sk l2" /></div>
            </div>
          ))}
        </div>
      )}
      {books.length > 0 && <ul className="group results" aria-label="Books">{books.map(row)}</ul>}
      {extras.length > 0 && (
        <>
          <Sub className="s">Novellas and extras<span className="more">{extras.length}</span></Sub>
          <ul className="group results" aria-label="Novellas and extras">{extras.map(row)}</ul>
        </>
      )}
      {answer?.status === "ok" && answer.more && (
        <p className="small muted">{what.kind === "series" ? "Only the first 200 are listed." : "Only the 100 most read are listed."}</p>
      )}
    </div>
  );
}
