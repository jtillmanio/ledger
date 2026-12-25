import type { MarkUndo } from "@/lib/mark";

/** What a watch mark marks: a show's season (D-179: the season is the unit), or a film. */
export type WatchTarget = { seasonId: string } | { titleId: string };

/** One Now row's mark: what it writes and what its verb and toast say. */
export type WatchMark = {
  target: WatchTarget;
  /** The verb at rest: *Mark S2 watched*, or *Mark watched* on a film (D-180). */
  verb: string;
  /** The verb's name with the title after it, so two verbs on one screen are told apart and the name still holds
   * the visible words (axe's label-content-name-mismatch): *Mark S2 watched, Andor*. */
  name: string;
  /** The toast's line: *Andor S2 watched*. */
  label: string;
};

/** The Now row's mark: its season under way, or the film itself. */
export function nowMark(row: { kind: "tv" | "movie"; id: string; name: string; season_id: string | null; season_number: number | null }): WatchMark {
  if (row.kind === "tv" && row.season_id !== null) {
    const s = `S${row.season_number}`;
    return { target: { seasonId: row.season_id }, verb: `Mark ${s} watched`, name: `Mark ${s} watched, ${row.name}`, label: `${row.name} ${s} watched` };
  }
  return { target: { titleId: row.id }, verb: "Mark watched", name: `Mark watched, ${row.name}`, label: `${row.name} watched` };
}

/** The one watch status request (TASK-186): a POST writes, a DELETE with the server's `change` takes it back. */
function send(method: "POST" | "DELETE", body: object) {
  return fetch("/api/watch/status", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

/**
 * Marks a season or a film watched today (the server's Eastern day, D-214 (2)) from the dashboard: the thumb bar's
 * slot 1 and Now's *Also* rows (task 8.7, TASK-196). The same request as the list's status control
 * (`TitleStatus`), so the toast's Undo sends back the server's own account of the change and puts the row back
 * as it was. Resolves to whether it saved: one that didn't raises the error toast with *Retry* and pushes nothing
 * (R1-07), as a comics mark does (`markPlacement`).
 */
export async function markWatched(mark: WatchMark, undo: MarkUndo, refresh: () => void): Promise<boolean> {
  const res = await send("POST", { ...mark.target, status: "watched" }).catch(() => null);
  if (!res?.ok) {
    undo.fail({ label: `${mark.label} didn't save`, retry: () => void markWatched(mark, undo, refresh) });
    return false;
  }
  const { change } = (await res.json()) as { change: { appended: number | null } };
  refresh();
  // Already watched (a second tap before the page redrew): the first mark's Undo is the one to keep.
  if (change.appended === null) return true;
  undo.push({
    label: mark.label,
    undo: async () => {
      const back = await send("DELETE", { change });
      if (!back.ok) throw new Error(back.status === 409 ? "it has changed since" : "undo failed");
      refresh();
    },
  });
  return true;
}
