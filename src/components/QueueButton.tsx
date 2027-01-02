"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { HandOnButton, comesBack, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import { send } from "@/lib/send";
import { QUEUE_HREF } from "@/lib/status-tabs";

/** Where focus goes when no row is left with the button (6.106): Status' tab, else the page's heading. */
const REST = ['[role="tab"][aria-selected="true"]', "h1"];
const ADD: HandOnTo = { kind: "queue-add", rest: REST };
const TOP: HandOnTo = { kind: "queue-top", rest: REST };

/**
 * One call to `/api/queue` (task 1.10). Resolves with the run's ordinal, and
 * rejects when the write didn't save, so the caller can say so and offer Retry.
 */
export async function queueCall(
  method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>,
): Promise<{ ordinal: number; added?: boolean }> {
  const res = await send<{ ordinal: number; added?: boolean }>("/api/queue", method, body);
  if (!res.ok) throw new Error(`queue ${method} ${res.status}`);
  return res.body;
}

/**
 * *+ Up next* (appends) and, with `top`, *Read next* (goes to the top): the run
 * detail offers both, a run-list row and a *Ready when you are* row offer the
 * first. A run already queued shows *In Up next · #N* instead, a link to the
 * queue. Adding pushes an undo entry whose inverse takes it off again. A button
 * pressed with the keyboard hands its place on as it goes, and its undo gives
 * it back (`HandOn.tsx`).
 */
export default function QueueButton({ runId, title, ordinal, top = false }: {
  runId: string; title: string; ordinal: number | null; top?: boolean;
}) {
  const router = useRouter();
  const undo = useUndo();
  const [at, setAt] = useState<number | null>(ordinal);
  const [busy, setBusy] = useState(false);
  // A refresh brings the server's ordinal; until it lands, the one the write answered.
  const shown = ordinal ?? at;

  // That refresh can draw the dashboard's first Up next card above the row. After a key press, keep the control
  // focus was handed to on screen (6.106).
  const byKey = useRef(false);
  useLayoutEffect(() => {
    if (ordinal === null || !byKey.current) return;
    byKey.current = false;
    const focused = document.activeElement;
    if (focused?.matches("[data-hand-on]:focus-visible")) focused.scrollIntoView({ block: "nearest" });
  }, [ordinal]);

  async function add(where: "end" | "top", key: boolean) {
    byKey.current = key;
    setBusy(true);
    try {
      const { ordinal: placed } = await queueCall("POST", { runId, at: where });
      setAt(placed);
      undo.push({
        label: `${title} in Up next`, detail: `#${placed}`,
        undo: async () => {
          await queueCall("DELETE", { runId });
          comesBack(`${(where === "top" ? TOP : ADD).kind}:${runId}`);
          setAt(null);
          router.refresh();
        },
      });
      router.refresh();
    } catch {
      undo.fail({ label: `Couldn't add ${title} to Up next.`, retry: () => void add(where, false) });
    } finally {
      setBusy(false);
    }
  }

  if (shown !== null) {
    return (
      <Link href={QUEUE_HREF} className="queued">
        In Up next · <span className="mono">#{shown}</span>
      </Link>
    );
  }
  return (
    <span className="queue-verbs">
      <HandOnButton focusId={`${ADD.kind}:${runId}`} to={ADD} className="btn sec sm" aria-disabled={busy || undefined}
                    aria-label={`Add ${title} to Up next`} onClick={(e) => !busy && void add("end", e.detail === 0)}>
        + Up next
      </HandOnButton>
      {top && (
        <HandOnButton focusId={`${TOP.kind}:${runId}`} to={TOP} className="btn sec sm" aria-disabled={busy || undefined}
                      aria-label={`Read next, ${title}`} onClick={(e) => !busy && void add("top", e.detail === 0)}>
          Read next
        </HandOnButton>
      )}
    </span>
  );
}
