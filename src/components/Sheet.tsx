"use client";

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";

const CloseContext = createContext<(() => void) | null>(null);

/**
 * What `useSheetClose()` calls below it, for a body drawn somewhere other than a `Sheet`: the
 * book sheet's pane (`RouteSheet`, task 3.5b) gives `MoveBody` its own step back.
 */
export const SheetCloseProvider = CloseContext.Provider;

/**
 * A step inside a sheet that a body opens in its own place (task 5.63, D-34): `open` pushes a history entry, so the
 * browser's Back undoes the step (`onBack`) and leaves the sheet open; `back` takes it from a control, and answers
 * false when no step is open. Closing the sheet leaves every step with it.
 */
type SheetStep = { open: (onBack: () => void) => void; back: () => boolean };
const StepContext = createContext<SheetStep | null>(null);

export function useSheetStep() {
  const step = useContext(StepContext);
  if (!step) throw new Error("useSheetStep needs a <Sheet> above it");
  return step;
}

/** Closes the sheet this is rendered in: for its Cancel, and after a confirm. */
export function useSheetClose() {
  const close = useContext(CloseContext);
  if (!close) throw new Error("useSheetClose needs a <Sheet> above it");
  return close;
}

/**
 * What a sheet makes inert: everything outside it, except what is already
 * inert and the undo toast (`data-over-sheet`), which stays live above a sheet
 * so an add made in one is undone from its toast without closing it (task
 * 1.4c, AC-5). An element holding the toast is not made inert itself, since
 * inert reaches every descendant: its other children are, one level down.
 */
function quietOutside(root: Element, keep: Element | null): Element[] {
  return [...root.children].flatMap((el) => {
    if (el === keep || el.hasAttribute("inert") || el.hasAttribute("data-over-sheet")) return [];
    return el.querySelector("[data-over-sheet]") ? quietOutside(el, keep) : [el];
  });
}

const FOCUSABLE ='a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** The heading a sheet is labelled by and focuses on open (`tabindex="-1"`). */
const HEADING = "[data-sheet-heading]";

/**
 * The focus half of every sheet, `Sheet`'s and the intercepted route's
 * (`RouteSheet`, task 3.5), so the rules stay one behaviour (R1-11, UX-N11):
 * while it is mounted everything outside `host` is `inert` but the undo toast
 * (D-63), the dialog's heading (`[data-sheet-heading]`) takes focus, and on
 * the way out the page comes back and focus returns to `opener`. Answers the
 * dialog's keydown handler: Esc calls `close`, and Tab stays inside, however little is in the sheet: with no
 * control it stays on the heading (a sheet still loading, 6.90).
 */
export function useSheetFocus(
  host: React.RefObject<HTMLElement | null>,
  dialog: React.RefObject<HTMLElement | null>,
  opener: HTMLElement | null,
  close: () => void,
) {
  useLayoutEffect(() => {
    const quiet = quietOutside(document.body, host.current);
    for (const el of quiet) el.setAttribute("inert", "");
    dialog.current?.querySelector<HTMLElement>(HEADING)?.focus();
    return () => {
      for (const el of quiet) el.removeAttribute("inert");
      if (opener?.isConnected) opener.focus();
    };
  }, [host, dialog, opener]);

  return function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "Tab" || !dialog.current) return;
    const at = document.activeElement;
    // A menu or a sheet drawn from this one reaches here through React, not the page: its Tab is its own.
    if (!at || !dialog.current.contains(at)) return;
    const all = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
      // A step that hides the rest of the sheet (Add books' plan picker, task 2.3) leaves it out of the loop.
      .filter((el) => !el.hasAttribute("disabled") && !el.closest("[hidden], [inert]"));
    // A sheet still loading has no control: focus stays on the heading, so Esc is still heard.
    if (all.length === 0) {
      e.preventDefault();
      dialog.current.querySelector<HTMLElement>(HEADING)?.focus();
      return;
    }
    // With nothing further the way the key goes, wrap; else the browser moves, as from the heading to a `lead` above it.
    const first = all[0], last = all.at(-1)!;
    const before = (at.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
    const after = (at.compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    if (e.shiftKey && !before) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && !after) {
      e.preventDefault();
      first.focus();
    }
  };
}

