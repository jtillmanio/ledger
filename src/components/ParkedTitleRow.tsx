"use client";

import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";
import { KeptParked, useParkedRow } from "@/components/useParkedRow";

/** What a row needs of its title: the toasts' and the labels' name, its kind, and whether it was begun. */
export type ParkedRowTitle = { id: string; kind: "movie" | "tv"; name: string; midWay: boolean };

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
  const { state, busy, problem, row, keep, leave, reopen, save } = useParkedRow(title.name);
  const back = title.midWay ? "Pick it back up" : "To watch";

  /** One write and its Undo: `url` takes `body` (POST) and, for the undo, `{ change }` (DELETE). */
  const decide = (url: string, body: Record<string, unknown>, label: string) => save(async () => {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (res.status === 400 || res.status === 404) {
      const { error } = (await res.json().catch(() => ({}))) as { error?: string };
      return error ? `Not saved: ${error}.` : "Not saved.";
    }
    if (!res.ok) throw new Error(String(res.status));
    const { change } = (await res.json()) as Answer;
    leave();
    router.refresh();
    push({
      label, detail: title.name,
      undo: async () => {
        const undone = await fetch(url, {
          method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ change }),
        });
        if (!undone.ok) throw new Error(undone.status === 409 ? "it has changed since" : "undo failed");
        reopen();
        router.refresh();
      },
    });
    return null;
  });

  if (state === "gone") return null;
  if (state === "kept") return <KeptParked name={title.name} />;
  return (
    <article ref={row} className="row book-row parked-row">
      {children}
      <span className="parked-verbs">
        <button type="button" className="btn sec sm" aria-label={`Keep parked: ${title.name}`} onClick={keep}>Keep parked</button>
        <button type="button" className="btn sec sm" aria-label={`${back}: ${title.name}`} aria-disabled={busy || undefined}
          onClick={() => void decide("/api/watch/status",
            { titleId: title.id, status: title.kind === "movie" ? "to_watch" : null },
            title.midWay ? "Picked back up" : "Back to watch")}>
          {back}
        </button>
        <button type="button" className="btn sec sm" aria-label={`Off the watchlist: ${title.name}`} aria-disabled={busy || undefined}
          onClick={() => void decide("/api/parked/watch", { titleId: title.id }, "Off the watchlist")}>
          Off the watchlist
        </button>
      </span>
      {problem && <span className="row-sub parked-problem" role="status">{problem}</span>}
    </article>
  );
}
