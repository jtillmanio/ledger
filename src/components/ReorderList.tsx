"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef } from "react";
import { comesBack, useArrival } from "@/components/HandOn";
import Menu, { type MenuItem } from "@/components/Menu";
import { useUndo } from "@/components/Undo";

/** How long a touch holds the handle before the row lifts. */
const LONG_PRESS_MS = 500;
const FINE = "(hover:hover) and (pointer:fine)";
const REDUCE = "(prefers-reduced-motion: reduce)";
/** How near the scrolling box's top or bottom a carried row starts scrolling it, and its fastest step a frame. */
const EDGE = 48;
const MAX_STEP = 12;
/** `focusNext`'s mark for the empty state. */
const EMPTY = Symbol("empty");
/** No `rest`: one array, so the effect that reads it isn't run again by a new one. */
const NO_REST: string[] = [];

/** A lifted row: where it was, the order it was lifted from, and the server's rows then (to see a refresh land mid-lift). */
type Lift<R> = { id: string; from: number; before: R[]; rows: R[] };
/** A row carried by a pointer: where on it the pointer took it, the pointer's last y, and the edge scroll's loop. */
type Drag = { id: string; grab: number; y: number; reduced: boolean; frame?: number; stop?: () => void };

/**
 * A row's top where the layout puts it, in viewport pixels, ignoring any transform on it: the list's box
 * plus the row's offset in it. The drag's offset, the place test and the slide all measure from here, so
 * they stay right while rows slide and the page scrolls.
 */
function layoutTop(li: HTMLElement) {
  const ol = li.parentElement!;
  const top = ol.getBoundingClientRect().top;
  return li.offsetParent === ol ? top + ol.clientTop + li.offsetTop : top + li.offsetTop - ol.offsetTop;
}

/** Puts a carried row under the pointer: a transform, vertical only, kept inside the list's box. */
function putUnder(li: HTMLElement | null | undefined, d: Drag) {
  if (!li || d.reduced) return;
  const ol = li.parentElement!;
  const first = ol.firstElementChild as HTMLElement;
  const last = ol.lastElementChild as HTMLElement;
  const top = Math.min(Math.max(d.y - d.grab, layoutTop(first)), layoutTop(last) + last.offsetHeight - li.offsetHeight);
  li.style.transition = "box-shadow var(--dur-1) var(--ease-out)";
  li.style.transform = `translateY(${top - layoutTop(li)}px)`;
}

