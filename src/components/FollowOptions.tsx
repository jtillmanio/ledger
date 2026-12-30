"use client";

import { useEffect, useRef, useState } from "react";
import { useUndo } from "@/components/Undo";
import type { FollowPassCount, Grouping } from "@/db/follow-queries";
import type { FollowKind, FollowState } from "@/db/follow-writes";
import { followEntry, middle, notFollowing, postFollow, postReread } from "@/lib/follow-offer";

// The middle option reads *On hold* on something part-read (`middle`, task 2.2h, D-118).
const OPTIONS: { state: FollowState | null; label: (g: Grouping) => string }[] = [
  { state: "reading", label: () => "Reading" },
  { state: "tracking", label: (g) => middle(g) },
  { state: null, label: () => "Not following" },
];

/** What can be reread as a pass (task 5.50, D-227 (4)): a series, a subseries or a universe; not an author or a shelf. */
const PASS_KINDS: readonly FollowKind[] = ["series", "subseries", "universe"];

/** Whether a reread pass is on: started, and a live book not DNF still to reread in it (task 5.50). */
export const passOn = (pass: FollowPassCount | null | undefined): pass is FollowPassCount =>
  !!pass && pass.read < pass.total;

/**
 * *Reading · Tracking · Not following* for one thing you can follow (task 2.2c,
 * D-108): a radiogroup of native radios named *Following <name>*, checked as
 * `g.state`. The *Follow…* sheet draws one per grouping; a shelf's page draws
 * its own (task 5.1). With `onReread`, a series, subseries or universe with a
 * live book Read also offers **Reread** below the radios (task 5.50, D-227 (4)):
 * a real button, named *Reread <name>*. While its pass is on, grey text says so
 * in its place, *Rereading · 1 of 3* (*Reread on hold · 1 of 3* while *On hold*),
 * text, never colour alone; once every book is reread, *Reread* is offered again.
 */
export function FollowOptions({ g, onChange, onReread }: {
  g: Grouping; onChange: (state: FollowState | null) => void; onReread?: () => void;
}) {
  const rereads = onReread && PASS_KINDS.includes(g.kind);
  const passText = useRef<HTMLParagraphElement>(null);
  const pressed = useRef(false);
  const showsPass = !!rereads && passOn(g.pass);
  // Reread unmounts its own button; focus moves to the line that takes its place, so a keyboard user
  // stays in the control and hears the pass (the UX floor: focus never falls back to the page).
  useEffect(() => {
    if (showsPass && pressed.current) {
      pressed.current = false;
      passText.current?.focus();
    }
  }, [showsPass]);
  return (
    <>
      <div className="opts" role="radiogroup" aria-label={`Following ${g.name}`}>
        {OPTIONS.map((o) => (
          <label key={o.state ?? "none"} className="opt">
            <input type="radio" name={`follow-${g.kind}-${g.id}`} checked={g.state === o.state}
              onChange={() => onChange(o.state)} />
            {o.label(g)}
          </label>
        ))}
      </div>
      {showsPass && g.pass ? (
        <p className="small muted follow-pass" ref={passText} tabIndex={-1}>
          {g.state === "tracking" ? "Reread on hold" : "Rereading"} · <span className="mono">{g.pass.read} of {g.pass.total}</span>
        </p>
      ) : rereads && g.read > 0 ? (
        <button type="button" className="btn sec sm follow-reread" aria-label={`Reread ${g.name}`}
          onClick={() => { pressed.current = true; onReread?.(); }}>
          Reread
        </button>
      ) : null}
    </>
  );
}

/** Draws a follow: its state and, when given, its reread pass (`undefined` leaves the pass as drawn). */
export type ShowFollow = (g: Grouping, state: FollowState | null, pass?: FollowPassCount | null) => void;

/**
 * A follow change that saves at once and pushes an undo putting back the state
 * it had, row or no row (task 2.2c). `show` draws a state, as chosen, as an undo
 * put it back, or as it was when the write failed. *Not following* on a series,
 * subseries or universe is a stored `off` (D-117); on an author or a shelf it
 * deletes the row. `off` ends a reread pass (task 5.50), and its undo puts the
 * pass's day back with the state.
 */
export function useFollowChange(show: ShowFollow) {
  const { push, fail } = useUndo();
  return async function change(g: Grouping, state: FollowState | null) {
    const stored = state ?? notFollowing(g.kind);
    show(g, state, stored === "off" ? null : undefined);
    try {
      const { prior, priorFrom } = await postFollow(g.kind, g.id, stored);
      push(followEntry(g, stored, prior, (back) => show(g, back, g.pass), { priorFrom }));
    } catch {
      show(g, g.state, g.pass);
      fail({ label: `Couldn't save ${g.name}.`, retry: () => void change(g, state) });
    }
  };
}

/**
 * *Reread* (task 5.50, D-227 (4)): follows the level *Reading* with a pass from today, saved at once, and
 * pushes an undo (*Rereading <name>*) that puts back the state and the day it had, a stored day included.
 * `show` draws the state and the pass the route answered, then the ones put back.
 */
export function useReread(show: ShowFollow) {
  const { push, fail } = useUndo();
  return async function reread(g: Grouping) {
    try {
      const { prior, priorFrom, pass } = await postReread(g);
      show(g, "reading", pass ?? null);
      push(followEntry(g, "reading", prior, (back) => show(g, back, g.pass), { reread: true, priorFrom }));
    } catch {
      fail({ label: `Couldn't start rereading ${g.name}.`, retry: () => void reread(g) });
    }
  };
}

/**
 * The follow control of a page of its own (task 5.1's shelf, task 5.9's series): *Reading · Tracking · Not
 * following* for one `Grouping`, saved at once through `POST /api/follows` with an undo that puts the prior
 * state back (`useFollowChange`, task 2.2c). It holds the state it draws, and takes the server's again when
 * the page hands it a new one (a reload, an undo that revalidates).
 */
export function FollowControl({ grouping }: { grouping: Grouping }) {
  const [g, setG] = useState(grouping);
  const [seen, setSeen] = useState(grouping);
  if (grouping !== seen) {
    setSeen(grouping);
    setG(grouping);
  }
  const show: ShowFollow = (_g, state, pass) => setG((x) => ({ ...x, state, ...(pass === undefined ? {} : { pass }) }));
  const change = useFollowChange(show);
  const reread = useReread(show);
  return <FollowOptions g={g} onChange={(state) => void change(g, state)} onReread={() => void reread(g)} />;
}
