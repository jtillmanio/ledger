"use client";

import { useRef } from "react";
import { initialFinish } from "@/components/FinishDate";
import { comesBack, HandOnButton, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import { useBookWrite } from "@/components/useBookWrite";

const FINISH: HandOnTo = { kind: "finish-book", rest: ["#tab-inflight"] };

/**
 * *Finished* on an In flight row (task 2.2f): one tap finishes the book today,
 * Eastern and `exact`, through the same write the Library's *Read* uses
 * (`useBookWrite`), so the toast carries *Keep going?* and Undo restores the
 * status and the start. No date step: a different date is set from the
 * Library's *Finished*. The same button on a *Listening* row; the server logs
 * the listen (D-112), naming no copy however many you own (task 5.53): *All reads* says which.
 *
 * The row leaves In flight: after a keyboard press, its focus moves when it
 * goes, to the next row's *Finished*, else the previous one's, else the In
 * flight tab (`HandOn`); a mouse or finger press moves none. Undo puts focus on
 * the restored row's. A failed write says so in the toast with *Retry* and
 * leaves the row where it is (R1-07).
 */
export default function FinishBook({ bookId, title }: { bookId: string; title: string }) {
  const write = useBookWrite();
  const { fail } = useUndo();
  // Held from the tap until the row goes or Undo runs: a second tap writes nothing.
  const busy = useRef(false);
  const focusId = `finish:${bookId}`;

  async function finish() {
    if (busy.current) return;
    busy.current = true;
    try {
      const done = await write({
        bookId, status: "read", name: title, was: "reading", finish: initialFinish(null),
        onUndone: () => {
          comesBack(focusId);
          busy.current = false;
        },
      });
      if ("refused" in done) {
        busy.current = false;
        fail({ label: `Not saved: ${done.refused}.`, retry: () => void finish() });
      }
    } catch {
      busy.current = false;
      fail({ label: `Couldn't finish ${title}.`, retry: () => void finish() });
    }
  }

  return (
    <HandOnButton focusId={focusId} to={FINISH} className="btn sec sm finish-book" aria-label={`Finished ${title}`}
      onClick={() => void finish()}>
      Finished
    </HandOnButton>
  );
}
