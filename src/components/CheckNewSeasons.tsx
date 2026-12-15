"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useUndo } from "@/components/Undo";
import {
  checkedWords, foundWords, nothingNew, SEASONS_BULK_LIMIT, seasonsFailureWords, type FoundShow,
} from "@/lib/watch-seasons";

/**
 * Check for new seasons (task 8.9, TASK-203; F-54; D-74, MR-Q8, MR-Q22; frames B7, B8, B15): a grey line with the
 * date of the last check and a real button, on the watch dashboard, the status screen's *Waiting for a new season*
 * and a running show's sheet. Everything drawn is stored (`titles.fetched_at`); TMDB is asked only on the press
 * (`POST /api/watch/seasons`), never when a page renders (ui.md).
 *
 * Pending says so (*Checking TMDB…*, `aria-busy`); done names what it found in the toast (B8: *Severance season 3 is
 * out.*, the `aria-live` region, no Undo: a check has nothing to take back), or says *No new seasons.*; an error says
 * what went wrong and keeps the old date, because nothing was written. TMDB's rate stops a run part way
 * (`remaining`, `retryIn`): the rest is sent again after the wait.
 */

type Answer = {
  ok?: boolean; status?: string; reason?: string; retryIn?: number;
  total: number; checked: number; found: FoundShow[]; failed: { titleId: string; reason: string }[]; remaining: string[];
};

/** `titleIds` narrows the press to those shows (the sheet's one); without them it asks for every running show. */
export default function CheckNewSeasons({ shows, checkedAt, now, titleIds, label = "Check now", variant = "line", name }: {
  shows: number;
  checkedAt: string | null;
  now: string;
  titleIds?: string[];
  /** The button's words: *Check now* under the status screen's group and on the sheet, *Check for new seasons* on the dashboard. */
  label?: "Check now" | "Check for new seasons";
  /** `line` is the grey line alone; `row` is the sheet's *New seasons* row in *Your record*. */
  variant?: "line" | "row";
  name?: string;
}) {
  const router = useRouter();
  const { notify } = useUndo();
  const [fresh, setFresh] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const held = useRef(false);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  // The newer of what the page read and what this press stamped.
  const at = fresh && (!checkedAt || Date.parse(fresh) >= Date.parse(checkedAt)) ? fresh : checkedAt;
  const date = checkedWords(at, new Date(fresh && at === fresh ? fresh : now));
  const accessible = label === "Check now" ? `Check now for new seasons${name ? `, ${name}` : ""}` : undefined;

  async function post(body: unknown): Promise<{ res: Response; json: Answer | null }> {
    const res = await fetch("/api/watch/seasons", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    });
    return { res, json: (await res.json().catch(() => null)) as Answer | null };
  }

  async function check() {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    setProblem(null);
    setWords(null);
    const found: FoundShow[] = [];
    let checked = 0;
    let failed = 0;
    let total = 0;
    // null: every running show; otherwise the shows still to ask, 50 to a request.
    let queue: string[] | null = titleIds ?? null;
    try {
      for (;;) {
        const { res, json } = await post(queue === null ? {} : { titleIds: queue.slice(0, SEASONS_BULK_LIMIT) });
        if (!res.ok || !json?.ok) {
          setProblem(seasonsFailureWords(res.status, json?.retryIn));
          return;
        }
        found.push(...json.found);
        checked += json.checked;
        failed += json.failed.length;
        total = Math.max(total, json.total);
        const next = [...json.remaining, ...(queue ? queue.slice(SEASONS_BULK_LIMIT) : [])];
        if (!next.length || gone.current) break;
        if (json.remaining.length) {
          // TMDB's rate stopped the run: wait it out, then send what was left.
          const wait = Math.max(1, json.retryIn ?? 1);
          setWords(`TMDB asked us to wait; going on in ${wait} s.`);
          await new Promise((r) => setTimeout(r, wait * 1000));
        }
        queue = next;
      }

      if (checked === 0 && failed > 0) {
        // Every read failed: nothing was written, so the old date stays.
        setProblem(seasonsFailureWords(502));
        return;
      }
      if (failed === 0 && checked > 0) setFresh(new Date().toISOString());
      const said = foundWords(found);
      if (said) notify(said.label, said.detail);
      const stuck = failed > 0 ? `${failed} couldn't be checked.` : "";
      setWords([said ? "" : nothingNew(total), stuck].filter(Boolean).join(" ") || null);
    } catch {
      setProblem("Couldn't reach the Ledger. Try again.");
    } finally {
      held.current = false;
      setBusy(false);
      // What was saved is on the page: the shows under Watching, the counts, the date.
      if (checked > 0 && !gone.current) router.refresh();
    }
  }

  if (shows === 0 && !titleIds) return null;

  const button = (
    <button type="button" className="btn sec sm seasons-check-btn" aria-label={accessible}
      aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={() => void check()}>
      {label}
    </button>
  );
  const msg = <p className="small seasons-msg" role="status">{busy ? (words ?? "Checking TMDB…") : (problem ?? words)}</p>;

  if (variant === "row") {
    return (
      <div className="frow detail-seasons">
        <span className="k">New seasons</span>
        <div className="where-body">
          <p className="seasons-line">{date} · {button}</p>
          {msg}
        </div>
      </div>
    );
  }
  return (
    <div className="seasons-check">
      <p className="seasons-line">{date} · {button}</p>
      {msg}
    </div>
  );
}
