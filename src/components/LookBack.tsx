"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LookBackAnswer } from "@/app/api/plan/look-back/route";
import { useUndo } from "@/components/Undo";
import { quarterName } from "@/lib/format";
import { foldedIn, listed, minutesADay, paceLine, writeFolded } from "@/lib/look-back";
import { kWords } from "@/lib/plan-rail";
import { quarterBefore } from "@/lib/quarter-close";

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;

async function savePace(minutesPerDay: number) {
  const res = await fetch("/api/settings", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ minutesPerDay }),
  });
  if (!res.ok) throw new Error(`settings PATCH ${res.status}`);
}

/**
 * *Look back before you plan* (task 5.62, TASK-303, F-65, D-253; mockup `plan`, frames lookback and lookback-none): how
 * the quarter before `period` went, first in its planning sheet. Read from `GET /api/plan/look-back` when the sheet opens
 * and again whenever `read` changes, the old figures standing meanwhile. Nothing is drawn when nothing was read.
 *
 * It is open until you fold it, and then stays folded for that quarter on this device (a cookie, as D-156). *Plan at 31
 * minutes a day* saves your reading pace, which every budget reads; the toast's Undo puts the old one back. *Keep 45*
 * changes no setting and folds the card. The figures are plain facts: never amber, never *behind*.
 */
export default function LookBack({ period, capacity, read, onPace }: {
  period: string;
  /** The words the planned quarter holds now, as the sheet's budget line says them. */
  capacity: number;
  /** Changes whenever the figures may have: they are read again. */
  read: string;
  /** Your pace was saved, or its Undo put it back. */
  onPace: () => void;
}) {
  const { push } = useUndo();
  const id = useId();
  const [back, setBack] = useState<LookBackAnswer | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Drawn in the browser only (the sheet waits for it), so the cookie can be read as it opens.
  const [open, setOpen] = useState(() => !foldedIn(document.cookie, period));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fold = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // The effect's own cleanup drops a late answer.
    let live = true;
    fetch(`/api/plan/look-back?period=${period}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("look back failed"))))
      .then((body: LookBackAnswer) => { if (live) setBack(body); })
      // Figures already drawn stand through a later read that fails.
      .catch(() => { if (live) setBack((b) => (b === null ? "failed" : b)); });
    return () => { live = false; };
  }, [period, read, attempt]);

  const last = quarterName(quarterBefore(period));
  if (back === "failed") {
    return (
      <div className="lb">
        <div className="ps-error">
          <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load how {last} went.</p>
          <button type="button" className="btn sec sm" onClick={() => { setBack(null); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      </div>
    );
  }
  if (back === null) {
    return (
      <div className="lb">
        <span className="sr-only" role="status">Loading how {last} went</span>
        <span className="sk lb-sk" aria-hidden="true" />
      </div>
    );
  }
  if (back.read.books === 0) return null;

  const { planned, ended, pace, holds, noCount, listened, noExactDay } = back;
  const [quarter, into] = [back.quarter.slice(5), period.slice(5)];
  const offers = pace !== null && pace.offer !== pace.setting;

  function show(next: boolean) {
    setOpen(next);
    writeFolded(period, !next);
  }

  async function choose(offer: number, setting: number) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await savePace(offer);
    } catch {
      setError(`Couldn’t save your pace. It’s still ${setting}.`);
      return;
    } finally {
      setBusy(false);
    }
    // Your setting as the card says it, until the figures are read again.
    setBack((b) => (b === null || b === "failed" || !b.pace ? b : { ...b, pace: { ...b.pace, setting: offer } }));
    // The two buttons go with the choice: focus stays in the card.
    fold.current?.focus();
    push({
      label: `Planning at ${minutesADay(offer)}`,
      undo: async () => {
        await savePace(setting);
        // Read again here too: an Undo that beats the first refresh never moves the capacity the card is read by.
        setAttempt((n) => n + 1);
        onPace();
      },
    });
    onPace();
  }

  return (
    <section className="lb" aria-labelledby={`${id}k`}>
      <h3 className="lb-k">
        <button ref={fold} id={`${id}k`} type="button" className="lb-fold" aria-expanded={open} aria-controls={`${id}b`} onClick={() => show(!open)}>
          {last}: {planned && `${planned.books} planned, `}{back.read.books} read{!ended && " so far"}
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </h3>
      <div id={`${id}b`} className="lb-back" hidden={!open}>
        <dl>
          {planned && <><dt>Planned</dt><dd>{books(planned.books)} · <span className="mono">{kWords(planned.words)}</span></dd></>}
          <dt>Read</dt>
          <dd>{books(back.read.books)}{back.read.words > 0 && <> · <span className="mono">{kWords(back.read.words)}</span></>}</dd>
          {/* The count its close recorded, not the books: moving one afterwards changes nothing (D-256). */}
          {back.carried !== null && back.carried > 0 && <><dt>Carried into {into}</dt><dd>{books(back.carried)}</dd></>}
          {back.decide.length > 0 && <><dt>Still to decide</dt><dd>{listed(back.decide)}</dd></>}
          {back.genres.length > 0 && <><dt>Genres read</dt><dd>{back.genres.map((g) => `${g.genre} ${g.books}`).join(" · ")}</dd></>}
        </dl>
        {!planned && (
          <p>What you planned for {quarter} wasn’t recorded, so only what you read is here. From {into} on, <i>Done planning</i> records it.</p>
        )}
        {noExactDay > 0 && (
          <p>{noExactDay} more {noExactDay === 1 ? "has no exact day, so it isn’t" : "have no exact day, so they aren’t"} counted here.</p>
        )}
        {pace && <p className="lb-pace">{paceLine(pace, ended)}</p>}
        {pace && noCount.length > 0 && (
          <p>{listed(noCount.map((b) => b.title))} {noCount.length === 1 ? "has no word count, so it isn’t" : "have no word count, so they aren’t"} in the pace.</p>
        )}
        {pace && listened > 0 && (
          <p>{listened} of the {back.read.books} {listened === 1 ? "was a listen, so it isn’t" : "were listens, so they aren’t"} in the pace.</p>
        )}
        {offers && holds && (<>
          <p>
            Plan at {pace.offer} changes your reading pace, so every budget follows: {into} holds{" "}
            {kWords(capacity + holds.offer - holds.now)} words, not {kWords(capacity)}.
          </p>
          <div className="lb-verbs">
            <button type="button" className="btn sec sm" aria-disabled={busy || undefined} onClick={() => void choose(pace.offer, pace.setting)}>
              Plan at {minutesADay(pace.offer)}
            </button>
            <button type="button" className="btn sec sm" onClick={() => { show(false); fold.current?.focus(); }}>Keep {pace.setting}</button>
          </div>
        </>)}
        {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      </div>
    </section>
  );
}
