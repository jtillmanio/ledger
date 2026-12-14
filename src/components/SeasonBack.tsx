"use client";

import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSheetNav } from "@/components/RouteSheet";
import { isPlainClick } from "@/components/SeasonLink";

/**
 * *‹ {show}* on a season's sheet or page (task 8.4, TASK-192; frames B23–B24, D-34): a real link to the show,
 * named for it (*Back to Andor*), as a pane's back control is. In the route sheet it lives in the sheetbar, where
 * the label was (portaled into the slot `RouteSheet` leaves on a deeper path); on the full page it is the
 * first line of the page, an ordinary link (a plain anchor: a soft navigation there would be intercepted into the
 * show's sheet over the season's page). Pressed in a sheet that got here from the show it is a step back through history
 * (`router.back()`, so Back goes on to unwind the same way); from a sheet that opened on the season (the
 * dashboard's *Start S2*) it pushes the show, one hop, as any route opened inside the sheet does.
 */
export default function SeasonBack({ href, name }: { href: string; name: string }) {
  const nav = useSheetNav();
  const router = useRouter();
  const words = (
    <>
      <span aria-hidden="true">‹</span> <span className="rsheet-back-name">{name}</span>
    </>
  );
  if (!nav) {
    return (
      <p className="season-back">
        <a href={href} className="btn sec sm rsheet-back" aria-label={`Back to ${name}`}>{words}</a>
      </p>
    );
  }
  const link = (
    <Link href={href} prefetch={false} className="btn sec sm rsheet-back" aria-label={`Back to ${name}`}
      onClick={(e) => {
        if (!isPlainClick(e)) return;
        if (nav.hops() > 0) {
          e.preventDefault();
          router.back();
        } else {
          nav.hop();
        }
      }}>
      {words}
    </Link>
  );
  return nav.barSlot ? createPortal(link, nav.barSlot) : null;
}
