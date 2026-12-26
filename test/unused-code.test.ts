// Task 6.61 (TASK-350): exports only a test called, and props no caller set, don't come back.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it.each([
  ["src/lib/book-review.ts", /\bTHRESHOLD\b/],
  ["src/lib/library-sort.ts", /\breverseName\b/],
  ["src/lib/plan-rail.ts", /\bperiodName\b/],
  ["src/components/Skeleton.tsx", /\bSeasonRowsSkeleton\b/],
  ["src/components/Skeleton.tsx", /function (ListSkeleton|RunSkeleton)\(\{[^}]*\brows\b/],
  ["src/components/CalibreSyncLine.tsx", /\bnow\?/],
  ["src/components/RebalanceSheet.tsx", /RebalanceButton\([^)]*className/],
  ["src/components/ThumbBar.tsx", /function Waiting\([^)]*secondary/],
  ["src/app/globals.css", /\.sk-(pcover|paused|pname|psub)\b/],
])("%s has no %s", (file, gone) => {
  expect(readFileSync(file, "utf8")).not.toMatch(gone);
});
