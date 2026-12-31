"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { useUndo } from "@/components/Undo";
import { MAX_FIELD } from "@/lib/book-parse";
import { undoFranchiseChange } from "@/lib/franchise-client";
import { FRANCHISES_API, FRANCHISES_PATH, franchiseHref } from "@/lib/franchises";
import { send } from "@/lib/send";

/**
 * *+ New franchise* (task 8.5, TASK-194; F-52): a button that opens a name field with *Create* and *Cancel*,
 * `NewShelf`'s form for franchises. A name makes an empty franchise (`POST /api/watch/franchises { name }`) and
 * goes to its page, a push so Back is Franchises; its toast's Undo takes it away again (the route refuses once it
 * holds a title or a series, D-231), and from its own page the Undo goes to Franchises, so Back never meets a
 * franchise that is gone. A name the route refuses sits under the field, marked invalid (a validation failure, so
 * red is allowed); any other failure says so with *Retry*. `primary` draws the button filled: the empty list's one
 * action. Franchises may share a name (a TMDB collection's can match one made by hand), so nothing here says
 * *taken*.
 */
export default function NewFranchise({ primary = false }: { primary?: boolean }) {
  const router = useRouter();
  const undo = useUndo();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const back = useRef(false);

  useLayoutEffect(() => {
    if (open) field.current?.focus();
    else if (back.current) {
      back.current = false;
      opener.current?.focus();
    }
  }, [open]);

  function close() {
    back.current = true;
    setWhy(null);
    setOpen(false);
  }

  async function create(name: string) {
    setBusy(true);
    try {
      const res = await send(FRANCHISES_API, "POST", { name });
      if (!res.ok) {
        setWhy(res.error ?? "That name can't be used.");
        field.current?.focus();
        return;
      }
      const id = String(res.body.id);
      const page = franchiseHref(id);
      undo.push({
        label: `Made ${name}`,
        detail: "a new franchise",
        undo: async () => {
          await undoFranchiseChange(res.body.change);
          if (window.location.pathname === page) router.replace(FRANCHISES_PATH);
          else router.refresh();
        },
      });
      router.push(page);
    } catch {
      undo.fail({ label: `Couldn't make ${name}.`, retry: () => void create(name) });
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button ref={opener} type="button" className={primary ? "btn wide" : "btn sec wide"} onClick={() => setOpen(true)}>
        + New franchise
      </button>
    );
  }

  return (
    <form
      className="new-shelf"
      onSubmit={(e) => {
        e.preventDefault();
        const name = field.current?.value.trim() ?? "";
        if (!name) {
          setWhy("Give the franchise a name.");
          field.current?.focus();
          return;
        }
        if (!busy) void create(name);
      }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}
    >
      <label htmlFor="new-franchise-name" className="add-label">Franchise name</label>
      <input
        ref={field} id="new-franchise-name" name="name" type="text" className="txt" autoComplete="off" maxLength={MAX_FIELD}
        aria-invalid={why ? true : undefined} aria-describedby={why ? "new-franchise-why" : undefined}
        onChange={() => { if (why) setWhy(null); }}
      />
      {why && <p id="new-franchise-why" className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
        <button type="submit" className="btn" aria-disabled={busy ? true : undefined}>Create</button>
      </div>
    </form>
  );
}
