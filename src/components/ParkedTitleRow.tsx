"use client";

import { useRouter } from "next/navigation";
import { HandOnButton } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import { BACK, KEEP, KeptParked, OFF, useParkedRow } from "@/components/useParkedRow";
import { send } from "@/lib/send";
import { refusedUndo } from "@/lib/undo-refusal";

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
  const { state, busy, problem, keep, leave, reopen, save } = useParkedRow(title.name);
  const back = title.midWay ? "Pick it back up" : "To watch";
  const ids = { keep: `${KEEP.kind}:${title.id}`, back: `${BACK.kind}:${title.id}`, off: `${OFF.kind}:${title.id}` };

  /**
   * One write and its Undo: `url` takes `body` (POST) and, for the undo, `{ change }` (DELETE). The Undo gives
   * focus back to the verb pressed (`focusId`).
   */
  const decide = (url: string, body: Record<string, unknown>, label: string, focusId: string) => save(async () => {
    const res = await send<Answer>(url, "POST", body);
    if (!res.ok) {
      if (res.status === 400 || res.status === 404) return res.error ? `Not saved: ${res.error}.` : "Not saved.";
      throw new Error(String(res.status));
    }
    const { change } = res.body;
    leave();
    router.refresh();
    push({
      label, detail: title.name,
      undo: async () => {
        const undone = await send(url, "DELETE", { change });
        if (!undone.ok) throw refusedUndo(undone);
        reopen(focusId);
        router.refresh();
      },
    });
    return null;
  });

  if (state === "gone") return null;
  if (state === "kept") return <KeptParked name={title.name} />;
  return (
    <article className="row book-row parked-row">
      {children}
      <span className="parked-verbs">
        <HandOnButton focusId={ids.keep} to={KEEP} className="btn sec sm" aria-label={`Keep parked: ${title.name}`}
          onClick={() => keep(ids.keep)}>Keep parked</HandOnButton>
        <HandOnButton focusId={ids.back} to={BACK} className="btn sec sm" aria-label={`${back}: ${title.name}`}
          aria-disabled={busy || undefined}
          onClick={() => void decide("/api/watch/status",
            { titleId: title.id, status: title.kind === "movie" ? "to_watch" : null },
            title.midWay ? "Picked back up" : "Back to watch", ids.back)}>
          {back}
        </HandOnButton>
        <HandOnButton focusId={ids.off} to={OFF} className="btn sec sm" aria-label={`Off the watchlist: ${title.name}`}
          aria-disabled={busy || undefined}
          onClick={() => void decide("/api/parked/watch", { titleId: title.id }, "Off the watchlist", ids.off)}>
          Off the watchlist
        </HandOnButton>
      </span>
      {problem && <span className="row-sub parked-problem" role="status">{problem}</span>}
    </article>
  );
}
