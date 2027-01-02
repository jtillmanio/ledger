import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SeasonDetail from "@/components/SeasonDetail";
import { watchSeason } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { parseSeasonNumber } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Season · Watch · Ledger" };

/** One season's sheet (task 8.4, TASK-192): the same `SeasonDetail` the full page draws, in the show's sheet
 * in place of the show's content, from the stored rows alone: no TMDB call (ui.md). A season the show doesn't
 * have, a number that isn't one, a film and a removed show are not found. */
export default async function SeasonSheet({ params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  await requireUserId();
  const number = parseSeasonNumber(n);
  const sheet = number === null ? null : await watchSeason(id, number);
  if (!sheet) notFound();
  return <SeasonDetail sheet={sheet} as="sheet" />;
}
