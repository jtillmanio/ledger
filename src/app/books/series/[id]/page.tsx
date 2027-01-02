import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeriesBooks from "@/components/SeriesBooks";
import { seriesPage } from "@/db/grouping-queries";
import { seriesToFinish } from "@/db/plan-recipe-queries";
import { readingSettings } from "@/db/shared-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { finishOffer } from "@/lib/finish-series";
import { openQuarter } from "@/lib/plan-open";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "One series · Ledger" };

type Params = { params: Promise<{ id: string }> };

/**
 * One series' page (task 5.9, 2 of 3; mockup `series`): its books in order with their status and dates, the
 * next unread marked, a grey row for each book the series states and your library lacks, and the follow
 * control (`SeriesBooks`). Everything is derived by `seriesPage` and nothing is stored (hard rule 2). A series
 * that isn't there is a 404. *Finish this series* (task 5.63) plans into the quarter you plan now (`openQuarter`).
 */
export default async function SeriesDetailPage({ params }: Params) {
  const { id: raw } = await params;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  const userId = await requireUserId();
  const day = today();
  const [series, toFinish, settings] = await Promise.all([
    seriesPage(userId, id), seriesToFinish(userId, id, day), readingSettings(userId),
  ]);
  if (!series) notFound();
  const offer = finishOffer(toFinish?.books ?? []);
  return <SeriesBooks series={series} finish={offer && { offer, period: openQuarter(day, settings.planOpensWeeks) }} />;
}
