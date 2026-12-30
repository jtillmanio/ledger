"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Menu from "@/components/Menu";
import OwnedToggles, { COPIES_ID, CopyRefused, OWNED_COPY, sendCopies, undoCopy, type OwnedCopy } from "@/components/OwnedToggles";
import { useUndo } from "@/components/Undo";
import type { OwnedBookCopy as Copy } from "@/db/book-detail-queries";
import type { CopyChange } from "@/db/book-copy-writes";

const FORMATS = ["physical", "audio"] as const;
/** A copy with no name, as its controls and the toast say it. */
const UNNAMED: Record<OwnedCopy, string> = { physical: "the paper copy", audio: "the audiobook" };
const called = (c: Pick<Copy, "format" | "name">) => c.name ?? UNNAMED[c.format];
/** As the route's own limit (`MAX_FIELD`). */
const NAME_MAX = 300;

/** The copies once `change` is made, or taken back: in the order `bookDetail` answers, by when each was added. */
function applied(copies: readonly Copy[], change: CopyChange, undone: boolean): Copy[] {
  if (change.kind === "rename") {
    const name = undone ? change.prior : change.name;
    return copies.map((c) => (c.id === change.copyId ? { ...c, name } : c));
  }
  const { id, format, name } = change.copy;
  const rest = copies.filter((c) => c.id !== id);
  return (change.kind === "add") === undone ? rest : [...rest, { id, format, name }].sort((a, b) => a.id - b.id);
}

/**
 * The copies you own of a book, on its sheet (task 5.53, TASK-280, D-249; mockup `bookdetail`). With no name on
 * any and at most one of each format it is the two toggles (`OwnedToggles`) and one grey button under them, *Name
 * or add a copy*, which opens the list in their place, or *Add a copy* with none. Once a copy has a name, or a
 * format has two, it is the list: by format, each copy by its name (*No name* without one) and a `⋯` named for it
 * holding *Rename · Remove this copy*, then *Add a copy*. The ebook is Calibre's (D-90), so it is never listed.
 *
 * Each write shows once the server has it, refreshes the page, so the *Owned* line and the Library behind follow,
 * and pushes a toast whose Undo sends the server's own `change` back. A refresh that brings other copies wins.
 * Opened at `#copies` (the Library's *Audiobook copies (2)…*), the list takes focus after the sheet's heading does.
 * Focus returns to the copy's `⋯` from a rename, and to *Add a copy* from an add or once a copy has gone.
 */
