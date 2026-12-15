"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";

/** What a row needs of its title: the toasts' and the labels' name, its kind, and whether it was begun. */
export type ParkedRowTitle = { id: string; kind: "movie" | "tv"; name: string; midWay: boolean };

/** The review's verb buttons, in page order, every group's (`ParkedRow`'s too): the next row's first verb, else
 * *Done reviewing*, takes focus when a row folds or leaves. */
const VERBS = ".parked-row .parked-verbs button, .parked-done button";

type Answer = { change: unknown };

/**
 * One row of the parked review's *Watch* group (task 8.8, TASK-200, D-182; frames F1, F2). The row's text is the
 * page's (server-rendered, passed as `children`); this adds its three verbs, each a real button named for its
 * title, grey (`.btn.sec`, never `--danger`), 44px on a phone row and 32px from the tablet up, each one write
 * with an Undo, as books' `ParkedRow`:
 *
 * - **Keep parked** writes nothing: the row folds to *Kept parked*, and the toast's Undo unfolds it.
 * - **To watch** puts the title back on your list: a film's status `to_watch`, a show's own row cleared (its
 *   state is its seasons' again, 2.20), through `POST /api/watch/status`. A show parked mid-way (`midWay`) reads
 *   **Pick it back up** (F1): the same write, which puts it back in In flight. The Undo parks it again on its day.
 * - **Off the watchlist** removes the title, its history kept (`POST /api/parked/watch`, a soft delete); its
 *   Undo brings it back, parked.
 *
 * A row brought back or taken off leaves the review with no reload (`router.refresh` follows and the server's
 * list agrees); an Undo brings it back. A refused or failed save keeps the row and says so in a neutral line.
 */
export default function ParkedTitleRow({ title, children }: { title: ParkedRowTitle; children: React.ReactNode }) {
  const router = useRouter();
  const { push } = useUndo();
  const [state, setState] = useState<"open" | "kept" | "gone">("open");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const row = useRef<HTMLElement>(null);
  const back = title.midWay ? "Pick it back up" : "To watch";

  /** The verb after this row's, else the one before, else the heading: focus never falls to the body. */
  function handOffFocus() {
    const all = [...document.querySelectorAll<HTMLElement>(VERBS)];
    const mine = all.filter((b) => row.current?.contains(b));
    const next = mine.length ? all[all.indexOf(mine.at(-1)!) + 1] ?? all[all.indexOf(mine[0]) - 1] : undefined;
    (next ?? document.querySelector<HTMLElement>("h1"))?.focus();
  }

  function keep() {
    handOffFocus();
    setState("kept");
    push({ label: "Kept parked", detail: title.name, undo: async () => setState("open") });
  }

  /** One write and its Undo: `url` takes `body` (POST) and, for the undo, `{ change }` (DELETE). */
  async function leave(url: string, body: Record<string, unknown>, label: string) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      if (res.status === 400 || res.status === 404) {
        const { error } = (await res.json().catch(() => ({}))) as { error?: string };
        setProblem(error ? `Not saved: ${error}.` : "Not saved.");
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const { change } = (await res.json()) as Answer;
      handOffFocus();
      setState("gone");
      router.refresh();
      push({
        label, detail: title.name,
        undo: async () => {
          const undone = await fetch(url, {
            method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ change }),
          });
          if (!undone.ok) throw new Error(undone.status === 409 ? "it has changed since" : "undo failed");
          setState("open");
          router.refresh();
        },
      });
    } catch {
      setProblem("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  if (state === "gone") return null;
  if (state === "kept") {
    return (
      <article className="row book-row parked-row parked-kept">
        <span className="rb">
          <span className="row-title">{title.name}</span>
          <span className="row-sub">Kept parked</span>
        </span>
      </article>
    );
  }
  return (
    <article ref={row} className="row book-row parked-row">
      {children}
      <span className="parked-verbs">
        <button type="button" className="btn sec sm" aria-label={`Keep parked: ${title.name}`} onClick={keep}>Keep parked</button>
        <button type="button" className="btn sec sm" aria-label={`${back}: ${title.name}`} aria-disabled={busy || undefined}
          onClick={() => void leave("/api/watch/status",
            { titleId: title.id, status: title.kind === "movie" ? "to_watch" : null },
            title.midWay ? "Picked back up" : "Back to watch")}>
          {back}
        </button>
        <button type="button" className="btn sec sm" aria-label={`Off the watchlist: ${title.name}`} aria-disabled={busy || undefined}
          onClick={() => void leave("/api/parked/watch", { titleId: title.id }, "Off the watchlist")}>
          Off the watchlist
        </button>
      </span>
      {problem && <span className="row-sub parked-problem" role="status">{problem}</span>}
    </article>
  );
}
