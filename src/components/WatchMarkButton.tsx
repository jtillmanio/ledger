"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";
import { markWatched, type WatchMark } from "@/lib/watch-mark";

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
  async function press() {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    try {
      await markWatched(mark, undo, () => router.refresh());
    } finally {
      held.current = false;
      setBusy(false);
    }
  }
  return (
    <button type="button" className={className} aria-label={mark.name} aria-disabled={busy || undefined}
      onClick={() => void press()}>
      {mark.verb}
    </button>
  );
}
