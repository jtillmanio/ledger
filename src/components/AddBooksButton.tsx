"use client";

import { useState } from "react";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { LoadFailed, sheetCode } from "@/components/SheetCode";
import { AddBooksSheetSkeleton } from "@/components/Skeleton";
import type { Target } from "@/lib/book-add";

// Loaded when the sheet opens, not with the page (task 1.30): Search, Paste a list and By hand were
// 9.4 KB of brotli and a script request on every page with this button. The sheet draws its loading
// state meanwhile. test/lazy-imports.test.ts fails if a page reaches them through a static import.
const AddBooks = sheetCode(() => import("@/components/AddBooks"), AddBooksSheetSkeleton);

/**
 * Opens Add books as a sheet over the page (task 1.4c), with its destination
 * chosen: Someday from Books and its *To read* filter; a shelf from a shelf's
 * *+ Add to shelf* (Phase 5); a quarter from the empty Up next's *Plan a book*
 * (task 2.3). The sheet asks for nothing until you use it, and focus comes back
 * here however it closes (docs/04-design.md § 10, *Focus returns where it came
 * from*). The plan picker is a step inside it, which takes the sheet's heading
 * while it is open. If its code can't load, the sheet closes and a line under the button says so (6.107).
 */
export default function AddBooksButton({ target = { kind: "someday" }, label = "Add books", className = "btn sec sm" }: {
  target?: Target;
  label?: string;
  className?: string;
}) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  const [heading, setHeading] = useState("Add books");
  /** The button, once its press couldn't load the sheet; said when that sheet has closed. */
  const [failed, setFailed] = useState<HTMLElement | null>(null);
  function open(from: HTMLElement) {
    setFailed(null);
    setOpener(from);
  }
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" onClick={(e) => open(e.currentTarget)}>
        {label}
      </button>
      {failed && !opener && <LoadFailed what="Add books" to={failed} onRetry={() => open(failed)} />}
      {opener && (
        <Sheet heading={heading} opener={opener} onClose={() => { setOpener(null); setHeading("Add books"); }}>
          <InSheet target={target} onHeading={setHeading} onFail={() => setFailed(opener)} />
        </Sheet>
      )}
    </>
  );
}

function InSheet({ target, onHeading, onFail }: { target: Target; onHeading: (heading: string) => void; onFail: () => void }) {
  const close = useSheetClose();
  return <AddBooks initial={target} close={close} onHeading={onHeading} onFail={() => { onFail(); close(); }} />;
}
