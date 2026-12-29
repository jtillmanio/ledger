// Where the browser suite's time goes, step by step (D-288): a Playwright
// reporter that adds up every step by what it does and the line that asks for
// it, over every test and project. CI's e2e-budget job runs it as it merges the
// shards' reports, and the nightly issue lists the top of it (e2e-budget.mjs).
// A test's own time says which test is slow; this says why. The copy of axe
// put into every page took 6 minutes of the suite, in no test's name (#667).
//
//   E2E_STEPS_OUT=steps.json npx playwright merge-reports --reporter ./scripts/lib/e2e-steps.mjs <blobs>
import { writeFileSync } from "node:fs";

/** The lines kept in a run's record, the costliest first. */
export const STEPS_KEPT = 100;

/** The line a step was asked for from, wherever the run's checkout was: `helpers.ts:41`, `@axe-core/playwright/dist/index.js:254`. */
export function siteOf(location) {
  if (!location) return "Playwright itself";
  const path = location.file.replace(/\\/g, "/").replace(/^.*\/node_modules\//, "").replace(/^.*\/test\/e2e\//, "");
  return `${path}:${location.line}`;
}

export default class StepTimes {
  sites = new Map();

  /** A step's own time: what the steps inside it took is theirs, so nothing counts twice. */
  onStepEnd(_test, _result, step) {
    const inside = step.steps.reduce((ms, s) => ms + Math.max(0, s.duration), 0);
    const ms = Math.max(0, step.duration - inside);
    // `Click getByRole('button', …)` is `Click getByRole`: one line is one row, whatever it was given.
    const name = step.title.replace(/["'`(].*$/s, "").trim();
    const at = siteOf(step.location);
    const site = this.sites.get(`${name} ${at}`) ?? { step: name, at, times: 0, ms: 0, longest: 0 };
    site.times += 1;
    site.ms += ms;
    site.longest = Math.max(site.longest, ms);
    this.sites.set(`${name} ${at}`, site);
  }

  costliest() {
    return [...this.sites.values()].sort((a, b) => b.ms - a.ms).slice(0, STEPS_KEPT);
  }

  onEnd() {
    if (!process.env.E2E_STEPS_OUT) throw new Error("E2E_STEPS_OUT names the file the step times go in.");
    writeFileSync(process.env.E2E_STEPS_OUT, JSON.stringify(this.costliest(), null, 1));
  }

  printsToStdio() {
    return false;
  }
}
