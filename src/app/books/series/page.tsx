import type { Metadata } from "next";
import SeriesList from "@/components/SeriesList";
import { startedSeriesCount } from "@/db/follow-queries";
import { parseSeriesShow, seriesCounts, seriesList } from "@/db/grouping-queries";
import { requireUserId } from "@/lib/auth";
import { today } from "@/lib/finish-date";
import { parseListSort } from "@/lib/list-sort";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Series · Ledger" };

/**
 * Series (task 5.9, 5.9c; mockup `series`): the series you have started or follow, each with how far through
 * it you are and the next book to read (`SeriesList`), in progress first; *All* is a tap away (`?show=all`,
 * a real link, so a reload and Back keep it). Any other `?show=` reads as *Started*. Nothing here is stored:
 * the counts come from `series_progress` and the next unread from the books themselves (hard rule 2). While any series
 * you were partway through waits for its one review, a grey line leads to it (task 5.37, TASK-218, D-218).
 * *Sort* (task 5.47, D-227 (2)) is `?sort=` and `?dir=` beside `?show=`; one it doesn't know is *In progress first*.
 */
export default async function SeriesPage({ searchParams }: {
  searchParams: Promise<{ show?: string | string[]; sort?: string | string[]; dir?: string | string[] }>;
}) {
  const [asked, userId] = await Promise.all([searchParams, requireUserId()]);
  const show = parseSeriesShow(asked.show);
  const { sort, dir } = parseListSort("series", asked.sort, asked.dir);
  const [series, counts, started] = await Promise.all([
    seriesList(userId, show, sort, dir), seriesCounts(userId), startedSeriesCount(userId, today()),
  ]);
  return <SeriesList series={series} show={show} counts={counts} started={started} sort={sort} dir={dir} />;
}
