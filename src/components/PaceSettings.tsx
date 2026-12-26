"use client";

import Stepper from "@/components/Stepper";
import { useSettingsSave } from "@/components/useSettingsSave";
import {
  averageNovels, SETTING_BOUNDS, wordsPerYear, type ReadingSettings, type SettingKey,
} from "@/lib/settings";
import { formatWords } from "@/lib/format";

const ROWS: { key: SettingKey; label: string }[] = [
  { key: "minutesPerDay", label: "Minutes a day" },
  { key: "wordsPerMinute", label: "Words a minute" },
  { key: "wordsPerPage", label: "Words per page" },
];

/**
 * *Reading pace* (task 2.0, F-21): the three steppers and the card that turns them into words a
 * year. A press, a hold or a typed value changes the number at once; `useSettingsSave` sends one save 500 ms after
 * the last change, with only the fields that changed, and whatever is still unsent as the page goes.
 *
 * A save that lands drops the router cache (task 2.0c): capacity is derived from the pace on every render
 * (`plan_capacity`), so Plan and the books dashboard, reached by Back or by the nav, draw the new figure.
 * `router.refresh()` empties the back/forward cache as well as the current route's (Next 16), so one call
 * covers both. A held stepper is one save and so one refresh; a save sent as the screen is left lands
 * on the route the user went to, which is the one refreshed.
 */
export default function PaceSettings({ initial, year }: { initial: ReadingSettings; year: number }) {
  const { values, change } = useSettingsSave<SettingKey>(initial, {
    failed: "Couldn't save your reading pace. It's back to what it was.",
  });

  const words = wordsPerYear(values, year);
  const novels = averageNovels(words);
  return (
    <>
      <div className="group">
        {ROWS.map(({ key, label }) => (
          <div key={key} className="frow">
            <span className="k">{label}</span>
            <Stepper label={label} value={values[key]} {...SETTING_BOUNDS[key]} onChange={(next) => change({ [key]: next })} />
          </div>
        ))}
      </div>
      <div className="group pace-card">
        <p className="frow">
          At {values.minutesPerDay} {values.minutesPerDay === 1 ? "minute" : "minutes"} a day you can read about{" "}
          <b className="mono">{formatWords(words, "card")}</b> words a year &mdash; roughly{" "}
          <b>{novels}</b> average {novels === 1 ? "novel" : "novels"}.
        </p>
      </div>
    </>
  );
}
