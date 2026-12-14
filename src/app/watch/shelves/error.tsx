"use client";

/**
 * Watch Shelves' error state (task 8.6, TASK-202; the UX floor): a neutral line with a grey ×, never red, because
 * nothing destructive happened, and a real *Try again*. A failed read changes nothing.
 */
export default function WatchShelvesError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="shelves-page">
      <h1 className="shelves-head">Shelves</h1>
      <div className="shelves-list">
        <p className="plan-error" role="alert">
          <span aria-hidden="true">×</span> Couldn&apos;t load your shelves.
        </p>
        <button type="button" className="btn sec" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
