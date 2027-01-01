"use client";

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type KeyboardEvent, type RefObject } from "react";
import type { MarkUndo } from "@/lib/mark";

/**
 * A button that goes away hands the keyboard's place on (6.106): when a press made with the keyboard takes its own
 * row off the page, focus goes to the next row's same control, else the one before, else the list's heading or tab.
 * A mouse or finger press moves nothing.
 *
 * To use it: make a `HandOnTo` constant for the kind of control, draw the control as `HandOnButton` (or wrap one
 * that keeps its own ref in `HandOn`) with a `focusId` unique to its row, and call `comesBack(focusId)` in the
 * write's Undo, once it is answered, so focus returns to the row that came back. A heading named in `rest` needs
 * `tabIndex={-1}`.
 */

/** A kind of control that can leave with its row. Always a module constant, never made while rendering. */
export type HandOnTo = {
  /** The rows' same control: drawn as `data-hand-on`. */
  kind: string;
  /** Where focus goes when no row is left: selectors inside `main` (the page, for a control outside it), in order. */
  rest: string[];
};

const CONTROL = "button, a[href]";
const controlIn = (el: HTMLElement, selector = CONTROL) =>
  el.matches(selector) ? el : el.querySelector<HTMLElement>(selector);

/** Where focus could go when `left` leaves: the peers after it, then those before it, nearest first. */
export function places(peers: Iterable<HTMLElement>, left: HTMLElement): HTMLElement[] {
  const after: HTMLElement[] = [];
  const before: HTMLElement[] = [];
  for (const el of peers) {
    if (el === left) continue;
    (left.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING ? after : before).push(el);
  }
  return [...after, ...before.reverse()];
}

/**
 * What made the last press. A button already showing the keyboard's ring keeps `:focus-visible` through a mouse
 * press, so the ring alone doesn't say. An Undo in the toast (F6) can also leave nothing focused, when the row that
 * had focus before it is gone: focus still has to come back then, and only after a key.
 */
let last: "key" | "pointer" | null = null;
if (typeof document !== "undefined") {
  document.addEventListener("keydown", () => { last = "key"; }, true);
  document.addEventListener("pointerdown", () => { last = "pointer"; }, true);
}

/** What the keyboard is on: null after a mouse or finger press, or when nothing has focus. */
function byKeyboard(): HTMLElement | null {
  const el = document.activeElement;
  if (last === "pointer" || !(el instanceof HTMLElement) || el === document.body) return null;
  return el.matches(":focus-visible") ? el : null;
}

const nothingFocused = () => !document.activeElement || document.activeElement === document.body;

/**
 * What an Undo is about to draw again, and what had focus when it ran. It lapses after 5 seconds: a row that
 * never left uses nothing up, and mustn't take focus on a later visit.
 */
let expected: { id: string; held: HTMLElement | null; until: number } | null = null;

/** Call once an Undo has been answered, as the page is read again: the control with this id takes focus when drawn. */
export function comesBack(id: string) {
  const held = byKeyboard();
  expected = held || (last === "key" && nothingFocused()) ? { id, held, until: Date.now() + 5000 } : null;
}

/** A mark's `undo`, with each Undo also sending focus back to the control with this id. */
export const returning = (undo: MarkUndo, id: string): MarkUndo => ({
  fail: undo.fail,
  push: (e) => undo.push({ ...e, undo: async () => { await e.undo(); comesBack(id); } }),
});

/** Takes the focus `comesBack` promised, when the element is drawn or becomes `id`. */
export function useArrival(id: string, ref: RefObject<HTMLElement | null>, selector?: string) {
  useLayoutEffect(() => {
    if (expected?.id !== id || !ref.current) return;
    const { held, until } = expected;
    expected = null;
    if (Date.now() > until) return;
    // You moved on while the page was read: focus stays with you.
    if (!nothingFocused() && document.activeElement !== held) return;
    const to = controlIn(ref.current, selector);
    to?.focus();
    // A closed <details> can't focus what it holds: its summary takes it.
    if (to && document.activeElement !== to) to.closest("details")?.querySelector("summary")?.focus();
  }, [id, ref, selector]);
}

/** The ref for a control that leaves, for a component that can't be drawn as one of the two below. */
export function useHandOn<T extends HTMLElement>(id: string, to: HandOnTo) {
  const ref = useRef<T>(null);
  useArrival(id, ref);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // React runs this before it takes the element off the page, so focus is still on it.
    return () => {
      const held = byKeyboard();
      if (!held || !el.contains(held)) return;
      const main = el.closest<HTMLElement>("main") ?? document.body;
      const next = places(main.querySelectorAll<HTMLElement>(`[data-hand-on="${to.kind}"]`), el);
      queueMicrotask(() => {
        // Still here (StrictMode runs effects twice), the whole page went, or something else took focus.
        if (el.isConnected || !main.isConnected || !nothingFocused()) return;
        const row = next.find((n) => n.isConnected);
        let target = row ? controlIn(row) : null;
        for (const s of to.rest) target ??= main.querySelector<HTMLElement>(s);
        // An Undo pressed before the row had gone still finds its way back.
        if (expected?.held === held) expected.held = target;
        target?.focus();
      });
    };
  }, [to]);
  return ref;
}

/** A held Enter would go on to act on the row focus lands on next. */
export const oncePerPress = (e: KeyboardEvent) => {
  if (e.repeat && e.key === "Enter") e.preventDefault();
};

type HandOnProps = { focusId: string; to: HandOnTo };

/** A row's button that may leave with its row. */
export function HandOnButton({ focusId, to, ...props }: HandOnProps & ComponentPropsWithoutRef<"button">) {
  const ref = useHandOn<HTMLButtonElement>(focusId, to);
  return <button type="button" onKeyDown={oncePerPress} {...props} ref={ref} data-hand-on={to.kind} />;
}

/** The same round a control that keeps its own ref (a row's ⋯ `Menu`). */
export function HandOn({ focusId, to, ...props }: HandOnProps & ComponentPropsWithoutRef<"span">) {
  const ref = useHandOn<HTMLSpanElement>(focusId, to);
  return <span onKeyDown={oncePerPress} {...props} ref={ref} data-hand-on={to.kind} />;
}
