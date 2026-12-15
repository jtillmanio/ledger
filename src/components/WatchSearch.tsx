"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { WatchSearchAnswer, WatchSearchResult } from "@/app/api/watch/search/route";
import Cover from "@/components/Cover";
import type { Offer } from "@/db/franchise-writes";
import { useUndo } from "@/components/Undo";
import { franchiseWrite, undoFranchiseChange } from "@/lib/franchise-client";
import { FRANCHISES_API, franchiseHref } from "@/lib/franchises";
import { useSearch } from "@/lib/use-search";
import { statusBadge } from "@/lib/watch-badge";

/** What the search route answers: its rows, or TMDB's failure (the route's 429, 502 and 503 bodies). */
type Answer =
  | WatchSearchAnswer
  | { status: "rate_limited"; retryIn: number }
  | { status: "error"; reason: "failed" | "unconfigured" | "not_found" };

type Tracked = NonNullable<WatchSearchResult["tracked"]>;

/** A film's franchise offer after its add (task 8.5, TASK-194): *Create* or *Join* until it is taken, then what it did. */
type Offering = { titleId: string; offer: Offer; done: { franchiseId: string; name: string; joined: boolean } | null };

/** TMDB's example queries on the first run (roadmap 8.2): a show, a film with many same-named titles, a show. */
const EXAMPLES = ["Severance", "Dune", "The Bear"];

/** A poster is `${imageBase}${size}${posterPath}`: w185 is the smallest TMDB size that stays sharp at 2× in 40px. */
const POSTER_SIZE = "w185";

const rowName = (r: WatchSearchResult) => (r.year ? `${r.name} (${r.year})` : r.name);

/**
 * Add a film or a show, the *Search* (task 8.2, TASK-185; F-51; frames B25–B27; D-28, D-64, D-177). One box
 * searches films and shows together through `POST /api/watch/search` (`useSearch`: 3 characters and a 500 ms
 * pause, or Enter at once). Each result is a poster, title, year and kind, so same-named titles are told
 * apart; a title you track shows its status and **Open** (its sheet, task 8.4), not **Add**; a show carries *Watched through*, one
 * choice per season. **Add** writes through `POST /api/watch/titles` and its toast's **Undo** takes it back.
 *
 * Loading, rate-limited (a countdown, one retry at 0) and error are each a `role="status"` line, the error a
 * grey `×`. Watch has no freeform path (D-28), so an error and an empty result offer **Save to inbox**: the
 * query as a Watch note. `initialQuery` (an inbox note's text) fills the box and searches nothing until
 * submitted; `note` rides with the first add, which resolves it (D-64). `first` is /watch's first run: a
 * big box, with example queries.
 *
 * A film in a TMDB collection answers its add with an `offer` (task 8.5, TASK-194; D-231): a line under its row,
 * *Create* (the collection has no franchise: it is made with every film of the collection) or *Join* (it has one),
 * which `POST /api/watch/franchises { fromTitle }` takes. The line stays until it is taken or the add is undone, so
 * it is read at the reader's pace, which a toast's eight seconds are not. Taken, it reads *Created Dune* or
 * *Joined Dune* with a link to the page, and the toast's Undo puts the offer back. TMDB's busy answer or a failed
 * one writes nothing and keeps the offer, with a toast saying so.
 */
