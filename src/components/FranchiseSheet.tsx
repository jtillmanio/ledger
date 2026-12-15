"use client";

import { useEffect, useId, useState } from "react";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { FRANCHISES_API, FRANCHISES_PATH } from "@/lib/franchises";
import Link from "next/link";

type Franchise = { id: string; name: string; parentId: string | null; parentName: string | null; titles: number };

/** The add: null once it is done or has failed and said so in a toast, or the route's reason, which keeps the sheet open. */
type Add = (franchise: { id: string; name: string }) => Promise<{ refused: string } | null>;

/**
 * *Add to franchise…*, the picker (task 8.5, TASK-194; F-52), loaded only when it opens (`AddToFranchise`). The
 * shared `Sheet`: labelled by its heading, which takes focus; Esc, Back and Cancel close it; focus goes back to
 * the button that opened it. It reads your franchises when it opens (`GET /api/watch/franchises`, never while a
 * page loads, task 0.9): a radio row each, a series with its parent's name in grey, with its count. A franchise
 * is made on Franchises, not here, so with none the sheet says so and links there. A failed read is a neutral
 * line with *Try again*. The submit names the franchise (*Add to Star Wars*); a refusal sits under the list.
 */
export default function FranchiseSheet({ name, opener, onClose, add }: {
  name: string; opener: HTMLElement; onClose: () => void; add: Add;
}) {
  return (
    <Sheet heading={`Add ${name} to a franchise`} opener={opener} onClose={onClose}>
      <Picker name={name} add={add} />
    </Sheet>
  );
}

function Picker({ name, add }: { name: string; add: Add }) {
  const close = useSheetClose();
  const id = useId();
  const [list, setList] = useState<Franchise[] | "loading" | "failed">("loading");
  const [choice, setChoice] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const res = await fetch(FRANCHISES_API);
        if (!res.ok) throw new Error(`GET ${FRANCHISES_API} ${res.status}`);
        const { franchises } = await res.json() as { franchises: Franchise[] };
        if (live) setList(franchises);
      } catch {
        if (live) setList("failed");
      }
    })();
    return () => { live = false; };
  }, [tries]);

  const rows = Array.isArray(list) ? list : [];
  const picked = rows.find((f) => f.id === choice);

  async function go() {
    if (busy || !picked) return;
    setBusy(true);
    try {
      const res = await add(picked);
      if (res) {
        setWhy(res.refused);
        return;
      }
      close();
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="shelf-picker fr-picker" onSubmit={(e) => { e.preventDefault(); void go(); }}>
      <p className="lede shelf-picker-cap">
        {name} joins the franchise you pick, in release order and unplaced in story order. A franchise is a fact about the
        work: films and shows both belong.
      </p>
      <div role="status" aria-live="polite">
        {list === "loading" && <p className="small muted">Loading your franchises…</p>}
        {list === "failed" && (
          <p className="neutral-error">
            <span aria-hidden="true">×</span> Couldn&apos;t load your franchises.{" "}
            <button type="button" className="linkbtn" onClick={() => { setList("loading"); setTries((n) => n + 1); }}>Try again</button>
          </p>
        )}
      </div>
      {Array.isArray(list) && list.length === 0 && (
        <p className="small muted">
          You have no franchises yet. <Link href={FRANCHISES_PATH}>Make one on Franchises</Link>, then add this here.
        </p>
      )}
      {rows.length > 0 && (
        <fieldset className="shelf-picks">
          <legend className="sr-only">Franchise</legend>
          {rows.map((f) => (
            <label key={f.id} className="shelf-pick">
              <input type="radio" name={`${id}-franchise`} value={f.id} checked={choice === f.id}
                onChange={() => { setChoice(f.id); setWhy(null); }} />
              <span className="shelf-pick-text">
                <span className="shelf-pick-name">{f.name}{f.parentName && <span className="muted"> · in {f.parentName}</span>}</span>
                <span className="shelf-pick-count">{f.titles === 1 ? "1 title" : `${f.titles} titles`}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {why && <p className="field-err" role="alert"><span aria-hidden="true">!</span> {why}</p>}
      <div className="btnrow">
        <button type="button" className="btn sec" onClick={close}>Cancel</button>
        <button type="submit" className="btn" aria-disabled={!picked || busy ? true : undefined}
          aria-describedby={picked ? undefined : `${id}-pick`}>{picked ? `Add to ${picked.name}` : "Add"}</button>
      </div>
      {!picked && rows.length > 0 && <p id={`${id}-pick`} className="small muted shelf-picker-why">Pick a franchise.</p>}
    </form>
  );
}
