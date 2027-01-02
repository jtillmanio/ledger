"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

/** The fade at a cut edge is 20px (`globals.css`); an item brought into view stops clear of it. */
const CLEAR = 24;
/** The box's own padding: with no more than this left to scroll, no item is cut. */
const SLACK = 4;

type Tip = { by: "hover" | "focus"; text: string; top: number };

/** The edges of a scrolling box with more beyond them, as CSS reads them in `data-more`: "up", "down", both or "". */
export function cutEdges(el: HTMLElement): string {
  const below = el.scrollHeight - el.clientHeight - el.scrollTop;
  return [el.scrollTop > SLACK && "up", below > SLACK && "down"].filter(Boolean).join(" ");
}

/** Brings the box's current item clear of the fade, by `scrollTop` alone: `scrollIntoView` could move the page. */
export function showCurrent(el: HTMLElement): void {
  const now = el.querySelector('[aria-current="page"]');
  if (!now || el.clientHeight === 0) return; // no box: nothing to scroll
  const b = el.getBoundingClientRect();
  const r = now.getBoundingClientRect();
  if (r.top < b.top + CLEAR) el.scrollTop += r.top - b.top - CLEAR;
  else if (r.bottom > b.bottom - CLEAR) el.scrollTop += r.bottom - b.bottom + CLEAR;
}

// The server has no layout to read: there the effect is skipped without a warning.
const useBrowserLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The middle of the desktop nav: the media, their items, Inbox and Progress. On the icon rail in a short window
 * (1024 to 1279px wide, under 808px tall; task 6.47) it is a box that scrolls between the medium switch and
 * Settings. Everywhere else it is `display:contents`, no box at all, and nothing here draws or does anything.
 *
 * - `data-more` names the edges with more items beyond them, which CSS fades.
 * - A scrolling box clips the items' own tooltips (`::after`), and its fade would clip even a fixed one. So the box's
 *   tooltips are drawn after it, level with their item: on hover after --dur-4, on :focus-visible at once.
 * - The rail arrives with the current item in view. It sets `scrollTop`, never `scrollIntoView`, which could move the page.
 */
export default function SideMid({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const over = useRef<Record<Tip["by"], HTMLElement | null>>({ hover: null, focus: null });
  const [more, setMore] = useState("");
  const [tips, setTips] = useState<Tip[]>([]);

  function measure() {
    const el = box.current;
    if (!el) return;
    setMore(cutEdges(el));
    const b = el.getBoundingClientRect();
    // No box: the same empty list each time, so moving over the rail or the sidebar renders nothing.
    if (b.height === 0) return setTips((t) => (t.length === 0 ? t : []));
    setTips((["hover", "focus"] as const).flatMap((by) => {
      const item = over.current[by];
      // The focused item's tooltip is there already: hovering it draws no second one.
      if (!item || (by === "hover" && item === over.current.focus)) return [];
      const r = item.getBoundingClientRect();
      const top = (r.top + r.bottom) / 2;
      // Scrolled out of the box, or no box to be in.
      return top <= b.top || top >= b.bottom ? [] : [{ by, text: item.dataset.tip ?? "", top }];
    }));
  }

  function point(by: Tip["by"], target: EventTarget | null) {
    over.current[by] = target instanceof Element ? target.closest<HTMLElement>("[data-tip]") : null;
    measure();
  }

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return; // jsdom has none
    const sizes = new ResizeObserver(measure); // it reports once on observing, so this measures on arrival too
    for (const part of [el, ...el.children]) sizes.observe(part);
    return () => sizes.disconnect();
  }, []);

  useBrowserLayoutEffect(() => {
    if (box.current) showCurrent(box.current);
  }, [pathname]);

  return (
    <>
      <div ref={box} className="side-mid" data-more={more || undefined} onScroll={measure}
        onPointerOver={(e) => point("hover", e.target)} onPointerLeave={() => point("hover", null)}
        onFocus={(e) => point("focus", e.target.matches(":focus-visible") ? e.target : null)} onBlur={() => point("focus", null)}>
        {children}
      </div>
      {/* A new element for each item, so each hover waits its own delay. The item's hidden label is its name already. */}
      {tips.map((t) => (
        <span key={`${t.by} ${t.text}`} className="side-tip" data-by={t.by} aria-hidden="true" style={{ top: t.top }}>{t.text}</span>
      ))}
    </>
  );
}