export default function WatchSearch({ initialQuery = "", note = null, first = false }: {
  initialQuery?: string;
  note?: number | null;
  first?: boolean;
}) {
  const { push, fail, notify } = useUndo();
  const uid = useId();
  const [left, setLeft] = useState(0);
  const retried = useRef(false);
  /** The next search is the countdown's own retry. */
  const auto = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const waiting = left > 0;

  /** *Watched through* chosen per result (0 is *none*), and what an add or its undo made of a row. */
  const [through, setThrough] = useState<Record<string, number>>({});
  const [tracked, setTracked] = useState<Record<string, Tracked | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  /** The franchise offers of the films just added, by result, and the one being taken. */
  const [offers, setOffers] = useState<Record<string, Offering>>({});
  const [taking, setTaking] = useState<string | null>(null);
  /** The note rides with the first add that resolves it; an undo reopens it, so the next add sends it again. */
  const noteSent = useRef(false);
  /** *Save to inbox*: the query kept, once it has been; or why it wasn't. */
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  function stopTimer() {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }

  const search = useSearch<Answer>(async (query, signal) => {
    const res = await fetch("/api/watch/search", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: query }), signal,
    });
    // TMDB's own failures answer as data; anything else (a 400, a dropped connection) is a failed request.
    if (res.ok || res.status === 429 || res.status === 502 || res.status === 503) return await res.json() as Answer;
    throw new Error(String(res.status));
  }, {
    initialQuery,
    hold: waiting,
    onSearch: () => {
      stopTimer();
      setLeft(0);
      retried.current = auto.current;
      auto.current = false;
      setSaved(null);
      setSaveFailed(false);
    },
    onAnswer: (answer, query) => {
      if (answer.status === "rate_limited") countDown(answer.retryIn, query);
    },
  });
  const { q, state } = search;

  /** TMDB's wait, counted down each second; at 0 Search works again, and the search is retried once. */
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

  const answered = state.phase === "answered" ? state : null;
  const answer = answered?.answer;
  // Enter on the query already out does nothing; on a newer one it searches at once.
  const busySearching = state.phase === "loading" && state.q === q.trim();
  /** The query a result or a failure belongs to: what *Save to inbox* keeps. */
  const kept = state.phase === "idle" ? q.trim() : state.q;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (waiting || busySearching) return;
    if (!search.submit()) input.current?.focus();
  }

  function tryExample(text: string) {
    search.change(text);
    search.run(text);
    input.current?.focus();
  }

  async function saveToInbox() {
    if (saving || !kept) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const res = await fetch("/api/inbox", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: kept, kind: "watch" }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setSaved(kept);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  async function add(r: WatchSearchResult) {
    if (busy) return;
    setBusy(r.id);
    const watchedThrough = r.kind === "tv" ? through[r.id] ?? 0 : 0;
    const sendNote = note !== null && !noteSent.current;
    try {
      const res = await fetch("/api/watch/titles", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: r.kind, tmdbId: r.tmdbId,
          ...(watchedThrough > 0 && { watchedThrough }),
          ...(sendNote && { note }),
        }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) {
        const label = res.status === 429 ? "TMDB is busy. Nothing was added; try again in a moment."
          : `Couldn't add ${r.name}. Nothing was added.`;
        fail({ label, retry: () => void add(r) });
        return;
      }
      if (body.note != null) noteSent.current = true;
      setTracked((t) => ({ ...t, [r.id]: { titleId: body.titleId, status: body.status ?? null } }));
      if (body.offer) setOffers((o) => ({ ...o, [r.id]: { titleId: body.titleId, offer: body.offer as Offer, done: null } }));
      push({
        label: `${body.name ?? r.name} added`,
        detail: watchedThrough > 0 ? `Watched through S${watchedThrough}` : undefined,
        undo: async () => {
          const back = await fetch("/api/watch/titles", {
            method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ change: body.change }),
          });
          if (!back.ok) throw new Error((await back.json().catch(() => null))?.error ?? "Couldn't undo");
          if (body.note != null) noteSent.current = false;
          setTracked((t) => ({ ...t, [r.id]: null }));
          setOffers((o) => { const { [r.id]: _gone, ...rest } = o; void _gone; return rest; });
        },
      });
    } catch {
      fail({ label: `Couldn't add ${r.name}. Nothing was added.`, retry: () => void add(r) });
    } finally {
      setBusy(null);
    }
  }

  /** *Create* or *Join*: the franchise write of an add's offer. TMDB's busy or failed answer writes nothing. */
  async function accept(r: WatchSearchResult) {
    const one = offers[r.id];
    if (!one || one.done || taking) return;
    setTaking(r.id);
    try {
      const res = await franchiseWrite(FRANCHISES_API, "POST", { fromTitle: one.titleId });
      if (!res.ok) {
        notify(res.status === 429 ? "TMDB is busy. No franchise was made; try again in a moment." : `Couldn't ${one.offer.kind} the ${one.offer.name} franchise: ${res.error ?? "nothing changed"}.`);
        return;
      }
      const { franchiseId, name, joined, change } = res.body as { franchiseId: string; name: string; joined: boolean; change: unknown };
      setOffers((o) => ({ ...o, [r.id]: { ...one, done: { franchiseId, name, joined } } }));
      push({
        label: `${joined ? "Joined" : "Created"} ${name}`,
        undo: async () => {
          await undoFranchiseChange(change);
          setOffers((o) => ({ ...o, [r.id]: { ...one, done: null } }));
        },
      });
    } catch {
      fail({ label: `Couldn't ${one.offer.kind} the ${one.offer.name} franchise. Nothing changed.`, retry: () => void accept(r) });
    } finally {
      setTaking(null);
    }
  }

  const results = answer?.status === "ok" ? answer.results : [];
  const keepSlate = (why: string) => (
    <div className="slate keep">
      <h2 className="s">Keep it for later</h2>
      {saved !== null ? (
        <p role="status">Saved to your Inbox. <Link href="/inbox">Open Inbox</Link></p>
      ) : (
        <>
          <p>{why} Watch has no add-by-hand: TMDB lists nearly everything.</p>
          {saveFailed && <p className="neutral-error">Couldn&rsquo;t save it. Try again.</p>}
          <button type="button" className="btn" aria-disabled={saving ? true : undefined} onClick={() => void saveToInbox()}>
            Save to inbox
          </button>
        </>
      )}
    </div>
  );

  let line: React.ReactNode = null;
  let tone = "";
  let slate: React.ReactNode = null;
  if (state.phase === "loading") {
    line = <><span className="spin" aria-hidden="true" />Searching films and shows…</>;
  } else if (state.phase === "failed" || (answer?.status === "error" && answer.reason !== "not_found")) {
    const unconfigured = answer?.status === "error" && answer.reason === "unconfigured";
    tone = "err";
    line = (
      <>
        <span className="x" aria-hidden="true">×</span>
        <span>
          {unconfigured ? "TMDB isn’t set up. Nothing was added." : "TMDB didn’t answer. Nothing was added."}
          {!unconfigured && <> <span className="muted">It may be busy; a minute usually does it.</span></>}
        </span>
        {!unconfigured && (
          <button type="button" className="btn sec sm" onClick={() => search.run(kept)}>Try again</button>
        )}
      </>
    );
    slate = keepSlate("Save the search as an Inbox note, then add it here when TMDB is back.");
  } else if (answer?.status === "rate_limited") {
    tone = "wait";
    line = waiting
      ? <><span aria-hidden="true">⏳</span><span>TMDB is busy. Retrying in <b className="mono">{left}s</b>.</span></>
      : <span>TMDB is busy. Try again later.</span>;
    slate = keepSlate("Save the search as an Inbox note and add it here later.");
  } else if (answer?.status === "ok" && results.length === 0) {
    line = <span>Nothing on TMDB for <b>{answered!.q}</b>.</span>;
    slate = keepSlate("Save the search as an Inbox note and come back to it.");
  } else if (answer?.status === "ok") {
    line = <span>Films and shows together. {results.length} found.</span>;
  }

  return (
    <>
      <form className={`isearch${first ? " first" : ""}`} role="search" onSubmit={submit}>
        <label htmlFor={`${uid}q`} className="add-label">{first ? "Find a film or a show" : "Film or show"}</label>
        <div className="isearch-row">
          <input id={`${uid}q`} ref={input} type="search" className="txt" enterKeyHint="search" autoComplete="off"
            spellCheck={false} placeholder="dune" value={q} onChange={(e) => search.change(e.target.value)} />
          <button type="submit" className="btn" aria-disabled={waiting || busySearching ? true : undefined}
            aria-describedby={waiting ? `${uid}w` : undefined}>Search</button>
        </div>
      </form>
      <p className="small muted seg-note">
        {first
          ? "Searches films and shows together after three letters. Add what you mean to watch; mark what you have seen with Watched through."
          : "Searches films and shows together, after three letters."}
      </p>
      {first && state.phase === "idle" && (
        <div className="wex" role="group" aria-label="Example searches">
          <span className="small muted">Try</span>
          {EXAMPLES.map((e) => (
            <button key={e} type="button" className="btn sec sm" onClick={() => tryExample(e)}>{e}</button>
          ))}
        </div>
      )}
      <div role="status" aria-live="polite" id={`${uid}w`}>
        {line && <div className={`statusline wline${tone ? ` ${tone}` : ""}`}>{line}</div>}
      </div>

      {state.phase === "loading" && (
        <div className="group results" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="row res wres">
              <span className="cv sk" /><div className="rb"><span className="sk l1" /><span className="sk l2" /></div>
            </div>
          ))}
        </div>
      )}
      {results.length > 0 && answer?.status === "ok" && (
        <ul className="group results" aria-label="Films and shows">
          {results.map((r, i) => {
            const id = `${uid}r${i}`;
            const here = r.id in tracked ? tracked[r.id] : r.tracked;
            const kind = r.kind === "movie" ? "Film" : r.seasons ? `Show · ${r.seasons} ${r.seasons === 1 ? "season" : "seasons"}` : "Show";
            const badge = here ? statusBadge(here.status) : null;
            const chosen = through[r.id] ?? 0;
            return (
              <li key={r.id} className="row res wres" aria-labelledby={`${id}n ${id}k ${id}y`}>
                <Cover url={r.posterPath ? `${answer.imageBase}${POSTER_SIZE}${r.posterPath}` : null} pending={false} />
                <div className="rb">
                  <span className="rh"><span className="rt" id={`${id}n`}>{r.name}</span></span>
                  {/* Kind, then year, so same-named titles read apart on one line: *Film · 1984*, *Show · 3 seasons · 2022*. */}
                  <span className="wkind">
                    <span id={`${id}k`}>{kind}</span>
                    {r.year && <> · <span className="mono" id={`${id}y`}>{r.year}</span></>}
                  </span>
                  {r.genres.length > 0 && (
                    <div className="res-tags">{r.genres.slice(0, 2).map((g) => <span key={g} className="tag">{g}</span>)}</div>
                  )}
                  {!here && r.kind === "tv" && r.seasons && (
                    <div className="wthru" role="group" aria-label={`Watched through, ${rowName(r)}`}>
                      <span className="wthru-l" aria-hidden="true">Watched through</span>
                      <span className="seg">
                        {Array.from({ length: r.seasons + 1 }, (_, n) => (
                          <button key={n} type="button" aria-pressed={chosen === n}
                            onClick={() => setThrough((t) => ({ ...t, [r.id]: n }))}>
                            {n === 0 ? "none" : `S${n}`}
                          </button>
                        ))}
                      </span>
                    </div>
                  )}
                  {offers[r.id] && (() => {
                    const { offer, done } = offers[r.id];
                    const create = offer.kind === "create";
                    return (
                      <div className="wfr" role="group" aria-label={`Franchise, ${rowName(r)}`} data-offer={done ? "taken" : offer.kind}>
                        {done ? (
                          <p role="status" className="wfr-text">
                            <span aria-hidden="true">✓</span> {done.joined ? "Joined" : "Created"} <b>{done.name}</b>.{" "}
                            <Link href={franchiseHref(done.franchiseId)} prefetch={false}>Open it</Link>
                          </p>
                        ) : (
                          <>
                            <p className="wfr-text">
                              {create
                                ? <>Part of the <b>{offer.name}</b> collection. Make it a franchise with every film in it?</>
                                : <>Part of your <b>{offer.name}</b> franchise. Add this film to it?</>}
                            </p>
                            <button type="button" className="btn sec sm" aria-label={`${create ? "Create" : "Join"} the ${offer.name} franchise`}
                              aria-disabled={taking !== null ? true : undefined} onClick={() => void accept(r)}>
                              {taking === r.id ? (create ? "Creating…" : "Joining…") : create ? "Create" : "Join"}
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="wact">
                  {here && badge ? (
                    <>
                      <span className={`bdg ${badge.tone}`}>{badge.glyph && <span aria-hidden="true">{badge.glyph}</span>}{badge.text}</span>
                      {/* The title's sheet (task 8.4, TASK-191): over this screen, a full page on a direct load. */}
                      <Link className="btn sec sm res-add" href={`/watch/title/${here.titleId}`} aria-label={`Open ${rowName(r)}`}>Open</Link>
                    </>
                  ) : (
                    <button type="button" className="btn sm res-add" aria-label={`Add ${rowName(r)}`}
                      aria-disabled={busy !== null ? true : undefined} onClick={() => void add(r)}>Add</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {slate}
    </>
  );
}
