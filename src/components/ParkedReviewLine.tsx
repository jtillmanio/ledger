import Link from "next/link";

/**
 * The parked review's reminder, in the app (task 5.15, TASK-111, D-105; owner, 2026-11-02; mockup `bdash`):
 * one grey line in a dashboard's rollup slot, *Review 9 parked →*, linking to `/parked`, drawn only when the
 * review is due (`reviewDue`, through `parkedReview`) and this dashboard's medium has something parked. Every
 * dashboard draws it (D-182, task 8.8, TASK-200; frame F4), each with its own medium's `count` and an `href` to
 * that medium's group. No nudge copy, never a state colour: it sits after *Coming out*'s line and before the
 * progress link, as the frame draws it.
 */
export default function ParkedReviewLine({ due, count, href = "/parked" }: { due: boolean; count: number; href?: string }) {
  if (!due || count <= 0) return null;
  return (
    <p className="parked-line">
      <Link href={href} prefetch={false}>Review {count.toLocaleString()} parked <span aria-hidden="true">→</span></Link>
    </p>
  );
}
