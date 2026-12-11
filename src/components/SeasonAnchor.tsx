"use client";

import { useEffect } from "react";

/**
 * Brings `#season-3` into view on a show's sheet or page (task 8.7, TASK-196): where the watch dashboard's
 * *Start S3* lands until the season sheet is built (TASK-192). The router finds no row to scroll to (a sheet's
 * rows stream in after the navigation commits, and the sheet scrolls itself), and the sheet focuses its heading
 * once it opens, so this waits two frames (past the focus) and then scrolls the row into the middle of the view, without moving
 * focus. Draws nothing.
 */
export default function SeasonAnchor() {
  useEffect(() => {
    const { hash } = window.location;
    if (!/^#season-\d+$/.test(hash)) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ block: "center" }));
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
