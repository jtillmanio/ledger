"use client";

/**
 * Books' error state (task 6.84, SA-01, UX floor): for the books screens with none of their own, neutral, not
 * red, with a way to try again. It sits below the layout, so the navigation stays. A failed read changes nothing.
 */
export default function BooksError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main>
      <h1>Books</h1>
      <p className="plan-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load your books.
      </p>
      <button type="button" className="btn sec" onClick={retry}>Try again</button>
    </main>
  );
}
