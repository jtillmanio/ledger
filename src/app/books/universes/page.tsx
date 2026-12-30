import type { Metadata } from "next";
import UniversesList from "@/components/UniversesList";
import { parseSeriesShow, universeCounts, universesList } from "@/db/grouping-queries";
import { requireUserId } from "@/lib/auth";
import { parseListSort } from "@/lib/list-sort";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Universes · Ledger" };

/**
 * Universes (task 5.11b; mockup `universes`): the universes you have started or follow, each with how far
 * through it you are, how many series it holds and how you follow it (`UniversesList`), in progress first;
 * *All* is a tap away (`?show=all`, a real link, so a reload and Back keep it). Any other `?show=` reads as
 * *Started*, as the Series page's. Reached from the *Universes* tab on Series. Nothing here is stored: the
 * counts come from `universe_progress` (hard rule 2). *Sort* (task 5.47, D-227 (2)) is `?sort=` and `?dir=` beside
 * `?show=`; one it doesn't know is *In progress first*.
 */
export default async function UniversesPage({ searchParams }: {
  searchParams: Promise<{ show?: string | string[]; sort?: string | string[]; dir?: string | string[] }>;
}) {
  const [asked, userId] = await Promise.all([searchParams, requireUserId()]);
  const show = parseSeriesShow(asked.show);
  const { sort, dir } = parseListSort("universes", asked.sort, asked.dir);
  const [universes, counts] = await Promise.all([universesList(userId, show, sort, dir), universeCounts(userId)]);
  return <UniversesList universes={universes} show={show} counts={counts} seriesCount={counts.series} sort={sort} dir={dir} />;
}
