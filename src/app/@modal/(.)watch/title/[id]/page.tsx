import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TitleDetail from "@/components/TitleDetail";
import { watchTitle } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Film or show · Watch · Ledger" };

/** The film or show sheet's content (task 8.4, TASK-191): the same `TitleDetail` the full page draws, under the
 * sheet's `h2`, from the stored rows alone: no TMDB call (ui.md). A missing or removed title is not found. */
export default async function TitleSheet({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUserId();
  const title = await watchTitle(id);
  if (!title) notFound();
  return <TitleDetail title={title} as="sheet" />;
}
