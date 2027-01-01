"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import type { HandItem } from "@/db/book-add-writes";
import { addTo, MAX_PAGES, MAX_POSITION, MAX_WORDS, seriesNameKey, type Target } from "@/lib/book-add";
import { MAX_FIELD } from "@/lib/book-parse";

type Field = "title" | "author" | "series" | "position" | "pages" | "words";
type Values = Record<Field, string>;
/** Why an add of a typed book was refused, for the field it is about (task 5.19). */
export type HandRefused = { series: string };
/** The form as it was when a book was sent, for its *Undo* to put back (6.111). */
export type HandTyped = { v: Values; from: { id: string; name: string } | null };
export type ByHandHandle = {
  /** Fills the fields again when every one is blank; false, changing nothing, when you have typed since. */
  putBack: (typed: HandTyped) => boolean;
};
const EMPTY: Values = { title: "", author: "", series: "", position: "", pages: "", words: "" };

/** A whole number from 1 to max, null when blank, or undefined when it is something else. */
function whole(s: string, max: number): number | null | undefined {
  const t = s.replace(/[,\s]/g, "");
  if (!t) return null;
  if (!/^\d+$/.test(t)) return undefined;
  const n = Number(t);
  return n >= 1 && n <= max ? n : undefined;
}

/**
 * The form as an item, or the message under each field that is wrong. `from` is the series a gap row's link named
 * (task 5.19): its id goes with the book only while *Series* still holds that name.
 */
export function checkHand(v: Values, from: { id: string; name: string } | null = null): { item: HandItem } | { errors: Partial<Record<Field, string>> } {
  const errors: Partial<Record<Field, string>> = {};
  const title = v.title.trim().replace(/\s+/g, " ");
  const author = v.author.trim().replace(/\s+/g, " ");
  const series = v.series.trim().replace(/\s+/g, " ");
  if (!title) errors.title = "Title is required";
  else if (title.length > MAX_FIELD) errors.title = `Title is at most ${MAX_FIELD} characters`;
  if (!author) errors.author = "Author is required";
  else if (author.length > MAX_FIELD) errors.author = `Author is at most ${MAX_FIELD} characters`;
  if (series.length > MAX_FIELD) errors.series = `Series is at most ${MAX_FIELD} characters`;
  const p = v.position.trim();
  const position = p === "" ? null : Number(p);
  if (position !== null && !(Number.isFinite(position) && position >= 0 && position <= MAX_POSITION)) {
    errors.position = "Position is a number, like 2 or 2.5";
  } else if (position !== null && !series) errors.position = "Position needs a series";
  const pages = whole(v.pages, MAX_PAGES);
  if (pages === undefined) errors.pages = "Pages is a whole number";
  const words = whole(v.words, MAX_WORDS);
  if (words === undefined) errors.words = "Words is a whole number";
  if (Object.keys(errors).length) return { errors };
  const seriesId = from !== null && series !== "" && seriesNameKey(series) === seriesNameKey(from.name) ? from.id : undefined;
  return { item: { title, author, series: series || null, position, pages: pages!, words: words!, ...(seriesId !== undefined && { seriesId }) } };
}

const ORDER: Field[] = ["title", "author", "series", "position", "pages", "words"];

/**
 * Add books, *By hand* (task 1.4c; data model 2.15). Title and author are
 * required; series, position, pages and words are optional. A word count you
 * type is saved as `stated`; pages alone are estimated. Nothing is sent until
 * every field is right: a missing title or author says so under the field,
 * and focus goes to the first one wrong. The button names the destination.
 * A series name the add can't place (two of yours have it, task 5.19) is said
 * under *Series* the same way, with everything typed kept. An add clears the
 * form, and its *Undo* fills it again through `putBack` (6.111).
 */
