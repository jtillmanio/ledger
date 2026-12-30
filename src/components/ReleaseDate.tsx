"use client";

import type { ReleaseDay } from "@/db/book-release-writes";
import { NO_HARDCOVER_DATE, RELEASE_REQUIRED, releaseWords, type ReleaseValue } from "@/lib/release-date";

/** The id of a book's date field, its key after a dash; *By hand*'s one field has no key. */
export const dateFieldId = (key = "") => `release-date${key && `-${key}`}`;

/** Puts focus on a date field once it is there: it may mount with the change that asked for it. */
export const focusDate = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());

/**
 * *Coming out*'s date (task 5.7; mockup `add`): a labelled date field and a real *No date yet* checkbox, one
 * or the other. Ticking *No date yet* clears the day, and typing a day unticks it. An add with neither, or a day
 * that isn't one, is refused under the field (`error`), and the caller puts focus on it. *By hand* has one; a
 * search result and a checked book have their own (task 5.57), each a group named for its book (`of`), by its key.
 */
export default function ReleaseDate({ value, onChange, error, id = "", of, describedBy }: {
  value: ReleaseValue;
  onChange: (next: ReleaseValue) => void;
  error: boolean;
  /** Which field this is, when there can be several: `dateFieldId`'s key. */
  id?: string;
  /** The book it dates. */
  of?: string;
  /** The line saying why it asks, for a screen reader. */
  describedBy?: string;
}) {
  const field = dateFieldId(id);
  const none = field.replace("release-date", "release-none");
  const described = [describedBy, error && `${field}-err`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="reldate" {...(of && { role: "group", "aria-label": `Release date: ${of}` })}>
      {/* The field and No date yet side by side; the refusal on its own line under both, at every width. */}
      <div className="reldate-row">
      <div className="hfield">
        <label htmlFor={field} className="add-label">Release date</label>
        <input id={field} type="date" className="txt" value={value.date}
          aria-invalid={error || undefined} aria-describedby={described}
          onChange={(e) => onChange({ date: e.target.value, none: false })} />
      </div>
      <div className="reldate-none">
        <input id={none} type="checkbox" checked={value.none}
          onChange={(e) => onChange({ date: e.target.checked ? "" : value.date, none: e.target.checked })} />
        <label htmlFor={none}>No date yet</label>
      </div>
      </div>
      {error && <p id={`${field}-err`} className="field-err"><span aria-hidden="true">!</span> {RELEASE_REQUIRED}</p>}
    </div>
  );
}

/** A book's release date in words (task 5.57): *Out 4 May 2027 · Hardcover*, yours without the source, or that Hardcover has none. */
export function ReleaseLine({ day, id }: { day: ReleaseDay | undefined; id?: string }) {
  return (
    <p id={id} className="small res-release">
      {day ? `${releaseWords(day)}${day.source === "hardcover" ? " · Hardcover" : ""}` : NO_HARDCOVER_DATE}
    </p>
  );
}
