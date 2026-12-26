"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useUndo } from "@/components/Undo";
import { undoError } from "@/lib/undo-refusal";

/**
 * The `sessionStorage` key that tells a shelf's page it was just made here (task 5.25): its heading then
 * takes focus (`ShelfHeading`), once, and clears it.
 */
export const MADE_SHELF = "ledger:made-shelf";

/**
 * Which shelves *+ New shelf* makes: a book shelf (task 5.1; `/api/shelves`, its pages under `/books/shelves`) or a
 * title shelf (task 8.6, TASK-202; `/api/watch/shelves`, under `/watch/shelves`, D-229). Same bodies, same answers.
 */
const MEDIUM = {
  books: { api: "/api/shelves", pages: "/books/shelves" },
  titles: { api: "/api/watch/shelves", pages: "/watch/shelves" },
} as const;

/**
 * A shelf's heading takes focus once when *+ New shelf* has just made it (task 5.25): `NewShelf` leaves its id
 * under `MADE_SHELF`, and this clears it. Book shelves' `ShelfHeading` and title shelves' heading both use it.
 */
export function useMadeShelfFocus(shelfId: string, heading: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    let made: string | null = null;
    try {
      made = sessionStorage.getItem(MADE_SHELF);
      if (made === shelfId) sessionStorage.removeItem(MADE_SHELF);
    } catch {
      return;
    }
    if (made === shelfId) heading.current?.focus();
  }, [shelfId, heading]);
}

/**
 * *+ New shelf* (task 5.1; TASK-095's `POST /api/shelves`): a button that opens
 * a name field with *Create* and *Cancel*. A new name makes an empty shelf and
 * goes to its page (task 5.25: a push, so Back is Shelves), whose heading takes
 * focus, and pushes an Undo that removes it again (`DELETE`, refused once it
 * holds a book, a description or a follow); taken on that page, the Undo goes to
 * Shelves in its place, so Back never meets a shelf that is gone. A name you already
 * use, in any case, writes nothing: the reason the route gives sits under the
 * field, which is marked invalid. Any other failure says so with *Retry*
 * (R1-07). `primary` draws the button filled: the empty list's one action. `medium` is which shelves it makes:
 * `titles` on the watch Shelves page (task 8.6), whose name rule is the title shelves' own (D-229).
 */
export default function NewShelf({ primary = false, medium = "books" }: { primary?: boolean; medium?: keyof typeof MEDIUM }) {
  const { api, pages } = MEDIUM[medium];
  const shelfHref = (id: string) => `${pages}/${encodeURIComponent(id)}`;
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
      const res = await fetch(api, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }),
      });
      const body = await res.json().catch(() => ({})) as { shelf?: { id: string; name: string }; error?: string };
      if (res.status === 409 || res.status === 400) {
        setWhy(body.error ?? "That name can't be used.");
        field.current?.focus();
        return;
      }
      if (!res.ok || !body.shelf) throw new Error(`POST ${api} ${res.status}`);
      const made = body.shelf;
      const page = shelfHref(made.id);
      undo.push({
        label: `Made ${made.name}`,
        detail: "a new shelf",
        undo: async () => {
          const gone = await fetch(`${api}/${encodeURIComponent(made.id)}`, { method: "DELETE" });
          if (!gone.ok) throw await undoError(gone);
          if (window.location.pathname === page) router.replace(pages);
          else router.refresh();
        },
      });
      try {
        sessionStorage.setItem(MADE_SHELF, made.id);
      } catch {
        // Storage refused (a private window): the page opens without moving focus.
      }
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
        + New shelf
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
          setWhy("Give the shelf a name.");
          field.current?.focus();
          return;
        }
        if (!busy) void create(name);
      }}
      onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); } }}
    >
      <label htmlFor="new-shelf-name" className="add-label">Shelf name</label>
      <input
        ref={field} id="new-shelf-name" name="name" type="text" className="txt" autoComplete="off" maxLength={300}
        aria-invalid={why ? true : undefined} aria-describedby={why ? "new-shelf-why" : undefined}
        onChange={() => { if (why) setWhy(null); }}
      />
      {/* A name in use is a validation failure, so its line may be red (UX floor), as By hand's is. */}
      {why && <p id="new-shelf-why" className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
        <button type="submit" className="btn" aria-disabled={busy ? true : undefined}>Create</button>
      </div>
    </form>
  );
}
