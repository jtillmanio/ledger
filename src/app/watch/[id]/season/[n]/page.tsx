import { notFound, redirect } from "next/navigation";
import { parseSeasonNumber, seasonHref } from "@/lib/watch-filters";

/** A show's id as stored: `tv-1396` (TMDB's kind and id). A film has no seasons. */
const SHOW_ID = /^tv-\d+$/;

/**
 * `/watch/{id}/season/{n}`, roadmap 8.4's own address for a season, sends you to `/watch/title/{id}/season/{n}`
 * (task 8.4, TASK-192; D-223 (2)), where the sheet and the page live clear of the static routes beside `/watch/[id]`
 * (D-157). Nothing intercepts this one. It reads nothing: the season page says whether the season exists.
 */
export default async function SeasonRedirect({ params }: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await params;
  if (!SHOW_ID.test(id) || parseSeasonNumber(n) === null) notFound();
  redirect(seasonHref(id, n));
}