/**
 * The one sheet behaviour every sheet shares (docs/04-design.md § 10, *Focus returns
 * where it came from*, R1-11; UX-N11). Task 1.1 opens the first one; 1.3c, 1.3b,
 * 1.4c, 1.8b and the rest reuse it rather than fixing focus eight times.
 *
 * - It is a dialog labelled by its own heading, which takes focus on open
 *   (`tabindex="-1"`).
 * - Everything else on the page is `inert` while it is open, but for the undo
 *   toast (`quietOutside`), and Tab stays inside.
 * - Esc, the back button and the caller's own Cancel or confirm close it, and
 *   focus goes back to `opener`, the control that opened it.
 * - Back works through a history entry pushed on open (Next 16 keeps native
 *   pushState in step with its router). Closing any other way pops that entry,
 *   so the back button never has a dead press.
 * - Solid `--overlay` over `--scrim`, never glass (STYLE_GUIDE § 8). One sheet
 *   at a time (D-34) is the caller's to keep: it renders one.
 *
 * `onClose` is called once, however the sheet closes; the caller unmounts it.
 * Cancel and a confirm close it through `useSheetClose()`. `lead` is drawn above the heading: a step's way back.
 */
export default function Sheet({ heading, lead, opener, onClose, children }: {
  heading: string;
  lead?: React.ReactNode;
  opener: HTMLElement | null;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const headingId = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  // Refs survive StrictMode's remount, so the history entry is pushed once.
  const pushed = useRef(false);
  const closed = useRef(false);
  const scrimDown = useRef(false);
  /** What undoes each step open now (`useSheetStep`), one history entry each. */
  const steps = useRef<(() => void)[]>([]);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    onCloseRef.current = onClose;
  });

  const close = useCallback(() => {
    if (closed.current) return;
    closed.current = true;
    if (steps.current.length > 0) history.go(-(steps.current.length + 1));
    else if (pushed.current) history.back();
    onCloseRef.current();
  }, []);
  const step = useMemo<SheetStep>(() => ({
    open: (onBack) => {
      history.pushState(history.state, "");
      steps.current.push(onBack);
    },
    back: () => {
      if (steps.current.length === 0) return false;
      history.back();
      return true;
    },
  }), []);

  // The page behind goes inert, and the heading takes focus; on the way out
  // the page comes back and focus returns to the opener.
  const onKeyDown = useSheetFocus(host, dialog, opener, close);

  useEffect(() => {
    if (!pushed.current) {
      history.pushState(history.state, "");
      pushed.current = true;
    }
    function onPop() {
      if (closed.current) return;
      const undoStep = steps.current.pop();
      if (undoStep) {
        undoStep();
        return;
      }
      // The browser already took the entry off: nothing to pop.
      closed.current = true;
      onCloseRef.current();
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return createPortal(
    <div ref={host} className="sheet-host">
      {/* Only a press that starts on the scrim closes the sheet: a long-press
          opens it with the finger still down, and that finger's lift must not
          shut it again (task 1.1). */}
      <div
        className="scrim"
        aria-hidden="true"
        onPointerDown={() => { scrimDown.current = true; }}
        onClick={() => {
          if (scrimDown.current) close();
          scrimDown.current = false;
        }}
      />
      <div
        ref={dialog}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        onKeyDown={onKeyDown}
      >
        <StepContext.Provider value={step}>
          {lead}
          <h2 id={headingId} tabIndex={-1} data-sheet-heading>{heading}</h2>
          <CloseContext.Provider value={close}>{children}</CloseContext.Provider>
        </StepContext.Provider>
      </div>
    </div>,
    document.body,
  );
}
