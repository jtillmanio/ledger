"use client";

import { useRef, useState } from "react";
import SourceNameLine from "@/components/SourceNameLine";
import { lineKey, NAMES_ID, type SourceLine } from "@/lib/source-names";

/**
 * *Named differently* on the Calibre page (task 5.56, TASK-290, D-251), where the Inbox's *Book names* row leads: every
 * book whose title or author you typed and Calibre or Hardcover has another for, by title, a line for each source with
 * *Keep mine* and *Use Calibre's* (`SourceNameLine`). The heading counts books. An answered line leaves at once, focus
 * going to the next line's *Keep mine*, else the one before, else the heading; Undo puts it back. With none it says so.
 */
export default function NamedDifferently({ lines }: { lines: SourceLine[] }) {
  const [answered, setAnswered] = useState<string[]>([]);
  const section = useRef<HTMLElement>(null);
  const stored = JSON.stringify(lines);
  const [seen, setSeen] = useState(stored);
  if (stored !== seen) {
    setSeen(stored);
    setAnswered([]);
  }
  const left = lines.filter((l) => !answered.includes(lineKey(l)));
  const books = [...new Set(left.map((l) => l.bookId))];

  function onAnswered(line: SourceLine, authorId?: string | null) {
    // A name taken answers every line of its book; the refresh brings back any that still differs.
    const keys = left.filter((l) => l.bookId === line.bookId && (authorId !== undefined || l.source === line.source)).map(lineKey);
    const verbs = [...section.current?.querySelectorAll<HTMLElement>(".source-verbs button:first-child") ?? []];
    const gone = left.flatMap((l, i) => keys.includes(lineKey(l)) ? [i] : []);
    const next = verbs[gone[gone.length - 1] + 1] ?? verbs[gone[0] - 1] ?? section.current?.querySelector<HTMLElement>("h2");
    next?.focus();
    setAnswered((a) => [...a, ...keys]);
    return () => setAnswered((a) => a.filter((k) => !keys.includes(k)));
  }

  return (
    <section ref={section} aria-labelledby={NAMES_ID}>
      <h2 className="s names-head" id={NAMES_ID} tabIndex={-1}>Named differently <span className="mono n">{books.length}</span></h2>
      {books.length === 0 ? (
        <div className="group"><p className="cnone names-none">No book is named differently.</p></div>
      ) : (
        <>
          <p className="cwhy names-why">Books whose title or author you typed. Keep mine hides a line until the source&apos;s name changes.</p>
          <ul className="group cbooks names">
            {books.map((id) => {
              const its = left.filter((l) => l.bookId === id);
              return (
                <li key={id} data-book={id}>
                  <span className="ctitle">{its[0].title}</span>
                  {its.map((l) => <SourceNameLine key={lineKey(l)} line={l} onAnswered={onAnswered} />)}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
