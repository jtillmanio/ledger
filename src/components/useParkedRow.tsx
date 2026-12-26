"use client";

import { useRef, useState } from "react";
import { useUndo } from "@/components/Undo";

/** The review's verb buttons, in page order, every group's: the next row's first verb, else *Done reviewing*, takes
 * focus when a row folds or leaves. */
const VERBS = ".parked-row .parked-verbs button, .parked-done button";

/**
 * What every row of the parked review does (task 6.59), a book's (`ParkedRow`) or a title's (`ParkedTitleRow`): it
 * folds to *Kept parked*, leaves the review when something was decided and comes back on an Undo, saves one thing at
 * a time, says a failed save in a neutral line, and hands focus on so it never falls to the body.
 */
export function useParkedRow(name: string) {
  const { push } = useUndo();
  const [state, setState] = useState<"open" | "kept" | "gone">("open");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const row = useRef<HTMLElement>(null);

  /** The verb after this row's, else the one before, else the heading. */
  function handOffFocus() {
    const all = [...document.querySelectorAll<HTMLElement>(VERBS)];
    const mine = all.filter((b) => row.current?.contains(b));
    const next = mine.length ? all[all.indexOf(mine.at(-1)!) + 1] ?? all[all.indexOf(mine[0]) - 1] : undefined;
    (next ?? document.querySelector<HTMLElement>("h1"))?.focus();
  }

  const reopen = () => setState("open");

  function leave() {
    handOffFocus();
    setState("gone");
  }

  /** *Keep parked* writes nothing: the toast's Undo unfolds the row. */
  function keep() {
    handOffFocus();
    setState("kept");
    push({ label: "Kept parked", detail: name, undo: async () => reopen() });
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

  return { state, busy, problem, row, keep, leave, reopen, save };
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
