"use client";

import { useState } from "react";
import { comesBack, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";

/**
 * The rows' three kinds of verb, each handed on to the next row's same one (6.106, `HandOn.tsx`). *Keep parked*
 * leaves *Done reviewing* drawn, so the last goes there; a decision on the last row takes *Done reviewing* too.
 */
export const KEEP: HandOnTo = { kind: "parked-keep", rest: [".parked-done button", "h1"] };
export const BACK: HandOnTo = { kind: "parked-back", rest: ["h1"] };
export const OFF: HandOnTo = { kind: "parked-off", rest: ["h1"] };

/**
 * What every row of the parked review does (task 6.59), a book's (`ParkedRow`) or a title's (`ParkedTitleRow`): it
 * folds to *Kept parked*, leaves the review when something was decided and comes back on an Undo, saves one thing at
 * a time, and says a failed save in a neutral line.
 */
export function useParkedRow(name: string) {
  const { push } = useUndo();
  const [state, setState] = useState<"open" | "kept" | "gone">("open");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** An Undo brings the row back, and focus to the verb pressed (`focusId`). */
  function reopen(focusId: string) {
    comesBack(focusId);
    setState("open");
  }

  const leave = () => setState("gone");

  /** *Keep parked* writes nothing: the toast's Undo unfolds the row. */
  function keep(focusId: string) {
    setState("kept");
    push({ label: "Kept parked", detail: name, undo: async () => reopen(focusId) });
  }

  /** One write: `write` answers the line that says why it didn't save, or null. */
  async function save(write: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      setProblem(await write());
    } catch {
      setProblem("Couldn't save that.");
    } finally {
      setBusy(false);
    }
  }

  return { state, busy, problem, keep, leave, reopen, save };
}

/** A kept row, folded. */
export function KeptParked({ name }: { name: string }) {
  return (
    <article className="row book-row parked-row parked-kept">
      <span className="rb">
        <span className="row-title">{name}</span>
        <span className="row-sub">Kept parked</span>
      </span>
    </article>
  );
}
