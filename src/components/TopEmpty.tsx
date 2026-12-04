/**
 * Top books with no finished read at all (task 3.4b). Apart from the page so the browser spec can draw its
 * layout (6.36); the page passes the words in, where `docs/review/copy-pass.md` reads them.
 */
export default function TopEmpty({ children }: { children: React.ReactNode }) {
  return (
    <main className="top-page">
      <h1 className="top-head">Top books</h1>
      <div className="top-empty">{children}</div>
    </main>
  );
}
