import type { Metadata } from "next";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchSearch from "@/components/WatchSearch";
import { requireUserId } from "@/lib/auth";
import { noteParam, queryParam } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add · Watch · Ledger" };

/**
 * Add a film or a show (task 8.2, TASK-185; F-51; frames B25 and B26). The page reads nothing: TMDB is asked
 * by `POST /api/watch/search` when you search, never while a page renders (task 0.9). An inbox note's
 * **Resolve** (task 1.4b) adds `?q=` (the box's starting text, searched only when submitted) and `?note=`
 * (the note the add resolves, D-64).
 */
export default async function WatchAddPage({ searchParams }: {
  searchParams?: Promise<{ q?: string | string[]; note?: string | string[] }>;
}) {
  const { q, note } = (await searchParams) ?? {};
  await requireUserId();
  return (
    <main className="add">
      <h1>Add</h1>
      <WatchSearch initialQuery={queryParam(q)} note={noteParam(note)} />
      <TmdbCredit />
    </main>
  );
}
