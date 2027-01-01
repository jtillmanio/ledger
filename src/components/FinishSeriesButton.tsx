"use client";

import { useState } from "react";
import { LoadFailed, sheetCode } from "@/components/SheetCode";

const FinishSeriesSheet = sheetCode(async () => ({ default: (await import("@/components/FinishSeries")).FinishSeriesSheet }));

/** *Finish this series* on a series' page (task 5.63, TASK-305): the sheet's code loads on the tap, since the page is measured (0.14e). */
export default function FinishSeriesButton({ series, period, label }: {
  series: { id: string; name: string }; period: string; label: string;
}) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  /** The button, once what's left of the series couldn't load. */
  const [failed, setFailed] = useState<HTMLElement | null>(null);
  const open = (from: HTMLElement) => {
    setFailed(null);
    setOpener(from);
  };
  return (
    <>
      <button type="button" className="btn sec sm sp-finish" aria-haspopup="dialog" onClick={(e) => open(e.currentTarget)}>{label}</button>
      {failed && <LoadFailed what="what's left of the series" to={failed} onRetry={() => open(failed)} />}
      {opener && (
        <FinishSeriesSheet series={series} period={period} opener={opener} onClose={() => setOpener(null)}
          onFail={() => { setFailed(opener); setOpener(null); }} />
      )}
    </>
  );
}
