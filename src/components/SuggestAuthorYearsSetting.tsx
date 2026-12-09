"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Stepper from "@/components/Stepper";
import { useUndo } from "@/components/Undo";
import { SUGGEST_AUTHOR_YEARS_BOUNDS } from "@/lib/settings";

/** As *Reading pace*'s steppers: one save once the presses stop. */
const SAVE_AFTER_MS = 500;

/** What the row says under its name: *3 years*, *1 year*. */
export const yearsLine = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;

/** The toast after a save: *Suggest authors read in the past 5 years*, *… past year*. */
const toastLabel = (n: number) => `Suggest authors read in the past ${n === 1 ? "year" : `${n} years`}`;

async function saveYears(years: number) {
  const res = await fetch("/api/settings", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ suggestAuthorYears: years }), keepalive: true,
  });
  if (!res.ok) throw new Error(`settings PATCH ${res.status}`);
}

/**
 * *Suggest authors read in the past N years* (task 5.38, TASK-223, D-220; mockup `settings`, *Plan*): how far back
 * an author you've read still counts for the planning sheet's *From authors you've read*, 1–20, 3 until you choose
 * (`reading_settings.suggest_author_years`). A stepper, as *Open the next quarter* draws one (D-123): a press, a hold
 * or a typed value shows at once, and one save goes out 500 ms after the last change (or as the page is left). The
 * stepper clamps to 1–20 and says why at a bound, so nothing out of range is ever sent. A save that lands raises the
 * app's Undo toast, whose Undo puts back the value stored before, and drops the router cache so the sheet draws the
 * group it now holds; a save that fails puts the value back and raises the failed-write line with Retry. Saves go
 * out one at a time, so an older answer never lands over a newer one. Nothing here is red.
 */
export default function SuggestAuthorYearsSetting({ initial }: { initial: number }) {
  const router = useRouter();
  const undo = useUndo();
  const [years, setYears] = useState(initial);
  const shown = useRef(initial);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const gone = useRef(false);

  function show(next: number) {
    shown.current = next;
    setYears(next);
  }

  async function send() {
    const next = shown.current;
    const prior = saved.current;
    if (next === prior) return;
    try {
      await saveYears(next);
    } catch {
      if (shown.current === next) show(prior);
      undo.fail({ label: "Couldn't save Suggest authors read in the past. It's back to what it was.", retry: () => { show(next); save(); } });
      return;
    }
    saved.current = next;
    router.refresh();
    undo.push({
      label: toastLabel(next),
      undo: async () => {
        await saveYears(prior);
        saved.current = prior;
        show(prior);
        router.refresh();
      },
    });
  }

  function save() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    queue.current = queue.current.then(send);
  }

  function change(next: number) {
    show(next);
    if (timer.current) clearTimeout(timer.current);
    if (gone.current || document.visibilityState === "hidden") { save(); return; }
    timer.current = setTimeout(save, SAVE_AFTER_MS);
  }

  // A press inside the 500 ms window is sent when the tab is hidden or the screen unmounts, as PaceSettings does.
  useEffect(() => {
    gone.current = false;
    const flush = () => { if (timer.current) save(); };
    window.addEventListener("pagehide", flush);
    return () => { gone.current = true; window.removeEventListener("pagehide", flush); flush(); };
    // save only reads refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="frow suggest-years-row">
      <span className="kv">
        <span className="k">Suggest authors read in the past</span>
        <span className="small faint">{yearsLine(years)}</span>
      </span>
      <Stepper label="Years back for authors you've read" value={years} {...SUGGEST_AUTHOR_YEARS_BOUNDS} onChange={change} />
    </div>
  );
}
