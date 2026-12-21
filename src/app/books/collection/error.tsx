"use client";

/**
 * Collection's error state (task 5.54, UX floor): a grey ×, never red, with a way to try again. A failed read
 * changes nothing you own or want.
 */
export default function CollectionError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="cp">
      <h1>Collection</h1>
      <p className="plan-error" role="alert">
        <span aria-hidden="true">&times;</span> Couldn&apos;t load your collection.
      </p>
      <button type="button" className="btn sec cp-retry" onClick={reset}>Try again</button>
    </main>
  );
}
