"use client";

import { useEffect, useRef, useState } from "react";
import ReleaseDate, { dateFieldId, focusDate, ReleaseLine } from "@/components/ReleaseDate";
import { addTo, MAX_PICKED, type Target } from "@/lib/book-add";
import { bookName, type Chosen } from "@/lib/book-choice";
import { releaseOf, type ReleaseValue } from "@/lib/release-date";

/** The line saying the choice is full, which an unchecked box that can't be checked is described by. */
const CAP_ID = "choice-cap";
/** The line counting the books *Coming out* has no date for, which their fields are described by. */
const UNDATED_ID = "choice-undated";
/** A checked book's date field, apart from its result's own. */
const barKey = (key: string) => `bar-${key}`;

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
 *
 * To *Coming out* (task 5.57, D-252) each book goes with its own date. The bar says how many have none (*2 have no
 * release date*), and the list has a field for each of those, and *Change date* on the rest. Adding with one still
 * missing sends nothing: it opens the list on the first, and pressed again says so under each.
 */
export default function ChoiceBar({ chosen, target, releases, onRelease, busy, error, onAdd, onRemove, onClear }: {
  chosen: Chosen[];
  target: Target;
  /** The release dates you chose, by key; a book without one takes Hardcover's. */
  releases: Record<string, ReleaseValue>;
  onRelease: (key: string, value: ReleaseValue) => void;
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
    // On the root, where the page scrolls: its scroll-padding reads it, and the toast inherits it.
    const root = document.documentElement.style;
    const measure = () => {
      if (el.offsetHeight > 0) root.setProperty("--actionbar-h", `${el.offsetHeight}px`);
      else root.removeProperty("--actionbar-h");
    };
    measure();
    const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    sizes?.observe(el);
    return () => {
      sizes?.disconnect();
      root.removeProperty("--actionbar-h");
    };
  }, []);

  const n = chosen.length;
  const coming = target.kind === "release";
  const missing = coming ? chosen.filter((c) => !releaseOf(releases[c.key], c.releaseDate)) : [];
  /** The books an add was refused for: each says so under its field until it has its date. */
  const [refused, setRefused] = useState<ReadonlySet<string>>(new Set());

  function add() {
    if (busy) return;
    if (missing.length === 0) return onAdd();
    // The first press shows what is missing; with the list already open, it is a refusal.
    if (shown) setRefused(new Set(missing.map((c) => c.key)));
    setShown(true);
    focusDate(dateFieldId(barKey(missing[0].key)));
  }

  /** A checked book's date: a field when Hardcover has none or you are changing it, else what it is. */
  function dated(c: Chosen) {
    const value = releases[c.key];
    const day = releaseOf(value, c.releaseDate);
    if (!value && day) {
      return (
        <div className="choice-date">
          <ReleaseLine day={day} />
          <button type="button" className="linkbtn" aria-label={`Change date: ${bookName(c.title, c.author)}`}
            onClick={() => { onRelease(c.key, { date: c.releaseDate!, none: false }); focusDate(dateFieldId(barKey(c.key))); }}>
            Change date
          </button>
        </div>
      );
    }
    return (
      <ReleaseDate id={barKey(c.key)} of={bookName(c.title, c.author)} describedBy={day ? undefined : UNDATED_ID}
        value={value ?? { date: "", none: false }} error={!day && refused.has(c.key)} onChange={(next) => onRelease(c.key, next)} />
    );
  }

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
              {coming && dated(c)}
            </li>
          ))}
        </ul>
      )}
      {coming && (
        <p id={UNDATED_ID} role="status" className="small choice-note choice-undated">
          {missing.length > 0 && `${missing.length} ${missing.length === 1 ? "has" : "have"} no release date`}
        </p>
      )}
      {n >= MAX_PICKED && <p id={CAP_ID} className="small muted choice-note">{MAX_PICKED} books at most</p>}
      {error && <p className="neutral-error choice-note" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      <div className="choice-row">
        <button type="button" className="btn choice-add" aria-disabled={busy || undefined} onClick={add}>
          {busy ? "Adding…" : error ? "Try again" : addTo(target).replace(/^Add/, `Add ${n}`)}
        </button>
        <button ref={toggle} type="button" className="btn sec" aria-expanded={shown} aria-controls={shown ? "choice-list" : undefined}
          onClick={() => setShown((s) => !s)}>{n} checked</button>
        <button type="button" className="btn sec" onClick={onClear}>Clear</button>
      </div>
    </div>
  );
}
