"use client";

/**
 * The watch list's error state (task 8.3, TASK-187, the UX floor): a neutral line with a grey ×, never red,
 * because nothing destructive happened, and a real *Try again*. A failed read changes nothing you track.
 */
export default function WatchError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main>
      <h1>Watch</h1>
      <p className="plan-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load your films and shows.
      </p>
      <button type="button" className="btn sec" onClick={reset}>Try again</button>
    </main>
  );
}
