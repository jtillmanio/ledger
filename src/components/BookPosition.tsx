"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useUndo } from "@/components/Undo";
import { undoError } from "@/lib/undo-refusal";

/** A position write's answer from `POST /api/progress/book/position`: what `DELETE` takes back. */
type PositionChange = { bookId: string; prior: number | null; percent: number | null };

/** Why a save failed, as the line under the field says it: the route's own refusal, or the connection. */
class PositionRefused extends Error {}

const BAD_NUMBER = "Type a whole number from 0 to 100.";

async function postPosition(bookId: string, percent: number | null): Promise<PositionChange> {
  const res = await fetch("/api/progress/book/position", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ bookId, percent }),
  });
  if (res.status === 400) {
    const { error } = (await res.json().catch(() => ({}))) as { error?: string };
    throw new PositionRefused(error ?? "the position was refused");
  }
  if (!res.ok) throw new Error(`position failed: ${res.status}`);
  return ((await res.json()) as { change: PositionChange }).change;
}

async function undoPosition(change: PositionChange): Promise<void> {
  const res = await fetch("/api/progress/book/position", {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ change }),
  });
  if (!res.ok) throw await undoError(res);
}

/** What the field holds as a position: a whole percent, null for an empty field, or undefined when it is neither. */
function parsePercent(text: string): number | null | undefined {
  const t = text.trim();
  if (t === "") return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 100 ? n : undefined;
}

/**
 * Where you are in a book, on its In flight row (task 1.9b, TASK-167; owner at the plan gate): one whole
 * percent for Reading and Listening alike, through `POST /api/progress/book/position`. At rest: *Where are
 * you?*, or *40% through* once set, each named for the book. Open: a number field named *Percent through
 * <title>*, filled with the position, then *Save*, *Clear* (only with a position) and *Cancel*, the note
 * editor's pattern (task 3.5b): *Save* with the field unchanged closes writing nothing, and an emptied field
 * clears; Esc or *Cancel* close writing nothing.
 *
 * A save shows the new position at once, refreshes the page (the row's words left is derived on the server,
 * `book_position`), and pushes an undo toast (*40% through*, or *Position cleared*) whose Undo puts the
 * position before back; focus returns to the opener. A number out of range is said under the field before
 * anything is sent; a save that fails keeps the field open with what was typed and says why, with a grey ×
 * (never red: nothing destructive happened), and *Save* becomes *Retry*.
 */
export default function BookPosition({ bookId, title, percent }: { bookId: string; title: string; percent: number | null }) {
  const router = useRouter();
  const { push } = useUndo();
  const [shown, setShown] = useState(percent);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const errorId = useId();

  // A refresh brings the stored position; take it unless the field is open.
  const [seen, setSeen] = useState(percent);
  if (percent !== seen) {
    setSeen(percent);
    if (!editing) setShown(percent);
  }

  useLayoutEffect(() => {
    if (editing) {
      field.current!.focus();
      field.current!.select();
    } else if (refocus.current) {
      refocus.current = false;
      opener.current?.focus();
    }
  }, [editing]);

  function open() {
    setText(shown === null ? "" : String(shown));
    setFailed(null);
    setEditing(true);
  }

  function close() {
    refocus.current = true;
    setFailed(null);
    setEditing(false);
  }

  async function write(next: number | null) {
    if (saving) return;
    // Nothing changed is nothing to write: *Save* then closes as *Cancel* does.
    if (next === shown) {
      close();
      return;
    }
    setSaving(true);
    setFailed(null);
    try {
      const change = await postPosition(bookId, next);
      setShown(change.percent);
      close();
      router.refresh();
      push({
        label: change.percent === null ? "Position cleared" : `${change.percent}% through`,
        detail: title,
        undo: async () => {
          await undoPosition(change);
          setShown(change.prior);
          router.refresh();
        },
      });
    } catch (e) {
      setFailed(e instanceof PositionRefused
        ? `The position didn't save: ${e.message}.`
        : "The position didn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  function save() {
    const next = parsePercent(text);
    if (next === undefined) {
      setFailed(BAD_NUMBER);
      return;
    }
    void write(next);
  }

  if (editing) {
    return (
      <div className="book-position" onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          close();
        }
      }}>
        {/* noValidate: the row says what's wrong in its own words, not the browser's bubble over max={100}. */}
        <form className="book-position-form" noValidate onSubmit={(e) => { e.preventDefault(); save(); }}>
          <span className="book-position-entry">
            <input ref={field} type="number" inputMode="numeric" min={0} max={100} step={1}
              className="inline-field book-position-field" aria-label={`Percent through ${title}`} value={text}
              aria-invalid={failed === BAD_NUMBER || undefined} aria-describedby={failed ? errorId : undefined}
              onChange={(e) => { setText(e.target.value); setFailed(null); }} />
            <span className="book-position-unit" aria-hidden="true">%</span>
          </span>
          <button type="submit" className="btn sec sm" aria-disabled={saving || undefined}>
            {saving ? "Saving…" : failed && failed !== BAD_NUMBER ? "Retry" : "Save"}
          </button>
          {shown !== null && (
            <button type="button" className="btn sec sm" aria-disabled={saving || undefined}
              onClick={() => void write(null)}>Clear</button>
          )}
          <button type="button" className="btn sec sm" onClick={close}>Cancel</button>
        </form>
        {failed && (
          <p id={errorId} className="small sheet-reason sheet-error" role="alert">
            <span aria-hidden="true">×</span> {failed}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="book-position">
      {/* Named as FinishBook is, its visible words first: a hidden span before the "?" would read "… title ?". */}
      <button ref={opener} type="button" className="btn sec sm book-position-edit" onClick={open}
        aria-label={shown === null ? `Where are you in ${title}?` : `${shown}% through ${title}`}>
        {shown === null ? "Where are you?" : `${shown}% through`}
      </button>
    </div>
  );
}
