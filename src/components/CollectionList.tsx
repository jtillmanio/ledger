"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authorHref, seriesHref } from "@/components/BookPlace";
import { RowCover, bookInitials } from "@/components/Cover";
import Menu from "@/components/Menu";
import { CopyRefused, OWNED_COPY, sendCopies, undoCopy } from "@/components/OwnedToggles";
import { bookHref } from "@/components/StatusBookRow";
import { useUndo } from "@/components/Undo";
import type { CollectionBook, CollectionSeries } from "@/db/collection-queries";
import type { CopyChange, CopyState, OwnedFormat } from "@/db/book-copy-writes";
import type { CollectionFormat } from "@/lib/collection";
import { releaseDay } from "@/lib/format";

type Copy = CollectionBook["copies"][number];
/** A copy this page changed and the server hasn't drawn yet: its new state, null once it is gone. */
type Override = { bookId: string; copy: Omit<Copy, "state">; state: CopyState | null };

const SHORT: Record<OwnedFormat, string> = { physical: OWNED_COPY.physical.short, audio: OWNED_COPY.audio.short };
const WANTED: Record<OwnedFormat, string> = { physical: "Wanted on paper", audio: "Wanted as an audiobook" };
/** What a series' count is out of: *3 of 5 on paper*; on *Both* either format counts, and it is *3 of 5*. */
const OUT_OF: Record<CollectionFormat, string> = { physical: " on paper", audio: " as audiobooks", both: "" };
/** *Want it*'s name, its words first (label in name), ends with the format on *Paper* or *Audiobook*: *Want it: Wind and Truth on paper*. */
const WANT_ON: Record<OwnedFormat, string> = { physical: "on paper", audio: "as an audiobook" };
const WANTS: Record<OwnedFormat, string> = { physical: "You want it on paper", audio: "You want the audiobook" };
const UNWANTED: Record<OwnedFormat, string> = { physical: "No longer wanted on paper", audio: "No longer wanted as an audiobook" };

/** A book's copies with this page's changes on them, in the server's order, a new one last. */
function copiesOf(book: CollectionBook, overrides: Map<number, Override>): Copy[] {
  const out: Copy[] = [];
  for (const c of book.copies) {
    const o = overrides.get(c.id);
    if (!o) out.push(c);
    else if (o.state) out.push({ ...c, state: o.state });
  }
  for (const o of overrides.values()) {
    if (o.bookId === book.id && o.state && !book.copies.some((c) => c.id === o.copy.id)) out.push({ ...o.copy, state: o.state });
  }
  return out;
}

/** A book's state from its copies: owned when any is, else wanted when any is, else a gap (the query's own rule). */
const stateOf = (copies: Copy[]): CopyState | null =>
  copies.some((c) => c.state === "own") ? "own" : copies.some((c) => c.state === "want") ? "want" : null;

/** What you own of a book, by format: *Paper · Audiobook: Jim Dale, Full cast*; an unnamed copy is the format alone. */
function ownedText(copies: Copy[]): string {
  return (["physical", "audio"] as const).flatMap((f) => {
    const mine = copies.filter((c) => c.format === f && c.state === "own");
    if (mine.length === 0) return [];
    const names = mine.flatMap((c) => (c.name ? [c.name] : []));
    return [names.length ? `${SHORT[f]}: ${names.join(", ")}` : SHORT[f]];
  }).join(" · ");
}

/** A copy without its state, as an override holds it. */
const bareOf = (c: Copy): Override["copy"] => ({ id: c.id, format: c.format, name: c.name });

const positionText = (n: number | null) => (n === null ? null : `#${Number(n)}`);

/** The author, as a text link inside the row's line (5.9b), and the series position when there is one. */
function Place({ book, position = true }: { book: CollectionBook; position?: boolean }) {
  const pos = position ? positionText(book.position) : null;
  return (
    <>
      {book.author && (book.author_id
        ? <Link className="plink" prefetch={false} href={authorHref(book.author_id)}>{book.author}</Link>
        : <span>{book.author}</span>)}
      {book.author && pos && " · "}
      {pos}
    </>
  );
}

