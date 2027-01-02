"use client";

import { usePathname } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { mediumOf, type Medium } from "@/lib/last-medium";
import { Icon } from "./Icons";
import { currentItem, inGroup, isOnOrUnder, itemPath, mediumFor, mediumItems, NAV_ITEMS, type NavItem } from "./items";
import { NavLink } from "./NavLink";
import SearchButton from "./SearchButton";
import { cutEdges, showCurrent } from "./SideMid";
import SyncPill from "./SyncPill";

/**
 * The tablet's rail, 768–1023px (D-33; STYLE_GUIDE §14.5, §17.1; frame A8). Every medium fits by
 * name here, so all of them are one tap away (D-178): under the *L*, a `--sunk` well of every built
 * medium, 58 × 46, its icon over an 11px name, the current one a raised `--surface` pill. Then the
 * medium's items, each a 56px target (touch has no tooltips), a rule and the pages across media,
 * Inbox (its count a badge) and Progress under the words *Across media* (5.44); Search and Settings at the foot with sync. In a short
 * window the medium's screens scroll, the current one brought into view and an edge with more beyond
 * it faded (`RailMid`, 6.90), and the rest stays; under 740px tall the whole rail scrolls as
 * one column (globals.css). `inbox` is the server's count, in a Suspense so a
 * cold database never holds a skeleton back. On a screen under no medium (/settings, /progress,
 * /inbox) the items are `lastMedium`'s (the medium visited since the page loaded, `ShellFrame`), else
 * comics'; no medium in the well is current.
 */
export default function NavRail({ items = NAV_ITEMS, inbox, lastMedium = null }: {
  items?: NavItem[]; inbox: React.ReactNode; lastMedium?: Medium | null;
}) {
  const pathname = usePathname();
  const here = mediumOf(pathname);
  const set = mediumItems(items, mediumFor(pathname, lastMedium));
  const now = currentItem(set, pathname);
  const across = useId();
  const item = (i: NavItem, current: boolean) => (
    <NavLink key={i.id} item={i} current={current} className="ri">
      <span className="pill"><Icon name={i.icon} /></span>
      <span className="rl">{i.label}</span>
      {i.id === "inbox" && inbox ? <span className="count">{inbox}</span> : null}
    </NavLink>
  );
  return (
    <nav aria-label="Main" className="rail">
      <span className="rail-word" aria-hidden="true">L</span>
      <div role="group" aria-label="Medium" className="rail-well">
        {inGroup(items, "media").map((m) => (
          <NavLink key={m.id} item={m} current={m.medium === here} className="rw">
            <Icon name={m.icon} />
            <span className="rl">{m.label}</span>
          </NavLink>
        ))}
      </div>
      {/* Only the medium's screens scroll in a short window: what spans media and the foot stay in view
          (under 740px tall the whole rail scrolls instead). */}
      <RailMid pathname={pathname}>
        <div className="rail-group">{set.map((i) => item(i, i === now))}</div>
      </RailMid>
      <div className="rail-rule" aria-hidden="true" />
      {/* The words under the rule (5.44): text, not a link, and the group's name. */}
      <div role="group" aria-labelledby={across} className="rail-group">
        <span id={across} className="rail-across">Across media</span>
        {inGroup(items, "global").map((i) => item(i, pathname === itemPath(i)))}
      </div>
      <span className="grow" />
      <div className="rail-group rail-foot">
        <SearchButton className="ri">
          <span className="pill"><Icon name="search" /></span>
          <span className="rl">Search</span>
        </SearchButton>
        {/* Search is the button above, built or not: the item never draws a second one. */}
        {inGroup(items, "foot").filter((i) => i.id !== "search").map((i) => item(i, isOnOrUnder(i, pathname)))}
      </div>
      <SyncPill />
    </nav>
  );
}

/**
 * The box of the medium's screens, with its own state so a scroll renders it alone. It arrives with the current
 * screen in view and fades an edge with more beyond it (`data-more`, as the desktop icon rail's `SideMid`).
 */
function RailMid({ pathname, children }: { pathname: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState("");

  useLayoutEffect(() => {
    if (box.current) showCurrent(box.current);
  }, [pathname]);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return; // jsdom has none
    // A new size of the box (a tablet turned upright, what is around it settling) can leave the current screen out of
    // it. It reports once on observing, so this measures on arrival too.
    const sizes = new ResizeObserver((entries) => {
      if (entries.some((e) => e.target === el)) showCurrent(el);
      setMore(cutEdges(el));
    });
    for (const part of [el, ...el.children]) sizes.observe(part);
    return () => sizes.disconnect();
  }, []);

  return (
    <div ref={box} className="rail-mid" data-more={more || undefined} onScroll={(e) => setMore(cutEdges(e.currentTarget))}>
      {children}
    </div>
  );
}