/** The nearest ancestor that scrolls vertically, or null for the page. */
function scroller(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === "auto" || overflowY === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

/** The edge scroll's step for a pointer at `y` in a box from `top` to `bottom`: faster the nearer the edge, 0 outside the bands. */
function edgeStep(y: number, top: number, bottom: number) {
  if (y < top + EDGE) return -Math.ceil(MAX_STEP * Math.min(1, (top + EDGE - y) / EDGE));
  if (y > bottom - EDGE) return Math.ceil(MAX_STEP * Math.min(1, (y - bottom + EDGE) / EDGE));
  return 0;
}

/** What a reorderable row needs: a stable id, the name its handle and toasts use, and its stored place. */
export type ReorderRow = { id: string; title: string; ordinal: number };

/** What a move may answer: its own undo, and the toast's detail (*rank 4*). */
export type MoveResult = { undo: () => Promise<void>; detail?: string };

export const REORDER_HELP = "Space lifts a row, arrows move it, Space drops it, Esc cancels. The long-press and drag work too.";

/** A row. When an Undo draws the whole list again (it had emptied), the row's ⋯ takes focus (6.106). */
function Row({ arrival, ...props }: { arrival: string } & ComponentPropsWithoutRef<"li">) {
  const ref = useRef<HTMLLIElement>(null);
  useArrival(arrival, ref, ".rowmenu-btn");
  return <li {...props} ref={ref} />;
}

/**
 * The reorder engine behind the comics Up next queue (task 1.10; mockup `queue`)
 * and each book quarter on the books Up next tab (task 1.9): the one row the
 * dashboard's *Reorder* and the status tab share (M-08). Each row has a drag
 * handle, `<button class="drag">` named *Reorder <title>, position n of N*:
 * Space lifts it, the arrows move it, Space drops it, Esc puts it back, and each
 * step is announced in the live region. A fine pointer drags the handle; touch
 * long-presses it first. A carried row travels under the pointer while the
 * others slide aside (task 6.42, D-224), and near the screen's top or bottom
 * edge it scrolls the page (D-227); under reduced motion rows swap in whole
 * steps, with no slide. The ⋯ menu has *Move to top · Move up · Move down*, and
 * the *Remove* the caller offers. A drop or a menu move writes once and pushes
 * its inverse on the undo stack (task 1.2).
 *
 * The list never moves a row out of itself, so a quarter's lift can't carry a
 * book into another quarter. Positions are places in this list. A drop sends the
 * ordinal of the row it lands on, so a row hidden from this list (a started run
 * between two queued ones) keeps its own ordinal.
 *
 * `move` writes a move to a stored ordinal and rejects when it didn't save. It
 * may answer its own undo (and the toast's detail): Top books (task 3.4b) moves
 * an unranked read in, which has no old rank a second move could go back to.
 * Otherwise the undo moves the row back to the ordinal it came from.
 * `remove` is optional: `run` writes the removal and answers its inverse. Its
 * item is red (`danger`) unless the caller says a removal is no loss (a shelf's
 * *Remove from shelf*, task 5.1b, keeps the book). After a removal focus goes
 * to the next row's ⋯ (the one before when it was last, else `empty`, else
 * `rest`), and after its Undo to the restored row's ⋯ (the UX floor, design
 * § 10), also when the page draws the whole list again.
 * `empty`, when given, is drawn in place of the list once it has no rows.
 * `renderBody` draws what sits between the handle and the menu. `place` names a
 * row's place in its handle (*position 2 of 5*, or Top books' *rank 2*), and
 * `marker` draws a divider or a heading at the top of the row at an index,
 * inside its `<li>`, so the list holds nothing but rows and stays put while a
 * row moves past it.
 */
export default function ReorderList<R extends ReorderRow>({
  rows, move: write, remove: removal, renderBody, scopeLabel = "", label, helpId = "dnd-help",
  help = REORDER_HELP, helpHidden = false, place, marker, empty, rest = NO_REST,
}: {
  rows: R[];
  move: (id: string, toOrdinal: number) => Promise<void | MoveResult>;
  remove?: {
    label: string; toast: (title: string) => string; run: (id: string) => Promise<() => Promise<void>>;
    /** Draw the item red; true unless the removal loses nothing (default true). */
    danger?: boolean;
  };
  renderBody: (row: R, index: number) => React.ReactNode;
  /** Appended to each handle's name: ` in Q1 2027`. */
  scopeLabel?: string;
  /** The list's own name, when the page holds more than one. */
  label?: string;
  /** The ids of this list's help line and live region (`dnd-help`, `dnd-live`): one pair per list on the page. */
  helpId?: string;
  help?: string;
  /** Screen readers only, for a page that holds several lists. */
  helpHidden?: boolean;
  /** A row's place, in its handle's name (`position 2 of 5` unless the caller names it), and then in its menu's too. */
  place?: (row: R, index: number, n: number) => string;
  /** A divider or a heading drawn at the top of the row at `index`; null for none. */
  marker?: (index: number) => React.ReactNode;
  /** Drawn in place of the list when it has no rows (a removal took the last), and focused then. */
  empty?: React.ReactNode;
  /** Selectors inside `main` for focus when a removal took the last row and there is no `empty`, in order. */
  rest?: string[];
}) {
  const router = useRouter();
  const undo = useUndo();
  const [order, setOrder] = useState(rows);
  const liveId = helpId.replace(/help/, "live");
  const [lift, setLift] = useState<Lift<R> | null>(null);
  const [said, setSaid] = useState("");
  const handles = useRef(new Map<string, HTMLButtonElement>());
  // A pressed handle: where it was pressed, where the pointer took its row (`grab`), and the pointer's last y.
  const press = useRef<{ id: string; timer?: ReturnType<typeof setTimeout>; x: number; y: number; grab: number; last: number } | null>(null);
  const drag = useRef<Drag | null>(null);
  // Each row's top on screen just before the order changes, for the slide (FLIP); null when nothing slides.
  const slideFrom = useRef<Map<string, number> | null>(null);
  // Where focus goes once the order on screen changes: a row's ⋯, or the empty state.
  const focusNext = useRef<string | typeof EMPTY | null>(null);
  const emptyEl = useRef<HTMLDivElement>(null);

  // A refresh after a write brings the server's order; take it unless a row is in the air, when the lift's end does.
  const [seen, setSeen] = useState(rows);
  if (rows !== seen) {
    setSeen(rows);
    if (!lift) setOrder(rows);
  }

  // The lifted handle keeps focus while its row moves under it: moving a row
  // can drop focus, so it is put back before the browser paints.
  useLayoutEffect(() => {
    if (lift) handles.current.get(lift.id)?.focus();
  }, [lift, order]);

  // Before the browser paints a new order (or a drop), the carried row goes back under the pointer, and
  // every other row starts from where it was on screen and slides to its new place on the motion tokens
  // (FLIP). The drop and Esc slide the carried row too: into its slot, or back to its place.
  useLayoutEffect(() => {
    const d = drag.current;
    if (d) putUnder(handles.current.get(d.id)?.closest("li"), d);
    const from = slideFrom.current;
    slideFrom.current = null;
    if (!from) return;
    const moved: HTMLElement[] = [];
    for (const [id, el] of handles.current) {
      const li = el.closest("li");
      const was = from.get(id);
      if (!li || was === undefined || d?.id === id) continue;
      const delta = was - layoutTop(li);
      if (Math.abs(delta) < 0.5) {
        // Already in its place (a carried row dropped right on its slot): only its carry's styles go.
        li.style.transition = "";
        li.style.transform = "";
        continue;
      }
      li.style.transition = "none";
      li.style.transform = `translateY(${delta}px)`;
      moved.push(li);
    }
    if (moved.length === 0) return;
    void moved[0].offsetHeight; // the inverted places are laid out before the slide starts
    for (const li of moved) {
      li.style.transition = "";
      li.style.transform = "";
    }
  }, [lift, order]);

  // A list that goes away mid-drag stops its edge scroll.
  useEffect(() => () => { drag.current?.stop?.(); }, []);

  // After a removal or its Undo, before the browser paints.
  useLayoutEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    if (target === EMPTY) {
      let to: HTMLElement | null = emptyEl.current;
      for (const s of rest) to ??= document.querySelector<HTMLElement>(`main ${s}`);
      to?.focus();
    } else handles.current.get(target)?.closest("li")?.querySelector<HTMLElement>(".rowmenu-btn")?.focus();
  }, [order, rest]);

  const n = order.length;
  const placeOf = (r: R, i: number) => (place ? place(r, i, n) : `position ${i + 1} of ${n}`);
  const title = (id: string) => order.find((r) => r.id === id)?.title ?? "";
  const at = (id: string, list = order) => list.findIndex((r) => r.id === id);

  /**
   * The list with one row moved, and every row's ordinal as the write will leave it: the moved row takes the
   * target's, and each it passed shifts by one. A second move, or an undo, before the refresh lands reads these.
   */
  function moveLocal(id: string, to: number, list = order) {
    const from = at(id, list);
    if (from < 0 || to < 0 || to >= list.length || to === from) return list;
    const was = list[from].ordinal, now = list[to].ordinal;
    const next = list.map((r) => {
      if (r.id === id) return { ...r, ordinal: now };
      if (was < now) return r.ordinal > was && r.ordinal <= now ? { ...r, ordinal: r.ordinal - 1 } : r;
      return r.ordinal >= now && r.ordinal < was ? { ...r, ordinal: r.ordinal + 1 } : r;
    });
    const [row] = next.splice(from, 1);
    next.splice(to, 0, row);
    return next;
  }

  /** Write a move: `before` is the order it started from, `to` a place in it. */
  async function commit(id: string, before: R[], to: number) {
    const from = at(id, before);
    if (from === to) return;
    const target = before[to].ordinal;
    const back = before[from].ordinal;
    try {
      const own = await write(id, target);
      undo.push({
        label: `Moved ${title(id)}`, detail: own?.detail ?? `position ${to + 1} of ${before.length}`,
        undo: async () => {
          if (own) await own.undo();
          else await write(id, back);
          setOrder(before);
          router.refresh();
        },
      });
      router.refresh();
    } catch {
      setOrder(before);
      undo.fail({ label: `Couldn't move ${title(id)}. It's back where it was.`, retry: () => {
        setOrder(moveLocal(id, to, before));
        void commit(id, before, to);
      } });
    }
  }

  function move(id: string, to: number) {
    const next = moveLocal(id, to);
    if (next === order) return;
    const before = order;
    setOrder(next);
    void commit(id, before, to);
  }

  async function remove(id: string) {
    if (!removal) return;
    const before = order;
    const name = title(id);
    const i = at(id, before);
    focusNext.current = before[i + 1]?.id ?? before[i - 1]?.id ?? EMPTY;
    setOrder(before.filter((r) => r.id !== id));
    try {
      const inverse = await removal.run(id);
      undo.push({
        label: removal.toast(name),
        undo: async () => {
          await inverse();
          comesBack(`reorder:${helpId}:${id}`);
          focusNext.current = id;
          setOrder(before);
          router.refresh();
        },
      });
      router.refresh();
    } catch {
      focusNext.current = id;
      setOrder(before);
      undo.fail({ label: `Couldn't remove ${name}.`, retry: () => void remove(id) });
    }
  }

  // --- the slide: rows move on the motion tokens, except under reduced motion ---

  /** Notes each row's top on screen before the order changes, so the next layout slides it from there. */
  function slideNext(reduced: boolean) {
    if (reduced) return;
    slideFrom.current = new Map([...handles.current].flatMap(([id, el]) => {
      const li = el.closest("li");
      return li ? [[id, li.getBoundingClientRect().top] as const] : [];
    }));
  }
  const reducedNow = () => matchMedia(REDUCE).matches;

  // --- the keyboard: Space lifts and drops, arrows move, Esc cancels ---

  function pickUp(id: string) {
    setLift({ id, from: at(id), before: order, rows });
    setSaid(`${title(id)} grabbed. Position ${at(id) + 1} of ${n}. Arrow keys move it, Space drops it, Esc cancels.`);
  }

  /** Ends a pointer's carry, if there is one: its edge scroll stops. Answers it. */
  function endDrag() {
    const d = drag.current;
    d?.stop?.();
    drag.current = null;
    return d;
  }

  /** The order once a lift ends with nothing moved: what it was lifted from, or the refresh that landed meanwhile. */
  const settled = (l: Lift<R>) => (rows !== l.rows ? rows : l.before);

  function drop() {
    if (!lift) return;
    const d = endDrag();
    slideNext(d ? d.reduced : reducedNow());
    const to = at(lift.id);
    setSaid(`${title(lift.id)} dropped. Position ${to + 1} of ${n}.`);
    setLift(null);
    if (to !== lift.from) void commit(lift.id, lift.before, to);
    else setOrder(settled(lift));
  }

  function cancel() {
    if (!lift) return;
    const d = endDrag();
    // A pointer still down after Esc lifts nothing more.
    if (press.current?.timer) clearTimeout(press.current.timer);
    press.current = null;
    slideNext(d ? d.reduced : reducedNow());
    setOrder(settled(lift));
    setSaid(`Reorder cancelled. ${title(lift.id)} is back at position ${lift.from + 1} of ${n}.`);
    setLift(null);
  }

  // The blur check runs a tick later, so it calls the cancel of the latest render.
  const cancelRef = useRef(cancel);
  useLayoutEffect(() => { cancelRef.current = cancel; });

  function onKeyDown(e: React.KeyboardEvent, id: string) {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (lift?.id === id) drop();
      else pickUp(id);
    } else if (lift?.id === id && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const to = at(id) + (e.key === "ArrowDown" ? 1 : -1);
      if (to < 0 || to >= n) return;
      slideNext(reducedNow());
      setOrder(moveLocal(id, to));
      setSaid(`${title(id)}, position ${to + 1} of ${n}.`);
    } else if (lift?.id === id && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }
  }

  /** Tabbing away mid-lift puts the row back; a blur from the row's own move is refocused first. */
  function onBlur(id: string) {
    if (lift?.id !== id || press.current) return;
    setTimeout(() => {
      if (document.activeElement !== handles.current.get(id)) cancelRef.current();
    }, 0);
  }

  // --- the pointer: a fine pointer drags the handle; touch long-presses it first ---

  // A press is followed on the window, not by pointer capture: moving the row
  // in the DOM releases a capture, and the drag would lose its moves and its drop.
  // The listeners call the latest render's handlers.
  const pointer = useRef<{ move: (e: PointerEvent, id: string) => void; up: (id: string) => void; follow: (id: string) => void } | null>(null);

  function onPointerDown(e: React.PointerEvent<HTMLButtonElement>, id: string) {
    if (e.button !== 0) return;
    const fine = e.pointerType === "mouse" || (e.pointerType === "pen" && matchMedia(FINE).matches);
    const li = e.currentTarget.closest("li");
    const grab = li ? e.clientY - layoutTop(li) : 0;
    press.current = { id, x: e.clientX, y: e.clientY, grab, last: e.clientY };
    const move = (ev: PointerEvent) => pointer.current?.move(ev, id);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      pointer.current?.up(id);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    if (!fine) {
      press.current.timer = setTimeout(() => {
        if (press.current?.id === id) carry(id, press.current.last);
      }, LONG_PRESS_MS);
    }
  }

  /**
   * Lifts a pressed row under the pointer at `y`. While it is carried, a pointer in the band at the
   * scrolling box's top or bottom (the page's, or a scrolling list's) scrolls it each frame, faster the
   * nearer the edge, and the row follows each step. Reduced motion still scrolls: the scroll is the move.
   */
  function carry(id: string, y: number) {
    const p = press.current;
    // One carry a press: a second move before the lift is drawn mustn't start another.
    if (!p || p.id !== id || drag.current) return;
    const d: Drag = { id, grab: p.grab, y, reduced: reducedNow() };
    const onScroll = () => pointer.current?.follow(id);
    const tick = () => {
      if (drag.current !== d) return;
      d.frame = requestAnimationFrame(tick);
      const li = handles.current.get(id)?.closest("li");
      if (!li) return;
      const box = scroller(li);
      const edges = box ? box.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
      const step = edgeStep(d.y, edges.top, edges.bottom);
      if (step === 0) return;
      // Only while the list goes on past that edge: once its end is on screen the row is at its last
      // place, and scrolling on would carry the page away from the row.
      const ol = li.parentElement!;
      const first = ol.firstElementChild as HTMLElement;
      const last = ol.lastElementChild as HTMLElement;
      if (step > 0 ? layoutTop(last) + last.offsetHeight <= edges.bottom : layoutTop(first) >= edges.top) return;
      const target = box ?? document.scrollingElement ?? document.documentElement;
      const was = target.scrollTop;
      target.scrollBy({ top: step, behavior: "instant" });
      if (target.scrollTop !== was) pointer.current?.follow(id);
    };
    d.stop = () => {
      if (d.frame !== undefined) cancelAnimationFrame(d.frame);
      window.removeEventListener("scroll", onScroll, true);
    };
    window.addEventListener("scroll", onScroll, true);
    d.frame = requestAnimationFrame(tick);
    drag.current = d;
    pickUp(id);
  }

  function onPointerMove(e: PointerEvent, id: string) {
    const p = press.current;
    if (!p || p.id !== id) return;
    p.last = e.clientY;
    if (!lift && !drag.current) {
      // A mouse lifts once it has moved a little; touch waits for the long press.
      if (e.pointerType !== "mouse" || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return;
      carry(id, e.clientY);
      return;
    }
    if (drag.current?.id === id) drag.current.y = e.clientY;
    follow(id);
  }

  /** The carried row goes under the pointer, and to whichever row's middle the pointer has passed. */
  function follow(id: string) {
    const d = drag.current;
    if (!d || d.id !== id || lift?.id !== id) return;
    putUnder(handles.current.get(id)?.closest("li"), d);
    const list = [...handles.current.values()]
      .map((el) => el.closest("li")!)
      .map((li) => ({ top: layoutTop(li), height: li.offsetHeight }))
      .sort((a, b) => a.top - b.top);
    let to = list.findIndex(({ top, height }) => d.y < top + height / 2);
    if (to < 0) to = list.length - 1;
    else if (to > at(id)) to -= 1;
    if (to !== at(id)) {
      slideNext(d.reduced);
      setOrder(moveLocal(id, to));
      setSaid(`${title(id)}, position ${to + 1} of ${n}.`);
    }
  }

  function onPointerUp(id: string) {
    const p = press.current;
    if (p?.timer) clearTimeout(p.timer);
    press.current = null;
    if (lift?.id === id) drop();
    else if (drag.current?.id === id) {
      // Let go before the lift was drawn: nothing moved, so the carry just ends, with no write.
      endDrag();
      setLift(null);
    }
  }
  useLayoutEffect(() => { pointer.current = { move: onPointerMove, up: onPointerUp, follow }; });

  const items = (r: R, i: number): MenuItem[] => [
    ...(i > 0 ? [
      { label: "Move to top", onSelect: () => move(r.id, 0) },
      { label: "Move up", onSelect: () => move(r.id, i - 1) },
    ] : []),
    ...(i < n - 1 ? [{ label: "Move down", onSelect: () => move(r.id, i + 1) }] : []),
    ...(removal ? [{ label: removal.label, danger: removal.danger ?? true, onSelect: () => void remove(r.id) }] : []),
  ];

  if (order.length === 0 && empty !== undefined) {
    return (
      <>
        <div ref={emptyEl} tabIndex={-1} className="reorder-empty">{empty}</div>
        <p id={liveId} className="sr-only" aria-live="assertive">{said}</p>
      </>
    );
  }

  return (
    <>
      <ol className="queue" aria-label={label}>
        {order.map((r, i) => {
          const mark = marker?.(i) ?? null;
          // A list's only row with no *Remove* has nothing to offer (an On deck genre section of one book,
          // task 5.33): no ⋯, rather than one that opens an empty menu.
          const offers = n > 1 || removal !== undefined;
          return (
            <Row key={r.id} arrival={`reorder:${helpId}:${r.id}`} className="qrow" data-lifted={lift?.id === r.id || undefined}
              data-marked={mark ? "" : undefined}>
              {mark}
              <button
                type="button"
                className="drag"
                ref={(el) => { if (el) handles.current.set(r.id, el); else handles.current.delete(r.id); }}
                aria-label={`Reorder ${r.title}, ${placeOf(r, i)}${scopeLabel}`}
                aria-describedby={helpId}
                aria-pressed={lift?.id === r.id}
                onKeyDown={(e) => onKeyDown(e, r.id)}
                onBlur={() => onBlur(r.id)}
                onPointerDown={(e) => onPointerDown(e, r.id)}
                onContextMenu={(e) => e.preventDefault()}
              >
                <span aria-hidden="true">⋮⋮</span>
              </button>
              {renderBody(r, i)}
              {offers && (
                <Menu label={`More for ${r.title}${place ? `, ${place(r, i, n)}` : ""}`} className="rowmenu-btn" items={items(r, i)}>⋯</Menu>
              )}
            </Row>
          );
        })}
      </ol>
      <p id={helpId} className={helpHidden ? "sr-only" : "muted small"}>{help}</p>
      <p id={liveId} className="sr-only" aria-live="assertive">{said}</p>
    </>
  );
}
