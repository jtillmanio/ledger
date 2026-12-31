"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useUndo } from "@/components/Undo";
import { franchiseUrl, undoFranchiseChange } from "@/lib/franchise-client";
import { FRANCHISES_API } from "@/lib/franchises";
import { MAX_FIELD } from "@/lib/book-parse";
import { send } from "@/lib/send";

type Option = { id: string; name: string; nestable: boolean };

/**
 * *Edit order*'s panel above the tree (task 8.5, TASK-194; F-52): the franchise's name, edited in place, and
 * *Part of…*, the one franchise it is nested under (or none). Franchises nest one level (2.5d), so the parents
 * offered are the top-level ones other than this one, and a franchise with series of its own can't be nested
 * (the route says so too). The list is read when the panel opens (`GET /api/watch/franchises`), never while the
 * page loads (task 0.9). Each write answers a `change` the toast's Undo sends back (D-231); a refusal (a name
 * that can't be used, a parent that can't be) is a red line under its field, a validation failure (UX floor); any
 * other failure is a toast with *Retry*.
 */
export default function FranchiseEdit({ franchiseId, name, hasParent, hasChildren }: {
  franchiseId: string; name: string; hasParent: boolean; hasChildren: boolean;
}) {
  const router = useRouter();
  const undo = useUndo();
  const id = useId();
  const [text, setText] = useState(name);
  const [why, setWhy] = useState<string | null>(null);
  const [parents, setParents] = useState<Option[] | "loading" | "failed">("loading");
  const [parentWhy, setParentWhy] = useState<string | null>(null);
  const [parent, setParent] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(FRANCHISES_API);
        if (!res.ok) throw new Error(`GET ${FRANCHISES_API} ${res.status}`);
        const { franchises } = await res.json() as {
          franchises: { id: string; name: string; parentId: string | null; nestable: boolean }[];
        };
        if (!live) return;
        setParents(franchises.filter((f) => f.id !== franchiseId).map((f) => ({ id: f.id, name: f.name, nestable: f.nestable })));
        // The franchise's current parent is read off the page's own props through the list: the child's parentId.
        const self = franchises.find((f) => f.id === franchiseId);
        setParent(self?.parentId ?? "");
      } catch {
        if (live) setParents("failed");
      }
    })();
    return () => { live = false; };
  }, [franchiseId, tries]);

  /** One write of this franchise; null once it is done, or the refusal's reason. `back` runs when it didn't save,
   * and when its Undo has taken it back. */
  async function save(body: Record<string, unknown>, done: string, again: () => void, back?: () => void): Promise<string | null> {
    setBusy(true);
    try {
      const res = await send(franchiseUrl(franchiseId), "PATCH", body);
      if (!res.ok) return res.error ?? "That can't be changed.";
      undo.push({ label: done, undo: async () => { await undoFranchiseChange(res.body.change); back?.(); router.refresh(); } });
      router.refresh();
      return null;
    } catch {
      back?.();
      undo.fail({ label: "Couldn't save that. Nothing changed.", retry: again });
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function rename(e: React.FormEvent) {
    e.preventDefault();
    const next = text.trim();
    if (busy) return;
    if (!next) {
      setWhy("Give the franchise a name.");
      return;
    }
    if (next === name) return;
    const problem = await save({ name: next }, `Renamed ${name}`, () => void rename(e));
    setWhy(problem);
  }

  async function nest(to: string) {
    if (busy) return;
    setParent(to);
    const problem = await save({ parentId: to === "" ? null : to }, to === "" ? `Took ${name} out of its franchise` : `Nested ${name}`,
      () => void nest(to), () => setParent(parent));
    setParentWhy(problem);
    if (problem) setParent(parent);
  }

  const options = Array.isArray(parents) ? parents.filter((p) => p.nestable) : [];
  const blocked = hasChildren;

  return (
    <div className="fr-edit-panel">
      <form className="fr-rename" onSubmit={(e) => void rename(e)}>
        <label htmlFor={`${id}-name`} className="add-label">Name</label>
        <div className="isearch-row">
          <input id={`${id}-name`} type="text" className="txt" autoComplete="off" spellCheck={false} maxLength={MAX_FIELD}
            value={text} aria-invalid={why ? true : undefined} aria-describedby={why ? `${id}-why` : undefined}
            onChange={(e) => { setText(e.target.value); setWhy(null); }} />
          <button type="submit" className="btn sm" aria-disabled={busy || text.trim() === name ? true : undefined}>Save name</button>
        </div>
        {why && <p id={`${id}-why`} className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
      </form>

      <div className="fr-part">
        <label htmlFor={`${id}-part`} className="add-label">Part of</label>
        {parents === "failed" ? (
          <p className="neutral-error">
            <span aria-hidden="true">×</span> Couldn&apos;t load your franchises.{" "}
            <button type="button" className="linkbtn" onClick={() => { setParents("loading"); setTries((n) => n + 1); }}>Try again</button>
          </p>
        ) : (
          <select id={`${id}-part`} value={parent} disabled={blocked || parents === "loading"}
            aria-invalid={parentWhy ? true : undefined} aria-describedby={`${id}-part-note`}
            onChange={(e) => void nest(e.target.value)}>
            <option value="">None: its own franchise</option>
            {options.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <p id={`${id}-part-note`} className="small muted">
          {blocked
            ? "It has series of its own, and a franchise nests one level only."
            : hasParent
              ? "A series shows as a named group on its franchise’s page."
              : "Nest it under another franchise to make it a series there: one level only."}
        </p>
        {parentWhy && <p className="field-err" role="alert"><span aria-hidden="true">!</span> {parentWhy}</p>}
      </div>
    </div>
  );
}
