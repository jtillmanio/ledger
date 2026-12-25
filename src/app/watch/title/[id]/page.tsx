import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import TitleDetail from "@/components/TitleDetail";
import { TmdbCredit } from "@/components/TmdbCredit";
import { watchTitle } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(watchTitle);

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  await requireUserId();
  const { id } = await params;
  const title = await read(id);
  return { title: title ? `${title.name} · Ledger` : "Ledger" };
}

/**
 * A film's or show's full page (task 8.4, TASK-191; docs/04-design.md § 13, D-157): `/watch/title/{id}` on a
 * direct load, a refresh or a new tab (`/watch/{id}` sends you here), with the same content as the sheet a list
 * opens and no sheet chrome, read from the stored rows alone. An unknown or removed title is not found. TMDB is
 * credited at its foot, as on every /watch page (8.1).
 */
export default async function TitlePage({ params }: Params) {
  const { id } = await params;
  await requireUserId();
  const title = await read(id);
  if (!title) notFound();
  return (
    <main className="book-page title-page">
      <TitleDetail title={title} as="page" />
      <TmdbCredit />
    </main>
  );
}
