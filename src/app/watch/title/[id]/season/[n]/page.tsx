import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import SeasonDetail from "@/components/SeasonDetail";
import { TmdbCredit } from "@/components/TmdbCredit";
import { watchSeason } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { parseSeasonNumber } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string; n: string }> };

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const readSeason = cache(watchSeason);

async function read({ params }: Params) {
  const { id, n } = await params;
  const number = parseSeasonNumber(n);
  return number === null ? null : readSeason(id, number);
}

export async function generateMetadata(p: Params): Promise<Metadata> {
  await requireUserId();
  const sheet = await read(p);
  return { title: sheet ? `${sheet.title.name} · Season ${sheet.season.number} · Ledger` : "Ledger" };
}

/**
 * A season's full page (task 8.4, TASK-192; docs/04-design.md § 13, D-223, frame B24): `/watch/title/{id}/season/{n}`
 * on a direct load, a refresh or a new tab (`/watch/{id}/season/{n}` sends you here), with the same content as the
 * sheet the show's opens and no sheet chrome, read from the stored rows alone. A season the show doesn't have is
 * not found. TMDB is credited at its foot, as on every /watch page (8.1).
 */
export default async function SeasonPage(p: Params) {
  await requireUserId();
  const sheet = await read(p);
  if (!sheet) notFound();
  return (
    <main className="book-page title-page">
      <SeasonDetail sheet={sheet} as="page" />
      <TmdbCredit />
    </main>
  );
}
