"use client";

import Stepper from "@/components/Stepper";
import { useUndo } from "@/components/Undo";
import { useSettingsSave } from "@/components/useSettingsSave";
import { SUGGEST_AUTHOR_YEARS_BOUNDS } from "@/lib/settings";

/** What the row says under its name: *3 years*, *1 year*. */
export const yearsLine = (n: number) => `${n} ${n === 1 ? "year" : "years"}`;

/** The toast after a save: *Suggest authors read in the past 5 years*, *… past year*. */
const toastLabel = (n: number) => `Suggest authors read in the past ${n === 1 ? "year" : `${n} years`}`;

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
  const undo = useUndo();
  const { values: { suggestAuthorYears: years }, change, restore } = useSettingsSave({ suggestAuthorYears: initial }, {
    failed: "Couldn't save Suggest authors read in the past. It's back to what it was.",
    onSaved: (sent, prior) => undo.push({ label: toastLabel(sent.suggestAuthorYears!), undo: () => restore(prior) }),
  });

  return (
    <div className="frow suggest-years-row">
      <span className="kv">
        <span className="k">Suggest authors read in the past</span>
        <span className="small faint">{yearsLine(years)}</span>
      </span>
      <Stepper label="Years back for authors you've read" value={years} {...SUGGEST_AUTHOR_YEARS_BOUNDS} onChange={(next) => change({ suggestAuthorYears: next })} />
    </div>
  );
}
