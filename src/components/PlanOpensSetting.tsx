"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Stepper from "@/components/Stepper";
import { useUndo } from "@/components/Undo";
import { PLAN_OPENS_BOUNDS } from "@/lib/plan-open";

/** As *Reading pace*'s steppers: one save once the presses stop. */
const SAVE_AFTER_MS = 500;

/** What the row says under its name: *2 weeks before it starts*, or *On its first day* at 0. */
export const weeksLine = (n: number) => (n === 0 ? "On its first day" : `${n} ${n === 1 ? "week" : "weeks"} before it starts`);

/** The toast after a save: *Open the next quarter 3 weeks before*, *… on its first day*. */
const toastLabel = (n: number) => `Open the next quarter ${n === 0 ? "on its first day" : `${n} ${n === 1 ? "week" : "weeks"} before`}`;

async function saveWeeks(weeks: number) {
  const res = await fetch("/api/settings", {
    method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ planOpensWeeks: weeks }), keepalive: true,
  });
  if (!res.ok) throw new Error(`settings PATCH ${res.status}`);
}

/**
 * *Open the next quarter* (task 5.34, TASK-211, D-210; mockup `settings`, *Plan*): how many weeks before the
 * quarter after this one starts it takes books, 0–12, 2 until you choose (`reading_settings.plan_opens_weeks`).
 * A stepper, as *Reading pace* draws one (D-123): a press, a hold or a typed value shows at once, and one save
 * goes out 500 ms after the last change (or as the page is left). A save that lands raises the app's Undo
 * toast, whose Undo puts back the value stored before, and drops the router cache so Plan draws the quarters
 * it opens; a save that fails puts the value back and raises the failed-write line with Retry. Saves go out
 * one at a time, so an older answer never lands over a newer one. Nothing here is red.
 */
export default function PlanOpensSetting({ initial }: { initial: number }) {
  const router = useRouter();
  const undo = useUndo();
  const [weeks, setWeeks] = useState(initial);
  const shown = useRef(initial);
  const saved = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const gone = useRef(false);

  function show(next: number) {
    shown.current = next;
    setWeeks(next);
  }

  async function send() {
    const next = shown.current;
    const prior = saved.current;
    if (next === prior) return;
    try {
      await saveWeeks(next);
    } catch {
      if (shown.current === next) show(prior);
      undo.fail({ label: "Couldn't save Open the next quarter. It's back to what it was.", retry: () => { show(next); save(); } });
      return;
    }
    saved.current = next;
    router.refresh();
    undo.push({
      label: toastLabel(next),
      undo: async () => {
        await saveWeeks(prior);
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
    <div className="frow plan-opens-row">
      <span className="kv">
        <span className="k">Open the next quarter</span>
        <span className="small faint">{weeksLine(weeks)}</span>
      </span>
      <Stepper label="Weeks before the next quarter" value={weeks} {...PLAN_OPENS_BOUNDS} onChange={change} />
    </div>
  );
}
