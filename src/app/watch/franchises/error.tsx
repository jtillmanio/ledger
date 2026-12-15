"use client";

/**
 * Watch Franchises' error state (task 8.5, TASK-194; the UX floor): a neutral line with a grey ×, never red,
 * because nothing destructive happened, and a real *Try again*. A failed read changes nothing.
 */
export default function WatchFranchisesError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="shelves-page">
      <h1 className="shelves-head">Franchises</h1>
      <div className="shelves-list">
        <p className="plan-error" role="alert">
          <span aria-hidden="true">×</span> Couldn&apos;t load your franchises.
        </p>
        <button type="button" className="btn sec" onClick={reset}>Try again</button>
      </div>
    </main>
  );
}
