"use client";

/**
 * The started-series review's error state (task 5.37, TASK-218, UX floor): neutral, not red, with a way to try
 * again. A failed read changes nothing.
 */
export default function StartedError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main>
      <h1>Series you&apos;ve started</h1>
      <p className="plan-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load the series you&apos;ve started.
      </p>
      <button type="button" className="btn sec" onClick={retry}>Try again</button>
    </main>
  );
}
