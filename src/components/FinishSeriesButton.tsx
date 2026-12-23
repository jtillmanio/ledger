"use client";

import { lazy, Suspense, useState } from "react";

const FinishSeriesSheet = lazy(() => import("@/components/FinishSeries").then((m) => ({ default: m.FinishSeriesSheet })));

/** *Finish this series* on a series' page (task 5.63, TASK-305): the sheet's code loads on the tap, since the page is measured (0.14e). */
export default function FinishSeriesButton({ series, period, label }: {
  series: { id: string; name: string }; period: string; label: string;
}) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" className="btn sec sm sp-finish" aria-haspopup="dialog" onClick={(e) => setOpener(e.currentTarget)}>{label}</button>
      {opener && (
        <Suspense fallback={null}>
          <FinishSeriesSheet series={series} period={period} opener={opener} onClose={() => setOpener(null)} />
        </Suspense>
      )}
    </>
  );
}
