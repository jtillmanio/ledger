import { CloseOpener } from "@/components/QuarterCloseSheet";
import { closeLine, type CloseFigures } from "@/lib/quarter-close";

/**
 * The quarter's review, in the app (task 5.35, TASK-214, D-210, D-105; mockup `bdash`): one grey line in the books dashboard's
 * rollup slot, *Close Q4 2026: 3 books left →*, before the plan reminder's, that opens the review's sheet. Drawn only
 * while a book is left to decide (`quarterClose.due`), and not at all when the plan step carries it (`folds`: the plan's
 * line says *· 3 left from Q4*). No push, no nudge copy, never a state colour.
 */
export default function QuarterCloseLine({ close }: { close: CloseFigures }) {
  if (!close.due) return null;
  return (
    <p className="close-line">
      <CloseOpener quarter={close.quarter} className="close-open">{closeLine(close)} <span aria-hidden="true">→</span></CloseOpener>
    </p>
  );
}