export default function ByHand({ ref, target, title: carried, series = "", seriesId, position = "", focusFirstEmpty = false, onSubmit, cancel }: {
  ref?: Ref<ByHandHandle>;
  target: Target;
  /** A search carried over by *Add it by hand*: the caller remounts the form (a new `key`) to carry another. */
  title: string;
  /** A series page's gap row (task 5.9b): *Series* and *#* start filled, as the link carried them. */
  series?: string;
  /** That series' id (task 5.19), for the first book added from here. */
  seriesId?: string;
  position?: string;
  /** On mount, focus goes to the first field with nothing in it, in the form's order. */
  focusFirstEmpty?: boolean;
  /** Sends the book; true once it is added, and the form clears; a refusal goes under its field. */
  onSubmit: (item: HandItem, typed: HandTyped) => Promise<boolean | HandRefused>;
  cancel: React.ReactNode;
}) {
  const [v, setV] = useState<Values>({ ...EMPTY, title: carried, series, position });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [saving, setSaving] = useState(false);
  /** The series the link named, until a book is added: after that the form is a new one, and a name typed is a name. */
  const [from, setFrom] = useState(seriesId === undefined ? null : { id: seriesId, name: series });
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});

  // No dependency list: it reads the fields as they are now.
  useImperativeHandle(ref, () => ({
    putBack(typed) {
      if (Object.values(v).some((s) => s.trim() !== "")) return false;
      setV(typed.v);
      setFrom(typed.from);
      setErrors({});
      return true;
    },
  }));

  // Opened from a gap row, the form is part filled: focus goes to the first field still to type.
  useEffect(() => {
    if (focusFirstEmpty) refs.current[ORDER.find((f) => !v[f])!]?.focus();
    // Once, on mount: typing must not pull focus back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Focus brings the first wrong field on screen, but not the reason under it, which the button bar can cover on a phone.
  useEffect(() => {
    const first = ORDER.find((f) => errors[f]);
    if (first) document.getElementById(`hand-${first}-err`)?.scrollIntoView({ block: "nearest" });
  }, [errors]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const checked = checkHand(v, from);
    if ("errors" in checked) {
      setErrors(checked.errors);
      refs.current[ORDER.find((f) => checked.errors[f])!]?.focus();
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      const done = await onSubmit(checked.item, { v, from });
      if (typeof done === "object") {
        setErrors(done);
        refs.current.series?.focus();
      } else if (done) {
        setV(EMPTY);
        setFrom(null);
        refs.current.title?.focus();
      }
    } finally {
      setSaving(false);
    }
  }

  const field = (f: Field, label: string, opts: { required?: boolean; numeric?: boolean; hint?: string } = {}) => (
    <div className={`hfield hf-${f}`}>
      <label htmlFor={`hand-${f}`} className="add-label">{label}{opts.required ? "" : <span className="opt"> optional</span>}</label>
      <input id={`hand-${f}`} ref={(el) => { refs.current[f] = el; }} className="txt" autoComplete="off"
        inputMode={opts.numeric ? (f === "position" ? "decimal" : "numeric") : undefined}
        aria-required={opts.required || undefined} aria-invalid={errors[f] ? true : undefined}
        aria-describedby={errors[f] ? `hand-${f}-err` : undefined}
        value={v[f]} onChange={(e) => setV((now) => ({ ...now, [f]: e.target.value }))} />
      {errors[f] && <p id={`hand-${f}-err`} className="field-err"><span aria-hidden="true">!</span> {errors[f]}</p>}
    </div>
  );

  return (
    <form className="byhand" onSubmit={submit} noValidate>
      {field("title", "Title", { required: true })}
      {field("author", "Author", { required: true })}
      <div className="hrow">
        {field("series", "Series")}
        {field("position", "#", { numeric: true })}
      </div>
      <div className="hrow">
        {field("pages", "Pages", { numeric: true })}
        {field("words", "Words", { numeric: true })}
      </div>
      <p className="small muted hand-note">
        Saved as entered. Empty fields are filled in later without overwriting your entries.
      </p>
      <div className="actionbar add-bar">
        <div className="add-buttons">
          {cancel}
          <button type="submit" className="btn" aria-disabled={saving || undefined}>{saving ? "Adding…" : addTo(target)}</button>
        </div>
      </div>
    </form>
  );
}
