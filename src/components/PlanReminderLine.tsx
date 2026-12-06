import Link from "next/link";
import { quarterName } from "@/lib/format";
import { planReminderHref } from "@/lib/inbox";

/**
 * The plan reminder, in the app (task 5.34, TASK-212, D-210, D-105; mockup `bdash`): one grey line in the books
 * dashboard's rollup slot, *Plan Q1 2027 →*, linking to the plan page with the sheet open on that quarter,
 * drawn only while `planReminder` answers a quarter. No push, no nudge copy, never a state colour: it sits after
 * *Coming out*'s line and before the parked review's, as the frame draws it.
 */
export default function PlanReminderLine({ period }: { period: string | null }) {
  if (!period) return null;
  return (
    <p className="plan-line">
      <Link href={planReminderHref(period)} prefetch={false}>Plan {quarterName(period)} <span aria-hidden="true">→</span></Link>
    </p>
  );
}
