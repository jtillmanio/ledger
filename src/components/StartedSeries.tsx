"use client";

import { useRef, useState } from "react";
import BookPlace from "@/components/BookPlace";
import EmptySlate from "@/components/EmptySlate";
import { useUndo } from "@/components/Undo";
import type { StartedGroup, StartedSeries } from "@/db/follow-queries";
import type { StartedReview } from "@/db/follow-writes";
import type { PlacePart } from "@/lib/format";
import { kWords } from "@/lib/plan-rail";
import { undoError } from "@/lib/undo-refusal";

/** The groups in page order, as `startedSeries` orders them, and their headings (task 5.37, D-218). */
export const STARTED_GROUP_NAMES: [StartedGroup, string][] = [
  ["this_year", "This year"], ["last_year", "Last year"], ["earlier", "Earlier"], ["no_date", "No date"],
];

/** Where *All caught up.*'s one action goes: Status → Up next, where On deck is listed. */
export const ON_DECK_HREF = "/books/status?tab=next";

const API = "/api/books/started";
const JSON_HEADERS = { "content-type": "application/json" };
const CHANGED = "Not saved: this series has changed since the list was read. Reload to see it.";
const FAILED = "Couldn't save that.";

/** The row's place line: its universe, then the series, each a link to its page (task 2.2j, 5.9b). */
export function startedParts(s: Pick<StartedSeries, "universe" | "universe_id" | "series_id" | "name">): PlacePart[] {
  const series: PlacePart = { kind: "series", id: s.series_id, name: s.name };
  return s.universe ? [{ kind: "universe", id: s.universe_id, name: s.universe }, series] : [series];
}

/** The next book's words as the plan sheet prints them: `~` when estimated (2.2b), *no count* when unknown. */
export const startedWords = (s: Pick<StartedSeries, "words" | "estimated">) =>
  s.words === null ? "no count" : `${s.estimated ? "~" : ""}${kWords(s.words)}`;

/**
 * The started-series review (task 5.37, 2 of 2; TASK-218, D-218, F-68; mockup `started`): every series you were
 * partway through, under *This year*, *Last year*, *Earlier* and *No date* (each an `h2` with its count), each row
 * its place line, *read 3 of 6* and its next book (title, words, a grey *Unlisted* tag), then two real buttons
 * named for the series:
 *
 * - **On deck** (`POST /api/books/started`, TASK-217): the next book to the end of On deck, the series followed
 *   `reading`. Toast *‹book› On deck*.
 * - **Skip**: nothing written but the review, grey, never red. Toast *Skipped ‹series›*.
 *
 * Each pushes its exact Undo onto the 1.2 stack (`DELETE` with what POST answered), which puts the row back where
 * it was. A decided row leaves at once, focus moving first to the next row's *On deck* (the one before when it was
 * the last), or to the page's heading when none is left; with none left, *All caught up.* A refused decision
 * (409: the series changed since the page was read) keeps the row and says so in a neutral line.
 */
export default function StartedSeriesReview({ series }: { series: StartedSeries[] }) {
  const { push } = useUndo();
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; text: string } | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const left = series.filter((s) => !gone.has(s.series_id));

  const leave = (id: string) => setGone((g) => new Set(g).add(id));
  const back = (id: string) => setGone((g) => { const n = new Set(g); n.delete(id); return n; });

  /** The next row's *On deck*, else the one before, else the heading: focus never falls to the body. */
  function handOffFocus(id: string) {
    const firsts = [...(list.current?.querySelectorAll<HTMLElement>("[data-started] .started-verbs button:first-child") ?? [])];
    const at = firsts.findIndex((b) => b.closest("[data-started]")?.getAttribute("data-started") === id);
    const next = at === -1 ? undefined : firsts[at + 1] ?? firsts[at - 1];
    (next ?? document.querySelector<HTMLElement>("main h1"))?.focus();
  }

  async function decide(s: StartedSeries, decision: "on_deck" | "skip") {
    if (busy) return;
    setBusy(s.series_id);
    setProblem(null);
    try {
      const res = await fetch(API, {
        method: "POST", headers: JSON_HEADERS,
        body: JSON.stringify({ seriesId: s.series_id, bookId: s.book_id, decision }),
      });
      if (!res.ok) {
        setProblem({ id: s.series_id, text: res.status === 409 ? CHANGED : FAILED });
        return;
      }
      const { undo } = await res.json() as { undo: StartedReview };
      handOffFocus(s.series_id);
      leave(s.series_id);
      push({
        label: decision === "on_deck" ? `${s.title} On deck` : `Skipped ${s.name}`,
        detail: decision === "on_deck" ? `${s.name} · now reading` : undefined,
        undo: async () => {
          const r = await fetch(API, { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo }) });
          if (!r.ok) throw await undoError(r);
          back(s.series_id);
        },
      });
    } catch {
      setProblem({ id: s.series_id, text: FAILED });
    } finally {
      setBusy(null);
    }
  }

  if (left.length === 0) {
    return (
      <EmptySlate title="All caught up." href={ON_DECK_HREF} label="See On deck">
        Every series you&apos;d started has its next book On deck or is skipped. A new one shows up here when you start one.
      </EmptySlate>
    );
  }
  return (
    <div ref={list} className="started-list">
      {STARTED_GROUP_NAMES.map(([group, heading]) => {
        const rows = left.filter((s) => s.group === group);
        if (rows.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`started-${group}`}>
            <h2 id={`started-${group}`} className="group-head">{heading} <span className="n mono">{rows.length}</span></h2>
            <ul className="group started-rows">
              {rows.map((s) => (
                <li key={s.series_id} className="row started-row" data-started={s.series_id}>
                  <div className="rb">
                    <span className="rh">
                      <span className="rt started-place"><BookPlace parts={startedParts(s)} /></span>
                      <span className="rm mono">read {s.read} of {s.total}</span>
                    </span>
                    <div className="rs started-next">
                      Next: <span className="started-next-t">{s.title}</span> ·{" "}
                      <span className="mono" data-wc={s.estimated ? "estimated" : undefined}>{startedWords(s)}</span>
                      {s.unlisted && <span className="bdg dn">Unlisted</span>}
                    </div>
                  </div>
                  <span className="started-verbs">
                    <button type="button" className="btn sm" aria-label={`On deck: ${s.name}`}
                      aria-disabled={busy === s.series_id || undefined} onClick={() => void decide(s, "on_deck")}>On deck</button>
                    <button type="button" className="btn sec sm" aria-label={`Skip: ${s.name}`}
                      aria-disabled={busy === s.series_id || undefined} onClick={() => void decide(s, "skip")}>Skip</button>
                  </span>
                  {problem?.id === s.series_id && <span className="rs started-problem" role="status">{problem.text}</span>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
