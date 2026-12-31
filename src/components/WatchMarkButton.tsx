"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { comesBack, HandOnButton, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import type { MarkUndo } from "@/lib/mark";
import { markWatched, type WatchMark } from "@/lib/watch-mark";

/** The row's own mark: with no row left, the tab (a status screen) or the page's heading (the dashboard). */
const MARK: HandOnTo = { kind: "watch-mark", rest: ['[role="tab"][aria-selected="true"]', "h1"] };

/**
 * A row's own mark: a status row's (task 8.8, TASK-198; frames B7, B15), and the dashboard's *Also* lines' (`WatchNow`): *Mark S4 watched* on a show under *Watching*, *Mark
 * watched* on a film. The dashboard's request (`markWatched`, TASK-196): the season or film is marked watched
 * today, the tab is read again in place, and the toast's Undo puts it back. Its name carries the title, so two
 * marks on one tab are told apart (axe's label-content-name-mismatch).
 */
export default function WatchMarkButton({ mark, className = "btn sec sm" }: { mark: WatchMark; className?: string }) {
  const router = useRouter();
  const undo = useUndo();
  const [busy, setBusy] = useState(false);
  const held = useRef(false);
  const id = `mark:${"seasonId" in mark.target ? mark.target.seasonId : mark.target.titleId}`;
  // Undo brings the row back, or this row's own season: focus goes to it.
  const back: MarkUndo = {
    fail: undo.fail,
    push: (e) => undo.push({ ...e, undo: async () => { await e.undo(); comesBack(id); } }),
  };
  async function press() {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    try {
      await markWatched(mark, back, () => router.refresh());
    } finally {
      held.current = false;
      setBusy(false);
    }
  }
  return (
    <HandOnButton focusId={id} to={MARK} className={className} aria-label={mark.name} aria-disabled={busy || undefined}
      onClick={() => void press()}>
      {mark.verb}
    </HandOnButton>
  );
}
