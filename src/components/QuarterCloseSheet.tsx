"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import CloseRows from "@/components/CloseRows";
import Sheet, { useSheetClose } from "@/components/Sheet";
import type { QuarterClose } from "@/db/plan-queries";
import { quarterName } from "@/lib/format";

/**
 * What opens the quarter's review (task 5.35, TASK-214, D-210; mockups `bdash` and `capture`): a button that opens the shared
 * `Sheet`, the dashboard line's face and the Inbox row's. The sheet reads `GET /api/plan/close` when it opens (skeletons while
 * it loads, a neutral error with *Try again*), lists the books carried into the quarter you're in, read only, then the books
 * to decide with their four verbs (`CloseRows`), and says *Nothing left to decide* once the last is decided.
 *
 * The page behind is refreshed when the sheet closes, not after each decision: the last decision turns the review's line and row
 * off, and a refresh while the sheet is open would take the sheet away with them. Focus returns to the opener, or, when the
 * review is done and the refresh is about to take the opener away, to the page's heading.
 */
export function CloseOpener({ quarter, className, children }: { quarter: string; className: string; children: React.ReactNode }) {
  const router = useRouter();
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const changed = useRef(false);
  const done = left === 0;

  const closed = useCallback(() => {
    const finished = done;
    setOpener(null);
    setLeft(null);
    if (changed.current) {
      changed.current = false;
      router.refresh();
    }
    // The line the sheet was opened from goes with the last decision: focus moves to the heading instead.
    if (finished) setTimeout(() => document.querySelector<HTMLElement>("main h1")?.focus(), 0);
  }, [done, router]);

  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={(e) => setOpener(e.currentTarget)}>
        {children}
      </button>
      {opener && (
        <Sheet heading={`Close ${quarterName(quarter)}`} opener={opener} onClose={closed}>
          <ReviewBody onDecided={() => { changed.current = true; }} remaining={setLeft} />
        </Sheet>
      )}
    </>
  );
}

function ReviewBody({ onDecided, remaining }: { onDecided: () => void; remaining: (left: number) => void }) {
  const close = useSheetClose();
  const [review, setReview] = useState<QuarterClose | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    fetch("/api/plan/close", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("close failed"))))
      .then((body: QuarterClose) => { if (live) setReview(body); })
      .catch(() => { if (live) setReview("failed"); });
    return () => { live = false; };
  }, [attempt]);

  return (
    <div className="ps cl">
      {review === null && (
        <div className="ps-loading">
          <span className="sr-only" role="status">Loading the review</span>
          {[0, 1, 2].map((n) => <span key={n} className="sk ps-sk" aria-hidden="true" />)}
        </div>
      )}
      {review === "failed" && (
        <div className="ps-error">
          <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t load the review.</p>
          <button type="button" className="btn sec sm" onClick={() => { setReview(null); setAttempt((n) => n + 1); }}>Try again</button>
        </div>
      )}
      {review && review !== "failed" && (
        <>
          {review.carried.length > 0 && (
            <section className="ps-group cl-carried" aria-labelledby="cl-carried-h">
              <h3 id="cl-carried-h" className="ps-k">Carried into {quarterName(review.into)}</h3>
              <ul className="ps-rows">
                {review.carried.map((b) => (
                  <li key={b.id} className="ps-row"><span className="ps-title">{b.title}</span>{b.author && <span className="ps-sub"> · {b.author}</span>}</li>
                ))}
              </ul>
            </section>
          )}
          <Decide review={review} onDecided={onDecided} remaining={remaining} />
        </>
      )}
      <div className="btnrow ps-foot"><button type="button" className="btn sec" onClick={close}>Done</button></div>
    </div>
  );
}

function Decide({ review, onDecided, remaining }: { review: QuarterClose; onDecided: () => void; remaining: (left: number) => void }) {
  const [left, setLeft] = useState(review.decide.length);
  const tell = useCallback((n: number) => { setLeft(n); remaining(n); }, [remaining]);
  return (
    <section className="ps-group cl-decide" aria-labelledby="cl-decide-h">
      <h3 id="cl-decide-h" className="ps-k">Left from {review.quarter.slice(5)}</h3>
      {review.decide.length === 0 || left === 0 ? (
        <p className="ps-empty-line cl-none" role="status">Nothing left to decide.</p>
      ) : null}
      {review.decide.length > 0 && (
        <CloseRows books={review.decide} into={review.into} quarter={review.quarter} onDecided={onDecided} remaining={tell} />
      )}
    </section>
  );
}
