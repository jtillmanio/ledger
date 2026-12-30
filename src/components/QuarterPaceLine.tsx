"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Sheet from "@/components/Sheet";
import { keepQuarterNow, QuarterRebalanceBody, undoKeepQuarterNow } from "@/components/RebalanceSheet";
import type { QuarterPace } from "@/db/plan-queries";
import { quarterName } from "@/lib/format";
import { paceText } from "@/lib/plan-rail";

/**
 * When the quarter you're in won't fit the time left (task 5.27, F-23, D-204; mockups `bdash` and `plan`): one
 * line, under the dashboard's *This quarter* strip and on the plan page's quarter, saying what is left to read
 * against what its days left hold (*172k left to read, about 98k fits by 31 Dec.*). Amber, `.decide`: a decision
 * not made yet, never red and never *behind* (docs/04-design.md § 12). It offers the choice that clears it:
 * *Move the rest…* opens the rebalance sheet on the quarter, *Keep it* settles it to the calm grey
 * `.decide.settled` for the rest of the quarter, with *Undo*. Drawn only when `pace.warn`; the state is the
 * server's (`quarter_keep`), so a reload keeps it.
 */
export default function QuarterPaceLine({ pace }: { pace: QuarterPace }) {
  const router = useRouter();
  const textId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const undo = useRef<HTMLButtonElement>(null);
  const was = useRef(pace.kept);

  // After a keep or its undo the page refreshes: focus goes to the other state's button, as on the year's card.
  useEffect(() => {
    if (was.current === pace.kept) return;
    was.current = pace.kept;
    const at = document.activeElement;
    if (!at || at === document.body || at.closest(".quarter-pace")) (pace.kept ? undo : keep).current?.focus();
  }, [pace.kept]);

  async function run(write: () => Promise<string | null>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    const problem = await write();
    setBusy(false);
    if (problem) setError(problem);
    else router.refresh();
  }

  const name = quarterName(pace.period);
  const kept = pace.kept;
  return (
    <div className={kept ? "decide settled quarter-pace" : "decide quarter-pace"} data-state={kept ? "kept" : "warn"}
      data-period={pace.period}>
      <span className="g" aria-hidden="true">{kept ? "✓" : "?"}</span>
      <div className="dt">
        <p className="dt-text" id={textId}>
          {kept ? <><b>Kept for the rest of {name}.</b> {paceText(pace)}</> : <><b>{paceText(pace)}</b> Move the rest, or keep it.</>}
        </p>
        <div className="btnrow">
          {kept ? (
            <button ref={undo} type="button" className="btn sec sm" aria-describedby={textId}
              aria-disabled={busy || undefined} onClick={() => void run(() => undoKeepQuarterNow(pace.period))}>
              Undo
            </button>
          ) : (
            <>
              <button type="button" className="btn sm" data-rebalance={pace.period} onClick={(e) => setOpener(e.currentTarget)}>
                Move the rest…
              </button>
              <button ref={keep} type="button" className="btn sec sm" aria-describedby={textId} aria-disabled={busy || undefined}
                onClick={() => void run(() => keepQuarterNow(pace.period))}>
                Keep it
              </button>
            </>
          )}
        </div>
        {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      </div>
      {opener && (
        <Sheet heading={`Rebalance ${name}`} opener={opener} onClose={() => setOpener(null)}>
          <QuarterRebalanceBody period={pace.period} />
        </Sheet>
      )}
    </div>
  );
}
