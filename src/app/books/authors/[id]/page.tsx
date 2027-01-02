import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import GroupingBooks from "@/components/GroupingBooks";
import { authorPage } from "@/db/grouping-queries";
import { requireUserId } from "@/lib/auth";
import { parseBookListSort } from "@/lib/library-sort";

export const dynamic = "force-dynamic";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ sort?: string | string[]; dir?: string | string[] }>;
};

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(authorPage);

/** The title asks with the page's sort too: React's cache() keeps an answer per set of arguments. */
async function load({ params, searchParams }: Params) {
  const [{ id: raw }, asked] = await Promise.all([params, searchParams]);
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  const sort = parseBookListSort("author", asked.sort, asked.dir);
  return { page: await read(await requireUserId(), id, sort?.sort, sort?.dir), sort };
}

export async function generateMetadata(p: Params): Promise<Metadata> {
  const { page } = await load(p);
  return { title: page ? `${page.name} · Ledger` : "Ledger" };
}

/**
 * One author's page (task 5.11; mockup `author`; D-42, D-43): `read / total` from `author_progress`, a
 * --ready meter, 2.2c's follow control, and the live books by year with the next unread marked
 * (`GroupingBooks`). Everything is derived by `authorPage`; nothing is stored (hard rule 2). An author that
 * isn't there is a 404. The books take the Library's *Sort* (task 5.48; `?sort=`, `?dir=`), *By year* first, no
 * *Author*.
 */
export default async function AuthorPage(p: Params) {
  const { page, sort } = await load(p);
  if (!page) notFound();
  return <GroupingBooks page={page} sort={sort} />;
}
