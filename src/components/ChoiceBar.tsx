"use client";

import { useEffect, useRef, useState } from "react";
import { addTo, MAX_PICKED, type Target } from "@/lib/book-add";
import { bookName, type Chosen } from "@/lib/book-choice";

/** The line saying the choice is full, which an unchecked box that can't be checked is described by. */
const CAP_ID = "choice-cap";

/**
 * A result's or a list row's checkbox (task 5.55), named for its book. At
 * MAX_PICKED an unchecked one stays focusable and says why it won't check.
 */
export function ResCheck({ name, checked, full, onChange }: {
  name: string; checked: boolean; full: boolean; onChange: (on: boolean) => void;
}) {
  const blocked = full && !checked;
  return (
    <label className="res-check">
      <input type="checkbox" aria-label={name} checked={checked} aria-disabled={blocked || undefined}
        aria-describedby={blocked ? CAP_ID : undefined}
        onChange={(e) => { if (!blocked) onChange(e.target.checked); }} />
    </label>
  );
}

/**
 * The bar at the foot of Add books' *Search* while something is checked (task
 * 5.55, TASK-287; mockup `add`): *Add 4 to Physical copy*, *4 checked* (the
 * list, each with a remove button) and *Clear*. It sticks to the foot of its
 * pane and takes its own room, so it never covers the last row. On the full page
 * it tells the toast its height; in a sheet the sheet's foot already makes room
 * for the toast. A failed add says why, the choice kept, and the primary button
 * is *Try again*.
 */
export default function ChoiceBar({ chosen, target, busy, error, onAdd, onRemove, onClear }: {
  chosen: Chosen[];
  target: Target;
  busy: boolean;
  /** Why the last add didn't go through. */
  error: string | null;
  onAdd: () => void;
  onRemove: (key: string) => void;
  onClear: () => void;
}) {
  const [shown, setShown] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = bar.current;
    if (!el || el.closest(".sheet")) return;
    const measure = () => {
      if (el.offsetHeight > 0) document.body.style.setProperty("--actionbar-h", `${el.offsetHeight}px`);
      else document.body.style.removeProperty("--actionbar-h");
    };
    measure();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sizes?.observe(el);
    return () => {
      sizes?.disconnect();
      document.body.style.removeProperty("--actionbar-h");
    };
  }, []);

  const n = chosen.length;
  return (
    <div ref={bar} className="actionbar add-bar choicebar" role="group" aria-label="Checked books">
      {shown && (
        <ul id="choice-list" className="choice-list" aria-label="What is checked">
          {chosen.map((c) => (
            <li key={c.key}>
              <span>{bookName(c.title, c.author)}</span>
              <button type="button" className="linkbtn" aria-label={`Remove ${bookName(c.title, c.author)}`}
                // Its row goes with it: focus moves to the list's own button, never to the page.
                onClick={() => { if (n > 1) toggle.current?.focus(); onRemove(c.key); }}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      {n >= MAX_PICKED && <p id={CAP_ID} className="small muted choice-note">{MAX_PICKED} books at most</p>}
      {error && <p className="neutral-error choice-note" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      <div className="choice-row">
        <button type="button" className="btn choice-add" aria-disabled={busy || undefined} onClick={onAdd}>
          {busy ? "Adding…" : error ? "Try again" : addTo(target).replace(/^Add/, `Add ${n}`)}
        </button>
        <button ref={toggle} type="button" className="btn sec" aria-expanded={shown} aria-controls={shown ? "choice-list" : undefined}
          onClick={() => setShown((s) => !s)}>{n} checked</button>
        <button type="button" className="btn sec" onClick={onClear}>Clear</button>
      </div>
    </div>
  );
}
