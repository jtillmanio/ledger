"use client";

/**
 * Music's error state (task 9.2, TASK-231, the UX floor): a neutral line with a grey ×, never red, because nothing
 * destructive happened, and a real *Try again*. A failed read changes nothing you follow.
 */
export default function MusicError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main>
      <h1>Music</h1>
      <p className="plan-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load Music.
      </p>
      <button type="button" className="btn sec" onClick={retry}>Try again</button>
    </main>
  );
}
