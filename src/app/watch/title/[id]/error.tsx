"use client";

/** The film or show page's error state (task 8.4, UX floor): neutral, a grey × and a line, with a way to try again. */
export default function TitlePageError({ retry }: { error: Error; retry: () => void }) {
  return (
    <main className="book-page title-page">
      <h1>Watch</h1>
      <p className="detail-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load this title.
      </p>
      <button type="button" className="btn sec" onClick={retry}>Try again</button>
    </main>
  );
}
