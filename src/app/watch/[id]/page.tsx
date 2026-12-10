import { notFound, redirect } from "next/navigation";

/** A title id as stored: `movie-27205`, `tv-1396` (TMDB's kind and id). */
const TITLE_ID = /^(movie|tv)-\d+$/;

/**
 * `/watch/{id}`, roadmap 8.4's own address for a title, sends you to `/watch/title/{id}` (task 8.4, TASK-191).
 * The sheet and page live there because a detail route never shares a dynamic segment with the static routes
 * beside it (D-157): an intercept at `@modal/(.)watch/[id]` would catch `/watch/add` (and 8.7's `/watch/list`)
 * as an id. Nothing intercepts this one, so the static routes beside it still win; anything that isn't a title
 * id is not found. It reads nothing: the title page says whether the title exists.
 */
export default async function TitleRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!TITLE_ID.test(id)) notFound();
  redirect(`/watch/title/${id}`);
}
