"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";
import type { CloseBook } from "@/db/plan-queries";
import type { CloseDecision } from "@/db/plan-quarter-writes";
import type { PlanMove } from "@/db/plan-writes";
import { quarterName } from "@/lib/format";
import { undoError } from "@/lib/undo-refusal";

/** The four verbs, in the order the review draws them, with how a decided row and its toast say each. */
const VERBS: { to: CloseDecision; label: string }[] = [
  { to: "next", label: "Next quarter" },
  { to: "on_deck", label: "On deck" },
  { to: "someday", label: "Someday" },
  { to: "park", label: "Park" },
];

type Taken = { to: CloseDecision; undo: () => Promise<void> };

const json = { "content-type": "application/json" };

/**
 * The books left in a quarter that has ended, each with four verbs (task 5.35, TASK-214, D-210; mockups `bdash` and `plan`):
 * *Next quarter* (the end of the quarter you're in), *On deck* (its end), *Someday* (the plan row goes, the status stays) and
 * *Park*. Each is a real button naming its book (44px on a phone row), one write through `POST /api/plan/close` with its
 * Undo on the toast, and the row then reads *✓ … · Undo*, whose Undo is the same write's (`DELETE` with its `move`, or for
 * a park `DELETE /api/progress/book` with its `change`). A refused or failed write keeps the row and says so in a neutral
 * line, never red. `onDecided` follows each decision (the plan sheet refreshes its figures; the review sheet waits until it
 * closes, so the line it was opened from can't take the sheet with it); an undo refreshes the page at once, and `onUndone` follows it.
 * `remaining` tells the host how many are still to decide, for its *Nothing left to decide*.
 */
export default function CloseRows({ books, into, quarter, onDecided, onUndone, remaining }: {
  books: CloseBook[]; into: string; quarter: string; onDecided?: () => void; onUndone?: () => void; remaining?: (left: number) => void;
}) {
  const router = useRouter();
  const { push, notify } = useUndo();
  const [taken, setTaken] = useState<Readonly<Record<string, Taken>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Readonly<Record<string, string>>>({});

  useEffect(() => {
    remaining?.(books.filter((b) => !taken[b.id]).length);
  }, [books, taken, remaining]);

  const setError = (id: string, line: string | null) => setErrors((e) => {
    const next = { ...e };
    if (line === null) delete next[id]; else next[id] = line;
    return next;
  });
  const forget = (id: string) => setTaken((t) => {
    const next = { ...t };
    delete next[id];
    return next;
  });
  const where = (to: CloseDecision) => (to === "next" ? quarterName(into) : to === "on_deck" ? "On deck" : to === "someday" ? "Someday" : "Parked");

  async function decide(b: CloseBook, to: CloseDecision) {
    if (busy) return;
    setBusy(b.id);
    setError(b.id, null);
    try {
      const res = await fetch("/api/plan/close", { method: "POST", headers: json, body: JSON.stringify({ bookId: b.id, to }) });
      if (res.status === 404) {
        setError(b.id, "That book has already been decided.");
        router.refresh();
        return;
      }
      if (!res.ok) {
        setError(b.id, "Couldn’t save that.");
        return;
      }
      const answer = await res.json() as { move?: PlanMove; change?: unknown };
      const undo = async () => {
        const back = answer.change !== undefined
          ? await fetch("/api/progress/book", { method: "DELETE", headers: json, body: JSON.stringify({ change: answer.change }) })
          : await fetch("/api/plan/close", { method: "DELETE", headers: json, body: JSON.stringify({ move: answer.move }) });
        if (!back.ok) throw await undoError(back);
      };
      setTaken((t) => ({ ...t, [b.id]: { to, undo } }));
      push({
        label: to === "park" ? `${b.title}: parked` : `Put in ${where(to)}`,
        detail: to === "park" ? `Was in ${quarterName(quarter)}` : b.title,
        undo: async () => {
          await undo();
          forget(b.id);
          onUndone?.();
          router.refresh();
        },
      });
      onDecided?.();
    } catch {
      setError(b.id, "Couldn’t save that.");
    } finally {
      setBusy(null);
    }
  }

  async function undoRow(b: CloseBook) {
    const t = taken[b.id];
    if (!t || busy) return;
    setBusy(b.id);
    setError(b.id, null);
    try {
      await t.undo();
      forget(b.id);
      // The toast's entry is this same decision: a toast with nothing to take back replaces it.
      notify(`Back in ${quarterName(quarter)}`, b.title);
      onUndone?.();
      router.refresh();
    } catch {
      setError(b.id, "Couldn’t undo it: it has moved since.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className="ps-rows cl-rows">
      {books.map((b) => (
        <CloseRow key={b.id} book={b} taken={taken[b.id]} where={where} busy={busy !== null} error={errors[b.id]}
          onDecide={(to) => void decide(b, to)} onUndo={() => void undoRow(b)} />
      ))}
    </ul>
  );
}

function CloseRow({ book, taken, where, busy, error, onDecide, onUndo }: {
  book: CloseBook; taken: Taken | undefined; where: (to: CloseDecision) => string; busy: boolean; error: string | undefined;
  onDecide: (to: CloseDecision) => void; onUndo: () => void;
}) {
  const li = useRef<HTMLLIElement>(null);
  const first = useRef(true);
  const was = taken?.to ?? null;
  // A decision replaces the buttons that were tapped, and its undo replaces Undo: focus follows to the row's new first
  // control, so the keyboard stays in the sheet.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const active = document.activeElement;
    if (active && active !== document.body && !li.current?.contains(active)) return;
    li.current?.querySelector<HTMLElement>(".cl-done button, .cl-verbs button")?.focus();
  }, [was]);
  const wait = busy || undefined;
  return (
    <li ref={li} className="ps-row cl-row" data-book={book.id} data-decided={taken ? taken.to : undefined}>
      <div className="ps-head"><span className="ps-title">{book.title}</span></div>
      {book.author && <p className="ps-sub">{book.author}</p>}
      {taken ? (
        <p className="ps-done cl-done">
          <span aria-hidden="true">✓</span> {where(taken.to)} ·{" "}
          <button type="button" className="btn sec sm" aria-disabled={wait} onClick={onUndo}>
            Undo<span className="sr-only">: {book.title}, back where it was</span>
          </button>
        </p>
      ) : (
        <div className="ps-acts cl-verbs" role="group" aria-label={`Decide ${book.title}`}>
          {VERBS.map((v) => (
            <button key={v.to} type="button" className="btn sec sm" data-to={v.to} aria-disabled={wait} onClick={() => onDecide(v.to)}>
              {v.label}<span className="sr-only">: {book.title}</span>
            </button>
          ))}
        </div>
      )}
      {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
    </li>
  );
}