export default function BookCopies({ bookId, title, copies }: { bookId: string; title: string; copies: readonly Copy[] }) {
  const router = useRouter();
  const { push, fail } = useUndo();
  const root = useRef<HTMLDivElement>(null);

  // What is drawn: this sheet's own writes at once, then the server's after the refresh.
  const fromServer = JSON.stringify(copies);
  const [seen, setSeen] = useState(fromServer);
  const [mine, setMine] = useState(copies);
  if (fromServer !== seen) {
    setSeen(fromServer);
    setMine(copies);
  }
  const [opened, setOpened] = useState(false);
  // With none left the toggles are back, and a copy one of them adds leaves them there: the list would take the pressed one's place.
  if (opened && mine.length === 0) setOpened(false);
  /** The form open: a copy's rename, by its id, or *Add a copy*. One at a time. */
  const [form, setForm] = useState<number | "add" | null>(null);
  // A copy that goes (its add undone) takes its rename with it.
  if (typeof form === "number" && !mine.some((c) => c.id === form)) setForm(null);

  // Where focus goes once the next render has drawn it: a copy's `⋯`, or *Add a copy*.
  const focusTo = useRef<number | "add" | null>(null);
  useLayoutEffect(() => {
    if (focusTo.current === null) return;
    const at = (key: number | "add") => root.current?.querySelector<HTMLElement>(`[data-copy="${key}"] button`);
    // *Add a copy* is its form while that is open.
    (at(focusTo.current) ?? at("add") ?? root.current?.querySelector<HTMLElement>("form input:not([type=radio])"))?.focus();
    focusTo.current = null;
  });

  // After the sheet's heading, which takes focus in a layout effect as the sheet opens and as its book arrives.
  useEffect(() => {
    if (window.location.hash !== `#${COPIES_ID}`) return;
    root.current?.focus({ preventScroll: true });
    root.current?.scrollIntoView?.({ block: "center" });
  }, []);

  /** A form's save landed: it closes, and another opened meanwhile stays. */
  const closeForm = (which: number | "add") => setForm((f) => (f === which ? null : f));

  function close(to: number | "add") {
    focusTo.current = to;
    setForm(null);
  }

  function saved(change: CopyChange, label: string, to: number | "add") {
    setMine((m) => applied(m, change, false));
    setOpened(true);
    focusTo.current = to;
    router.refresh();
    push({
      label,
      detail: title,
      undo: async () => {
        await undoCopy(change);
        setMine((m) => applied(m, change, true));
        router.refresh();
      },
    });
  }

  async function add(format: OwnedCopy, name: string | null) {
    const { change } = await sendCopies<{ change: CopyChange & { kind: "add" } }>("POST", { bookId, format, name });
    closeForm("add");
    saved(change, `Added ${called(change.copy)}`, "add");
  }

  async function rename(copy: Copy, name: string | null) {
    const { change } = await sendCopies<{ change: CopyChange & { kind: "rename" } }>("PATCH", { copyId: copy.id, name });
    closeForm(copy.id);
    saved(change, change.name === null ? `Took the name off ${called(copy)}` : `Renamed to ${change.name}`, copy.id);
  }

  /** A form open on another copy, or *Add a copy*'s, stays open with what was typed. */
  async function remove(copy: Copy) {
    try {
      const { change } = await sendCopies<{ change: CopyChange }>("PATCH", { copyId: copy.id, remove: true });
      saved(change, `Removed ${called(copy)}`, "add");
    } catch {
      fail({ label: `Couldn't remove ${called(copy)}.`, retry: () => void remove(copy) });
    }
  }

  const several = FORMATS.some((f) => mine.filter((c) => c.format === f).length > 1) || mine.some((c) => c.name !== null);
  const list = form !== null || several || (opened && mine.length > 0);
  const start = (which: number | "add") => setForm(which);

  if (!list) {
    return (
      <div ref={root} id={COPIES_ID} className="copies">
        <OwnedToggles bookId={bookId} title={title} owned={mine.map((c) => c.format)} />
        <span data-copy="add">
          <button type="button" className="btn sec sm" onClick={() => {
            if (mine.length === 0) return start("add");
            focusTo.current = "add";
            setOpened(true);
          }}>
            {mine.length === 0 ? "Add a copy" : "Name or add a copy"}
          </button>
        </span>
      </div>
    );
  }

  return (
    <div ref={root} id={COPIES_ID} className="copies" data-list="" role="group" aria-label={`Your copies of ${title}`} tabIndex={-1}>
      {FORMATS.map((format) => {
        const of = mine.filter((c) => c.format === format);
        return of.length > 0 && (
          <div key={format}>
            <div className="copy-format" aria-hidden="true">{OWNED_COPY[format].short}</div>
            <ul className="copy-list" aria-label={OWNED_COPY[format].short}>
              {of.map((copy) => form === copy.id ? (
                <li key={copy.id} className="copy-rename">
                  <CopyForm copy={copy} save={(_, name) => rename(copy, name)} close={() => close(copy.id)} />
                </li>
              ) : (
                <li key={copy.id} className="copy-row" data-copy={copy.id}>
                  <span className={copy.name === null ? "copy-name copy-none" : "copy-name"}>{copy.name ?? "No name"}</span>
                  <Menu label={`More for ${called(copy)}`} className="copy-more" items={[
                    { label: "Rename", onSelect: () => start(copy.id) },
                    { label: "Remove this copy", onSelect: () => void remove(copy) },
                  ]}>
                    ⋯
                  </Menu>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      {form === "add"
        // The format you own, the audiobook when you own both: the one told apart by who reads it.
        ? <CopyForm first={mine.length === 0 || mine.every((c) => c.format === "physical") ? "physical" : "audio"}
            save={add} close={() => close("add")} />
        : (
          <span data-copy="add" className="copy-add">
            <button type="button" className="btn sec sm" onClick={() => start("add")}>Add a copy</button>
          </span>
        )}
    </div>
  );
}

/**
 * *Add a copy*'s form, or a copy's rename (with `copy`): the format's two choices on an add, the name, *Save* and
 * *Cancel*. A refusal, or a connection that dropped, is said under the field with a grey × (nothing destructive
 * happened), and the text stays; a refused name is not sent again until it changes. Esc and *Cancel* close it,
 * writing nothing, and leave the sheet open; while a save is on its way they wait for it, so its failure has a
 * field to be said under. The form says *I own it* alone: wanting a copy is 5.54's.
 */
function CopyForm({ copy, first = "physical", save, close }: {
  copy?: Copy; first?: OwnedCopy;
  save: (format: OwnedCopy, name: string | null) => Promise<void>;
  close: () => void;
}) {
  const [format, setFormat] = useState<OwnedCopy>(copy?.format ?? first);
  const [name, setName] = useState(copy?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ why: string; refused: boolean } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const id = useId();

  useLayoutEffect(() => {
    const el = field.current!;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, []);

  const cancel = () => { if (!saving) close(); };

  async function submit() {
    if (saving || failed?.refused) return;
    const text = name.trim() || null;
    // Nothing changed is nothing to write: *Save* then closes as *Cancel* does.
    if (copy && text === copy.name) return close();
    setSaving(true);
    setFailed(null);
    try {
      await save(format, text);
    } catch (e) {
      const refused = e instanceof CopyRefused;
      setFailed({ refused, why: refused ? e.message : "The copy didn't save. Check your connection and try again." });
      setSaving(false);
      if (refused) field.current?.focus();
    }
  }

  return (
    <form className={copy ? undefined : "copy-form"} aria-label={copy ? `Rename ${called(copy)}` : "Add a copy"}
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }}>
      {!copy && (
        <>
          <span className="copy-label" id={`${id}format`}>Format</span>
          <div className="opts" role="radiogroup" aria-labelledby={`${id}format`}>
            {FORMATS.map((f) => (
              <label key={f} className="opt">
                <input type="radio" name={`${id}format`} value={f} checked={format === f}
                  onChange={() => { setFormat(f); setFailed(null); }} />
                {OWNED_COPY[f].short}
              </label>
            ))}
          </div>
        </>
      )}
      <label className="copy-label" htmlFor={`${id}name`}>Name {!copy && <span className="copy-none">optional</span>}</label>
      <input ref={field} id={`${id}name`} className="inline-field" value={name} maxLength={NAME_MAX} autoComplete="off"
        aria-label={copy ? `Name of ${called(copy)}` : undefined} aria-describedby={failed ? `${id}why` : undefined}
        onChange={(e) => { setName(e.target.value); setFailed(null); }} />
      {failed && (
        <p id={`${id}why`} className="small sheet-reason sheet-error" role="alert">
          <span aria-hidden="true">×</span> {failed.why}
        </p>
      )}
      <div className="btnrow copy-actions">
        <button type="submit" className="btn sm" aria-disabled={saving || failed?.refused || undefined}>
          {saving ? "Saving…" : failed && !failed.refused ? "Retry" : "Save"}
        </button>
        <button type="button" className="btn sec sm" aria-disabled={saving || undefined} onClick={cancel}>Cancel</button>
      </div>
    </form>
  );
}