const Title = ({ book }: { book: CollectionBook }) => (
  <span className="rh"><span className="rt"><Link href={bookHref(book.id)} scroll={false} prefetch={false}>{book.title}</Link></span></span>
);

/**
 * The Collection's list (task 5.54, TASK-284, D-249; mockup `collection`), one tab in one format, as `collection()`
 * answers it.
 *
 * *Want*: each wanted copy, under its series' name (a link to the series) and then *Not in a series*, with its format,
 * its name and, while the book isn't out, its release date. **Got it** makes the copy owned and the `⋯`'s *Remove*
 * (grey, never `--danger`) takes it off; either hides the row at once, focus moving to the same control on the next
 * row, and its toast's Undo brings it back.
 *
 * *Own*: each series with its count in words, *3 of 5 on paper* (never a meter: green is read, not owned), which is
 * the button that opens it in place to all its books in order; a book you lack is a gap with a dashed cover, *Want
 * it* (one tap on *Paper* or *Audiobook*, on *Both* a menu, *On paper · The audiobook*), and a wanted one has *Got
 * it* and *Remove* as on *Want*. A *Got it* counts at once. Then the books in no series you own.
 *
 * Every verb is one write to `/api/books/owned` (TASK-282), shown before it answers and put back if it fails (a
 * refusal says the route's words), and its toast's Undo sends back the change it answered. The page refreshes after
 * each, since *Got it* on a named copy can take away an unnamed one too (D-260); a refresh that changes what the
 * server draws drops this page's own changes.
 */
