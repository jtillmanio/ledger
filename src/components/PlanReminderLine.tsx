import Link from "next/link";
import { quarterName } from "@/lib/format";
import { planReminderHref } from "@/lib/inbox";
import { leftFrom, type CloseFigures } from "@/lib/quarter-close";

/**
 * The plan reminder, in the app (task 5.34, TASK-212, D-210, D-105; mockup `bdash`): one grey line in the books
 * dashboard's rollup slot, *Plan Q1 2027 →*, linking to the plan page with the sheet open on that quarter,
 * drawn only while `planReminder` answers a quarter. No push, no nudge copy, never a state colour: it sits after
 * *Coming out*'s line and before the parked review's, as the frame draws it. When the quarter's review is one step with it
 * (task 5.35, TASK-214, `folds`), `close` says so: *Plan Q1 2027 · 2 left from Q4 →*, and the sheet opens on *Left from Q4*.
 */
export default function PlanReminderLine({ period, close = null }: { period: string | null; close?: CloseFigures | null }) {
  if (!period) return null;
  return (
    <p className="plan-line">
      <Link href={planReminderHref(period)} prefetch={false}>
        Plan {quarterName(period)}{close ? ` · ${leftFrom(close)}` : ""} <span aria-hidden="true">→</span>
      </Link>
    </p>
  );
}
