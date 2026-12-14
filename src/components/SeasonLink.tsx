"use client";

import { useLayoutEffect, useRef } from "react";
import Link from "next/link";
import { useSheetNav } from "@/components/RouteSheet";

/** The season link last pressed: the show's sheet puts focus back on it when you come back (D-34, UX floor). */
let opened: string | null = null;

/** A plain left click: the only press that stays in this tab, and so the only one that is a hop. */
export const isPlainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * A show's season row opens that season (task 8.4, TASK-192; F-29, frames B21 and B23): a real link to
 * `/watch/title/{id}/season/{n}`, which over a list opens in this sheet, the show's content swapped for the
 * season's. On the full page, where no sheet is open, it is an ordinary link (a plain anchor: a soft navigation
 * there would be intercepted into a sheet over the page, which is not what a page's link is). Pressing it inside a sheet is one hop (`RouteSheet`:
 * Back and *‹ show* unwind it, a close unwinds it with the sheet). When you come back to the show, focus is on
 * this link again.
 */
export default function SeasonLink({ href, children }: { href: string; children: React.ReactNode }) {
  const nav = useSheetNav();
  const ref = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    if (opened === href && ref.current) {
      opened = null;
      ref.current.focus();
    }
  }, [href]);
  if (!nav) return <a href={href} className="season-link">{children}</a>;
  return (
    <Link ref={ref} href={href} prefetch={false} className="season-link"
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        opened = href;
        nav.hop();
      }}>
      {children}
    </Link>
  );
}
