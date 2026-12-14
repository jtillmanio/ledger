"use client";

import { useEffect, useId, useRef, useState } from "react";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { MAX_FIELD } from "@/lib/book-parse";
import { TITLE_SHELVES_API, titlesWord } from "@/lib/title-shelves";

type Shelf = { id: string; name: string; titles: number };

/**
 * The add. Answers null once it is done, or has failed and said so in a toast (the sheet closes either way), or
 * the route's reason a new shelf's name can't be used (409 `taken`), which keeps the sheet open.
 */
export type Send = (to: { shelfId: string } | { newShelf: string }) => Promise<{ refused: string } | null>;

/**
 * *Add these to a shelf…* and *Add to shelf…*, the picker (task 8.6, TASK-202; frame B18,
 * design/MR-B2-Watch-screens-1.dc.html), loaded only when it opens (`AddToTitleShelf`). It is the shared `Sheet`:
 * labelled by its heading, which takes focus; Esc, Back and Cancel close it; focus goes back to the button that
 * opened it (R1-11). It reads your title shelves when it opens (`GET /api/watch/shelves`, never while a page
 * loads, task 0.9): book shelves are never among them (D-229). Each is a radio row with its count, then *New
 * shelf…*, whose name field takes focus. The caption says where the titles go and that the shelf won't follow the
 * list (the roadmap's *A shelf or a view*). The submit names the count and the shelf (*Add 3 to Nolan*); a name
 * already in use is refused under the field, marked invalid (a validation failure, so its line may be red). A
 * failed read is a neutral line with *Try again*.
 */
export default function TitleShelfSheet({ heading, caption, count, opener, onClose, send }: {
  heading: string; caption: string; count: number; opener: HTMLElement; onClose: () => void; send: Send;
}) {
  return (
    <Sheet heading={heading} opener={opener} onClose={onClose}>
      <Picker caption={caption} count={count} send={send} />
    </Sheet>
  );
}

const NEW = "\u0000new";

function Picker({ caption, count, send }: { caption: string; count: number; send: Send }) {
  const close = useSheetClose();
  const id = useId();
  const nameField = useRef<HTMLInputElement>(null);
  const [shelves, setShelves] = useState<Shelf[] | "loading" | "failed">("loading");
  const [choice, setChoice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(TITLE_SHELVES_API);
        if (!res.ok) throw new Error(`GET ${TITLE_SHELVES_API} ${res.status}`);
        const { shelves: got } = await res.json() as { shelves: Shelf[] };
        if (!live) return;
        setShelves(got);
        // With no shelves yet, *New shelf…* is the only choice: chosen, its field ready.
        if (got.length === 0) setChoice(NEW);
      } catch {
        if (live) setShelves("failed");
      }
    })();
    return () => { live = false; };
  }, [tries]);

  useEffect(() => {
    if (choice === NEW && shelves !== "loading" && (shelves === "failed" || shelves.length > 0)) nameField.current?.focus();
  }, [choice, shelves]);

  const list = Array.isArray(shelves) ? shelves : [];
  const picked = list.find((s) => s.id === choice);
  const target = choice === NEW ? name.trim() : picked?.name ?? "";
  const ready = choice === NEW ? target.length > 0 : Boolean(picked);
  const submit = ready ? `Add ${count} to ${target}` : `Add ${count}`;

  async function go() {
    if (busy) return;
    if (choice === NEW && !target) {
      setWhy("Give the shelf a name.");
      nameField.current?.focus();
      return;
    }
    if (!ready) return;
    setBusy(true);
    try {
      const res = await send(choice === NEW ? { newShelf: target } : { shelfId: picked!.id });
      if (res) {
        setWhy(res.refused);
        nameField.current?.focus();
        return;
      }
      close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="shelf-picker" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <p className="lede shelf-picker-cap">{caption}</p>
      <div role="status" aria-live="polite">
        {shelves === "loading" && <p className="small muted">Loading your shelves…</p>}
        {shelves === "failed" && (
          <p className="neutral-error">
            <span aria-hidden="true">×</span> Couldn&apos;t load your shelves.{" "}
            <button type="button" className="linkbtn" onClick={() => { setShelves("loading"); setTries((n) => n + 1); }}>Try again</button>
          </p>
        )}
      </div>
      {shelves !== "loading" && (
        <fieldset className="shelf-picks">
          <legend className="sr-only">Shelf</legend>
          {list.map((s) => (
            <label key={s.id} className="shelf-pick">
              <input type="radio" name={`${id}-shelf`} value={s.id} checked={choice === s.id}
                onChange={() => { setChoice(s.id); setWhy(null); }} />
              <span className="shelf-pick-text">
                <span className="shelf-pick-name">{s.name}</span>
                <span className="shelf-pick-count">{titlesWord(s.titles)}</span>
              </span>
            </label>
          ))}
          <label className="shelf-pick">
            <input type="radio" name={`${id}-shelf`} value="new" checked={choice === NEW}
              onChange={() => { setChoice(NEW); setWhy(null); }} />
            <span className="shelf-pick-text"><span className="shelf-pick-name">New shelf…</span></span>
          </label>
        </fieldset>
      )}
      {choice === NEW && (
        <div className="hfield shelf-picker-name">
          <label htmlFor={`${id}-name`} className="add-label">Shelf name</label>
          <input ref={nameField} id={`${id}-name`} type="text" className="txt" autoComplete="off" spellCheck={false}
            maxLength={MAX_FIELD} value={name}
            aria-invalid={why ? true : undefined} aria-describedby={why ? `${id}-why` : undefined}
            onChange={(e) => { setName(e.target.value); setWhy(null); }} />
          {/* A name in use is a validation failure, so its line may be red (UX floor), as New shelf's is. */}
          {why && <p id={`${id}-why`} className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
        </div>
      )}
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
        <button type="submit" className="btn" aria-disabled={!ready || busy ? true : undefined}
          aria-describedby={ready ? undefined : `${id}-pick`}>{submit}</button>
      </div>
      {!ready && <p id={`${id}-pick`} className="small muted shelf-picker-why">Pick a shelf, or name a new one.</p>}
    </form>
  );
}
