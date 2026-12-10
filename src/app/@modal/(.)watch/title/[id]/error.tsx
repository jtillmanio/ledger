"use client";

import { SheetHeading } from "@/components/RouteSheet";

/** The film or show sheet's error state (task 8.4, UX floor): neutral, a grey × and a line, never red; nothing was changed. */
export default function TitleSheetError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="detail">
      <SheetHeading className="detail-title">Watch</SheetHeading>
      <p className="detail-error" role="alert">
        <span aria-hidden="true">×</span> Couldn&apos;t load this title.
      </p>
      <button type="button" className="btn sec" onClick={reset}>Try again</button>
    </div>
  );
}
