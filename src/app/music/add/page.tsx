import type { Metadata } from "next";
import { MusicCredit } from "@/components/MusicCredit";
import MusicSearch from "@/components/MusicSearch";
import { requireUserId } from "@/lib/auth";
import { noteParam, queryParam } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add · Music · Ledger" };

/**
 * Add an artist (task 9.2, TASK-231; F-55; frames C17–C19). The page reads nothing: MusicBrainz is asked by
 * `POST /api/music/search` when you search, never while a page renders (task 0.9). An inbox note's **Resolve**
 * (task 1.4b) adds `?q=` (the box's starting text, searched only when submitted) and `?note=` (the note the
 * follow resolves, D-64).
 */
export default async function MusicAddPage({ searchParams }: {
  searchParams?: Promise<{ q?: string | string[]; note?: string | string[] }>;
}) {
  const { q, note } = (await searchParams) ?? {};
  await requireUserId();
  return (
    <main className="add">
      <h1>Add</h1>
      <MusicSearch initialQuery={queryParam(q)} note={noteParam(note)} />
      <MusicCredit />
    </main>
  );
}
