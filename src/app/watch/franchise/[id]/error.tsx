"use client";

import Link from "next/link";
import { FRANCHISES_PATH } from "@/lib/franchises";

/**
 * A franchise page's error state (task 8.5, TASK-194; the UX floor): neutral, not red, with a way to try again
 * and a way back to every franchise. A failed read changes nothing.
 */
export default function FranchiseError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="shelf-page">
      <div className="shelf-head">
        <p className="shelf-back"><Link href={FRANCHISES_PATH}>‹ Franchises</Link></p>
        <h1>Franchise</h1>
      </div>
      <div className="shelf-main">
        <p className="plan-error" role="alert">
          <span aria-hidden="true">×</span> Couldn&apos;t load this franchise.
        </p>
        <button type="button" className="btn sec" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
