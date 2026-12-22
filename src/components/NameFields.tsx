"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { MAX_FIELD } from "@/lib/book-parse";

type Field = "title" | "author";
export type Name = { title: string; author: string };
export type NameErrors = Partial<Record<Field, string>>;

const FIELDS: { field: Field; label: string }[] = [{ field: "title", label: "Title" }, { field: "author", label: "Author" }];
const tidy = (s: string) => s.trim().replace(/\s+/g, " ");

/**
 * *Edit title or author* (task 5.56, D-251): two labelled fields, filled in, on a Hardcover result before the add and on
 * a book's sheet. The title takes focus. Enter saves; Esc or *Cancel* leaves the name as it was, and Esc closes only
 * this, not the sheet around it. An empty field says *Title is required* under it, takes focus, and nothing is sent.
 * `errors` are the caller's own refusals, under their field; `failed` is a save that didn't go through, in grey, the
 * text kept and *Save* reading *Retry*. `under` draws something beneath a field (the sheet's *Use Hardcover's*).
 */
export default function NameFields({ name, of, save, saving = false, errors: refused = {}, failed = null, retry = failed !== null, under, onSave, onCancel, onType }: {
  name: Name;
  /** The book, as its row or sheet names it: the form's own name says whose it is. */
  of: string;
  /** The submit button: *Done* before an add, *Save* on the sheet. */
  save: string;
  saving?: boolean;
  errors?: NameErrors;
  failed?: string | null;
  /** Whether *Save* again would try what failed: not when it was a source's name that didn't go through. */
  retry?: boolean;
  under?: (field: Field) => React.ReactNode;
  onSave: (name: Name) => void;
  onCancel: () => void;
  /** Something was typed: the caller's refusal no longer stands. */
  onType?: () => void;
}) {
  const [v, setV] = useState(name);
  const [missing, setMissing] = useState<NameErrors>({});
  const refs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({});
  const uid = useId();
  const errors = { ...refused, ...missing };

  useLayoutEffect(() => {
    const el = refs.current.title;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);

  // A refusal is said under its field, which takes focus, as an empty one does.
  const wrong = refused.title ? "title" : refused.author ? "author" : null;
  useLayoutEffect(() => { if (wrong) refs.current[wrong]?.focus(); }, [wrong]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const typed = { title: tidy(v.title), author: tidy(v.author) };
    const none: NameErrors = {};
    if (!typed.title) none.title = "Title is required";
    if (!typed.author) none.author = "Author is required";
    setMissing(none);
    if (none.title || none.author) {
      refs.current[none.title ? "title" : "author"]?.focus();
      return;
    }
    onSave(typed);
  }

  return (
    <form className="name-form" aria-label={`Edit title or author: ${of}`} noValidate onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }}>
      {FIELDS.map(({ field, label }) => (
        <div key={field} className="hfield">
          <label htmlFor={`${uid}${field}`} className="add-label">{label}</label>
          <input id={`${uid}${field}`} ref={(el) => { refs.current[field] = el; }} type="text" className="txt" autoComplete="off"
            maxLength={MAX_FIELD} value={v[field]} aria-required="true" aria-invalid={errors[field] ? true : undefined}
            aria-describedby={errors[field] ? `${uid}${field}-err` : undefined}
            onChange={(e) => {
              const text = e.target.value;
              setV((now) => ({ ...now, [field]: text }));
              setMissing((now) => ({ ...now, [field]: undefined }));
              onType?.();
            }} />
          {errors[field] && (
            <p id={`${uid}${field}-err`} className="field-err" role="alert"><span aria-hidden="true">!</span> {errors[field]}</p>
          )}
          {under?.(field)}
        </div>
      ))}
      <div className="btnrow name-actions">
        <button type="submit" className="btn sm" aria-disabled={saving || undefined}>{saving ? "Saving…" : retry ? "Retry" : save}</button>
        <button type="button" className="btn sec sm" onClick={onCancel}>Cancel</button>
      </div>
      {failed && <p className="small sheet-reason sheet-error" role="alert"><span aria-hidden="true">×</span> {failed}</p>}
    </form>
  );
}
