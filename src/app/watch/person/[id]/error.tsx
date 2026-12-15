"use client";

import Link from "next/link";

/** A person page's error state (task 8.10, TASK-206; the UX floor): neutral, a grey × and a line, a way to try again
 * and the way back to the list. A failed read changes nothing. */
export default function PersonPageError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="book-page person-page">
      <p className="shelf-back"><Link href="/watch/list">‹ Watch list</Link></p>
      <h1 className="person-name">Person</h1>
      <p className="detail-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load this person.
      </p>
      <button type="button" className="btn sec" onClick={reset}>Try again</button>
    </main>
  );
}