export default function CollectionList({ tab, format, series, loose, today }: {
  tab: CopyState; format: CollectionFormat; series: CollectionSeries[]; loose: CollectionBook[]; today: string;
}) {
  const router = useRouter();
  const { push, fail, notify } = useUndo();
  const fromServer = JSON.stringify([series, loose]);
  const [seen, setSeen] = useState(fromServer);
  const [overrides, setOverrides] = useState<Map<number, Override>>(() => new Map());
  if (fromServer !== seen) {
    setSeen(fromServer);
    setOverrides(new Map());
  }
  // The Eastern day as a moment, so a release date's year is said against this one (task 1.16).
  const now = new Date(`${today}T12:00:00Z`);

  // Which of *Own*'s series are open: kept here, so a write's re-render closes none.
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const base = useId();
  const toggle = (id: string) => setOpen((o) => { const n = new Set(o); if (!n.delete(id)) n.add(id); return n; });

  const set = (o: Override) => setOverrides((m) => new Map(m).set(o.copy.id, o));
  const drop = (id: number) => setOverrides((m) => { const n = new Map(m); n.delete(id); return n; });

  /**
   * The same kind of control on the next wanted row, else the one before, else the heading: never the body. Found
   * while the row is still drawn (it hides at once), and focused by what this answers, once the write has.
   */
  function handOffFocus(copyId: number, selector: string) {
    const all = [...document.querySelectorAll<HTMLButtonElement>(`.cp-row ${selector}`)];
    const at = all.findIndex((el) => el.closest<HTMLElement>(".cp-row")!.dataset.copy === String(copyId));
    const near = [...all.slice(at + 1), ...all.slice(0, Math.max(at, 0)).reverse()];
    return () => (near.find((el) => el.isConnected) ?? document.querySelector<HTMLElement>("h1"))?.focus();
  }

  /**
   * One write, shown first as `after`: the toast on success, with an Undo that puts `before` back; on failure the
   * copy as it was and the route's words, or *Couldn't save* with *Retry*.
   */
  async function write(book: CollectionBook, request: { method: "POST" | "PATCH"; body: unknown }, show: {
    after: (change: CopyChange) => Override; before: Override | null; pending?: Override; label: string; detail?: string;
    /** Called before the row changes; what it answers moves the focus once the write has saved. */
    focus?: () => () => void;
  }) {
    const focus = show.focus?.();
    if (show.pending) set(show.pending);
    try {
      const { change } = await sendCopies<{ change: CopyChange }>(request.method, request.body);
      focus?.();
      set(show.after(change));
      router.refresh();
      push({
        label: show.label, detail: show.detail,
        undo: async () => {
          await undoCopy(change);
          if (show.before) set(show.before);
          else drop(change.kind === "rename" ? change.copyId : change.copy.id);
          router.refresh();
        },
      });
    } catch (e) {
      if (show.pending) drop(show.pending.copy.id);
      if (e instanceof CopyRefused) {
        notify(e.message);
        router.refresh();
        return;
      }
      fail({ label: `Couldn't save ${book.title}.`, retry: () => void write(book, request, show) });
    }
  }

  /** Focus after a write that leaves the row in place on *Own*: the book's title, since its button went. */
  const focusBook = (bookId: string) => () => () =>
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`li[data-book="${CSS.escape(bookId)}"] .rt a`)?.focus());

  function got(book: CollectionBook, c: Copy) {
    const bare = bareOf(c);
    void write(book, { method: "PATCH", body: { copyId: c.id, got: true } }, {
      pending: { bookId: book.id, copy: bare, state: "own" },
      after: () => ({ bookId: book.id, copy: bare, state: "own" }),
      before: { bookId: book.id, copy: bare, state: "want" },
      label: `Got it: ${book.title}`, detail: OWNED_COPY[c.format].owned,
      focus: tab === "want" ? () => handOffFocus(c.id, ".cp-got") : focusBook(book.id),
    });
  }

  function remove(book: CollectionBook, c: Copy) {
    const bare = bareOf(c);
    void write(book, { method: "PATCH", body: { copyId: c.id, remove: true } }, {
      pending: { bookId: book.id, copy: bare, state: null },
      after: () => ({ bookId: book.id, copy: bare, state: null }),
      before: { bookId: book.id, copy: bare, state: "want" },
      label: `Removed: ${book.title}`, detail: UNWANTED[c.format],
      focus: tab === "want" ? () => handOffFocus(c.id, ".row-more-btn") : focusBook(book.id),
    });
  }

  function want(book: CollectionBook, f: OwnedFormat) {
    void write(book, { method: "POST", body: { bookId: book.id, format: f, name: null, state: "want" } }, {
      // The copy has no id until the route answers: the gap shows as wanted when it does.
      after: (change) => {
        const made = change.kind === "rename" ? null : change.copy;
        return { bookId: book.id, copy: { id: made?.id ?? -1, format: f, name: made?.name ?? null }, state: "want" };
      },
      before: null,
      label: WANTS[f], detail: book.title,
      focus: () => () => requestAnimationFrame(() => document.querySelector<HTMLElement>(`li[data-book="${CSS.escape(book.id)}"] .cp-got`)?.focus()),
    });
  }

  /** A wanted copy's verbs: *Got it*, named for the book (and the copy, when the book has two), and the `⋯`. */
  function verbs(book: CollectionBook, c: Copy, several: boolean) {
    const which = several ? `, ${SHORT[c.format].toLowerCase()}${c.name ? ` (${c.name})` : ""}` : "";
    return (
      <>
        <button type="button" className="btn sm cp-got" aria-label={`Got it: ${book.title}${which}`} onClick={() => got(book, c)}>
          Got it
        </button>
        <Menu label={`More for ${book.title}${which}`} className="row-more-btn" items={[{ label: "Remove", onSelect: () => remove(book, c) }]}>
          &#8943;
        </Menu>
      </>
    );
  }

  /** *Want*'s rows for one book: one per wanted copy. */
  function wantedRows(book: CollectionBook, position: boolean) {
    const wanted = copiesOf(book, overrides).filter((c) => c.state === "want");
    return wanted.map((c) => (
      <div key={c.id} className="row cp-row" data-copy={c.id}>
        <RowCover url={book.cover_url} text={bookInitials(book.title)} />
        <div className="rb">
          <Title book={book} />
          <div className="rs"><Place book={book} position={position} /></div>
          <div className="cp-tags">
            <span className="tag">{SHORT[c.format]}</span>
            {c.name && <span className="cp-nm">{c.name}</span>}
            {book.release_date && <span className="cp-out">Out {releaseDay(book.release_date, now)}</span>}
          </div>
        </div>
        {verbs(book, c, wanted.length > 1)}
      </div>
    ));
  }

  if (tab === "want") {
    const groups = [
      ...series.map((s) => ({ key: s.id, head: <Link className="plink cp-sname" prefetch={false} href={seriesHref(s.id)}>{s.name}</Link>, books: s.books, position: true })),
      ...(loose.length ? [{ key: "loose", head: <>Not in a series</>, books: loose, position: false }] : []),
    ];
    return (
      <div className="group cp-list">
        {groups.map((g) => {
          const rows = g.books.flatMap((b) => wantedRows(b, g.position));
          if (rows.length === 0) return null;
          return [
            <h2 key={`h-${g.key}`} className="ghead">{g.head} <span className="n mono">{rows.length}</span></h2>,
            ...rows,
          ];
        })}
      </div>
    );
  }

  return (
    <div className="group cp-list">
      {series.map((s, i) => ownSeries(s, `${base}-${i}`))}
      {loose.length > 0 && (
        <>
          <h2 className="ghead">Not in a series <span className="n mono">{loose.length}</span></h2>
          {loose.map((b) => (
            <div key={b.id} className="row">
              <RowCover url={b.cover_url} text={bookInitials(b.title)} />
              <div className="rb">
                <Title book={b} />
                <div className="rs"><Place book={b} position={false} />{b.author && " · "}{ownedText(copiesOf(b, overrides))}</div>
              </div>
            </div>
          ))}
        </>
      )}
    </div>
  );

  /** One series on *Own*: its name, its count as the button that opens it, and its books in order once open. */
  function ownSeries(s: CollectionSeries, id: string) {
    const isOpen = open.has(s.id);
    const shown = s.books.map((b) => {
      const copies = copiesOf(b, overrides);
      return { book: b, copies, state: stateOf(copies) };
    });
    // This page's *Got it*s count at once; the server's count is the rest.
    const owned = s.owned + shown.filter((x) => x.state === "own").length - s.books.filter((b) => b.state === "own").length;
    const words = OUT_OF[format];
    return (
      <div key={s.id} className="cp-series">
        <div className="cp-sh">
          <h2><Link className="plink cp-sname" prefetch={false} href={seriesHref(s.id)}>{s.name}</Link></h2>
          <button type="button" className="cp-op" aria-expanded={isOpen} aria-controls={isOpen ? id : undefined}
            aria-label={`${s.name}, ${owned} of ${s.total}${words}`} onClick={() => toggle(s.id)}>
            <span><span className="mono">{owned} of {s.total}</span>{words}</span>
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d={isOpen ? "m18 15-6-6-6 6" : "m6 9 6 6 6-6"} /></svg>
          </button>
        </div>
        {isOpen && (
          <ol id={id} className="cp-books" aria-label={`Books in ${s.name}`}>
            {shown.map(({ book, copies, state }) => {
              const pos = positionText(book.position);
              const lead = pos ? <><span className="mono">{pos}</span> · </> : null;
              if (state === "own") {
                return (
                  <li key={book.id} className="row" data-book={book.id}>
                    <RowCover url={book.cover_url} text={bookInitials(book.title)} />
                    <div className="rb"><Title book={book} /><div className="rs">{lead}{ownedText(copies)}</div></div>
                  </li>
                );
              }
              const wanted = copies.filter((c) => c.state === "want");
              return (
                <li key={book.id} className="row" data-gap="" data-book={book.id}>
                  <span className="cv rcv gap" aria-hidden="true" />
                  <div className="rb">
                    <Title book={book} />
                    <div className="rs">{lead}{state === "want" ? [...new Set(wanted.map((c) => WANTED[c.format]))].join(" · ") : "Not owned"}</div>
                  </div>
                  {state === "want" ? verbs(book, wanted[0], false) : format === "both" ? (
                    <Menu label={`Want it: ${book.title}`} className="btn sec sm cp-want" items={[
                      { label: "On paper", onSelect: () => want(book, "physical") },
                      { label: "The audiobook", onSelect: () => want(book, "audio") },
                    ]}>
                      Want it
                    </Menu>
                  ) : (
                    <button type="button" className="btn sec sm cp-want" aria-label={`Want it: ${book.title} ${WANT_ON[format]}`}
                      onClick={() => want(book, format)}>
                      Want it
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </div>
    );
  }
}
