"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import BookPlace from "@/components/BookPlace";
import NameFields, { type Name, type NameErrors } from "@/components/NameFields";
import { SheetHeading } from "@/components/RouteSheet";
import { NameGone, NameRefused, sendName } from "@/components/sendName";
import SourceNameLine from "@/components/SourceNameLine";
import { useUndo } from "@/components/Undo";
import type { SourceName } from "@/db/book-detail-queries";
import { subParts } from "@/lib/format";
import { lineKey, SOURCES, sourceLines, type SourceLine } from "@/lib/source-names";

type Shown = { title: string; author: string | null; authorId: string | null };

/**
 * The book sheet's hero (task 3.5): its cover, title, author and what follows them (`children`), with *Edit title or
 * author* (task 5.56, D-251). The form opens under the hero, at its full width. A save shows the new name at once,
 * refreshes the page behind, and pushes one Undo for both fields, which puts the old name back in both. Under a field
 * that is yours, each source that calls it something else shows its name with *Use Hardcover's* or *Use Calibre's*: the
 * book takes it, and later syncs update it again; Undo puts yours back. A name another book has is refused under the
 * title. A save that fails keeps the text typed, and *Save* becomes *Retry*.
 *
 * With the form closed, each source that calls it something else has a grey line under the hero, *Calibre calls this
 * “…”*, with *Keep mine* and *Use Calibre's* (TASK-290, `SourceNameLine`). *Keep mine* takes the line away until the
 * source's name changes; the form still offers that source's name.
 */
export default function BookName({ bookId, title, author, authorId, names, cover, children }: {
  bookId: string; title: string; author: string | null; authorId: string | null;
  names: SourceName[];
  cover: React.ReactNode;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const { push } = useUndo();
  /** The name a write just left, until the refresh brings it. */
  const [over, setOver] = useState<Shown | null>(null);
  /** The sources' lines a press has answered, until the refresh brings the names without them. */
  const [answered, setAnswered] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<NameErrors>({});
  const [failed, setFailed] = useState<{ why: string; retry: boolean } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);

  // The sources' names too: taking one can leave the author's own spelling as it was.
  const stored = JSON.stringify([title, author, authorId, names]);
  const [seen, setSeen] = useState(stored);
  if (stored !== seen) {
    setSeen(stored);
    setOver(null);
    setAnswered([]);
  }
  const shown: Shown = over ?? { title, author, authorId };

  useLayoutEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    opener.current?.focus();
  }, [editing]);

  function close() {
    refocus.current = true;
    setErrors({});
    setFailed(null);
    setEditing(false);
  }

  /** One name write: `to` is what the book is called once it is done. */
  async function write(body: Record<string, string>, to: Name, label: string) {
    if (saving) return;
    const was = shown;
    setSaving(true);
    setErrors({});
    setFailed(null);
    try {
      const change = await sendName("POST", { bookId, ...body });
      close();
      if (!change) return;
      setOver({ ...to, authorId: change.now.authorId });
      router.refresh();
      push({
        label, detail: to.title,
        undo: async () => {
          await sendName("DELETE", { change });
          setOver(was);
          router.refresh();
        },
      });
    } catch (e) {
      if (e instanceof NameRefused) setErrors({ [e.field]: e.message });
      else if (e instanceof NameGone) setFailed({ why: e.message, retry: false });
      else setFailed({ why: "The name didn't save. Check your connection and try again.", retry: !("use" in body) });
    } finally {
      setSaving(false);
    }
  }

  function save(typed: Name) {
    const changed = {
      ...(typed.title !== shown.title && { title: typed.title }), ...(typed.author !== (shown.author ?? "") && { author: typed.author }),
    };
    // Nothing changed is nothing to write: *Save* then closes as *Cancel* does.
    if (Object.keys(changed).length === 0) return close();
    void write(changed, typed, "title" in changed && "author" in changed ? "Title and author saved" : "title" in changed ? "Title saved" : "Author saved");
  }

  const lines = sourceLines(names.filter((n) => !n.hidden).map((n) => ({ ...n, bookId, title: shown.title })));

  /** A line answered: it goes at once, and focus with it to the hero's own button. A name taken shows; it was every source's difference. */
  function onAnswered(line: SourceLine, authorId?: string | null) {
    const was = shown;
    opener.current?.focus();
    setAnswered((a) => [...a, ...(authorId === undefined ? [line] : lines).map(lineKey)]);
    if (authorId !== undefined) setOver({ title: line.theirs.title ?? was.title, author: line.theirs.author ?? was.author, authorId });
    return () => {
      setAnswered((a) => authorId === undefined ? a.filter((k) => k !== lineKey(line)) : []);
      if (authorId !== undefined) setOver(was);
    };
  }

  const theirs = (field: "title" | "author") => names.filter((n) => n.field === field).map((n) => {
    const source = SOURCES[n.source];
    const to = { title: shown.title, author: shown.author ?? "", [field]: n.theirs };
    return (
      <div key={n.source} className="name-source">
        <span className="small muted">{source}: {n.theirs}</span>
        <button type="button" className="btn sec sm" aria-disabled={saving || undefined}
          onClick={() => void write({ use: n.source, field }, to, `Using ${source}'s ${field}`)}>
          Use {source}&apos;s<span className="sr-only"> {field}</span>
        </button>
      </div>
    );
  });

  return (
    <>
      <div className="detail-hero">
        {cover}
        <div className="detail-meta">
          <SheetHeading className="detail-title">{shown.title}</SheetHeading>
          {/* The author, universe and series each link to their pages (tasks 5.9, 5.11; TASK-125). */}
          {shown.author && (
            <p className="detail-by">
              <BookPlace parts={subParts({ author: shown.author, author_id: shown.authorId, universe: null, series: null, series_position: null })} />
            </p>
          )}
          {children}
          {!editing && (
            <button ref={opener} type="button" className="btn sec sm name-edit" onClick={() => setEditing(true)}>Edit title or author</button>
          )}
        </div>
      </div>
      {!editing && lines.filter((l) => !answered.includes(lineKey(l))).map((l) => (
        <SourceNameLine key={lineKey(l)} line={l} onAnswered={onAnswered} />
      ))}
      {editing && (
        <NameFields name={{ title: shown.title, author: shown.author ?? "" }} of={shown.title} save="Save" saving={saving}
          errors={errors} failed={failed?.why} retry={failed?.retry ?? false} under={theirs} onSave={save}
          // A save that is out finishes first: it can't be taken back, and its answer needs somewhere to be said.
          onCancel={() => { if (!saving) close(); }}
          onType={() => { setErrors({}); setFailed(null); }} />
      )}
    </>
  );
}
