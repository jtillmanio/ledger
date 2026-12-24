"use client";

import Stepper from "@/components/Stepper";
import { useUndo } from "@/components/Undo";
import { useSettingsSave } from "@/components/useSettingsSave";
import { PLAN_OPENS_BOUNDS } from "@/lib/plan-open";

/** What the row says under its name: *2 weeks before it starts*, or *On its first day* at 0. */
export const weeksLine = (n: number) => (n === 0 ? "On its first day" : `${n} ${n === 1 ? "week" : "weeks"} before it starts`);

/** The toast after a save: *Open the next quarter 3 weeks before*, *… on its first day*. */
const toastLabel = (n: number) => `Open the next quarter ${n === 0 ? "on its first day" : `${n} ${n === 1 ? "week" : "weeks"} before`}`;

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
  const undo = useUndo();
  const { values: { planOpensWeeks: weeks }, change, restore } = useSettingsSave({ planOpensWeeks: initial }, {
    failed: "Couldn't save Open the next quarter. It's back to what it was.",
    onSaved: (sent, prior) => undo.push({ label: toastLabel(sent.planOpensWeeks!), undo: () => restore(prior) }),
  });

  return (
    <div className="frow plan-opens-row">
      <span className="kv">
        <span className="k">Open the next quarter</span>
        <span className="small faint">{weeksLine(weeks)}</span>
      </span>
      <Stepper label="Weeks before the next quarter" value={weeks} {...PLAN_OPENS_BOUNDS} onChange={(next) => change({ planOpensWeeks: next })} />
    </div>
  );
}
