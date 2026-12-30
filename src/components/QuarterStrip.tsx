import PlanRail from "@/components/PlanRail";
import type { PeriodCapacity, QuarterBlock, UnplannedBook } from "@/db/plan-queries";
import { quarterName } from "@/lib/format";
import { handBlocks, kWords } from "@/lib/plan-rail";

/**
 * *This quarter* (FP-D8; §14.1 Position; task 2.2, 2.2b): the plan rail laid on its side, one
 * quarter wide (M-07). One block per book that counts against the quarter, its width its words
 * against the quarter's capacity; read books fill with `--ready`, the book in hand is outlined in
 * `--brand`, the rest wait in `--sunk`. The dashed rule is capacity, and the part of a block past
 * it is hatched. The figures are 2.1's (`planCapacity`): *3 of 7 read · 615k planned · 760k this
 * quarter*; this quarter's capacity is what is read plus what its days left hold (5.21, D-203), so it says *this
 * quarter*, not *a quarter* (5.27). Past capacity the scale stretches to the plan, the rule moves in, and the figure turns
 * `--blocked` amber with *52k over*: a decision, never red, never "behind" (§12). Once the year is
 * accepted as a stretch year (task 2.7, `settled`) the decision is made: the overage is still drawn,
 * hatched in grey (`--hatch-settled`), and the figure and its badge go grey, since amber means held.
 *
 * A book in hand you didn't plan (`unplanned`, task 5.45b, D-224) takes room here too, so its block comes first: grey, a
 * link to the book, never ringed or hatched. The head says how many, *1 of 4 read · 1 not planned*, so the grey isn't
 * alone in saying it; one of unknown length is counted there and draws no block.
 */
export default function QuarterStrip({ cap, blocks, unplanned = [], inHand, settled = false }: {
  cap: PeriodCapacity; blocks: QuarterBlock[]; unplanned?: UnplannedBook[]; inHand: string | null; settled?: boolean;
}) {
  const name = quarterName(cap.period);
  const over = cap.plannedWords > cap.capacity;
  const past = cap.plannedWords - cap.capacity;
  const summary = cap.books === 0
    ? `${name}: nothing planned, ${kWords(cap.capacity)} this quarter`
    : `${name}: ${cap.readBooks} of ${cap.books} books read, ${kWords(cap.plannedWords)} of ${kWords(cap.capacity)} words planned${over ? `, ${kWords(past)} over${settled ? ", accepted as a stretch year" : ""}` : ""}`;
  return (
    <section className="quarter-slot" aria-labelledby="quarter-head" data-slot="position">
      <div className="slot-head"><h2 id="quarter-head">This quarter</h2></div>
      <div className="qcard">
        <div className="qhead">
          <b>{name}</b>
          {cap.books > 0 && (
            <span className="mono">{cap.readBooks} of {cap.books} read{unplanned.length > 0 && ` · ${unplanned.length} not planned`}</span>
          )}
        </div>
        <PlanRail axis="row" year={cap.year} quarters={[cap]} inHand={inHand} label={summary} settled={settled}
          books={[...handBlocks(unplanned), ...blocks.map((b) => ({ ...b, period: cap.period }))]} />
        <div className="qfigs mono">
          <span className={over && !settled ? "qfig over" : "qfig"}>
            {cap.books === 0 ? "Nothing planned yet" : `${kWords(cap.plannedWords)} planned`}
            {over && <span className={settled ? "bdg dn" : "bdg bl"}>{kWords(past)} over</span>}
          </span>
          <span>{kWords(cap.capacity)} this quarter</span>
        </div>
      </div>
    </section>
  );
}
