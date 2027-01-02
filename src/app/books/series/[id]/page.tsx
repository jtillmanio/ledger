import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import SeriesBooks from "@/components/SeriesBooks";
import { seriesPage } from "@/db/grouping-queries";
import { seriesToFinish } from "@/db/plan-recipe-queries";
import { readingSettings } from "@/db/shared-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { finishOffer } from "@/lib/finish-series";
import { openQuarter } from "@/lib/plan-open";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(seriesPage);

async function seriesId({ params }: Params): Promise<string> {
  const { id: raw } = await params;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  return id;
}

export async function generateMetadata(p: Params): Promise<Metadata> {
  const series = await read(await requireUserId(), await seriesId(p));
  return { title: series ? `${series.name} · Ledger` : "Ledger" };
}

/**
 * One series' page (task 5.9, 2 of 3; mockup `series`): its books in order with their status and dates, the
 * next unread marked, a grey row for each book the series states and your library lacks, and the follow
 * control (`SeriesBooks`). Everything is derived by `seriesPage` and nothing is stored (hard rule 2). A series
 * that isn't there is a 404. *Finish this series* (task 5.63) plans into the quarter you plan now (`openQuarter`).
 */
export default async function SeriesDetailPage(p: Params) {
  const id = await seriesId(p);
  const userId = await requireUserId();
  const day = today();
  const [series, toFinish, settings] = await Promise.all([
    read(userId, id), seriesToFinish(userId, id, day), readingSettings(userId),
  ]);
  if (!series) notFound();
  const offer = finishOffer(toFinish?.books ?? []);
  return <SeriesBooks series={series} finish={offer && { offer, period: openQuarter(day, settings.planOpensWeeks) }} />;
}
