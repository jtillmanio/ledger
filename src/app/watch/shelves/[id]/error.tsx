"use client";

import Link from "next/link";

/**
 * A title shelf's error state (task 8.6, TASK-202; the UX floor): neutral, not red, with a way to try again and a
 * way back to every shelf. A failed read changes nothing.
 */
export default function TitleShelfError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="shelf-page">
      <div className="shelf-head">
        <p className="shelf-back"><Link href="/watch/shelves">‹ Shelves</Link></p>
        <h1>Shelf</h1>
      </div>
      <div className="shelf-main">
        <p className="plan-error" role="alert">
          <span aria-hidden="true">×</span> Couldn&apos;t load this shelf.
        </p>
        <button type="button" className="btn sec" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
