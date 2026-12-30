import type { Metadata } from "next";
import ShelfList from "@/components/ShelfList";
import { shelfList } from "@/db/shelf-queries";
import { requireUserId } from "@/lib/auth";
import { parseListSort } from "@/lib/list-sort";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shelves · Ledger" };

/**
 * Shelves (task 5.1; mockup `shelves`): your books shelves by name, each with
 * how far along it is and its next three unread (`ShelfList`). Nothing here is
 * stored: the counts and the next three come from `shelf_progress` and
 * `shelf_books` (hard rule 2). *Sort* (task 5.47, D-227 (2)) is `?sort=` and
 * `?dir=`; one it doesn't know is *Name*.
 */
export default async function ShelvesPage({ searchParams }: {
  searchParams: Promise<{ sort?: string | string[]; dir?: string | string[] }>;
}) {
  const [asked, userId] = await Promise.all([searchParams, requireUserId()]);
  const { sort, dir } = parseListSort("shelves", asked.sort, asked.dir);
  return <ShelfList shelves={await shelfList(userId, sort, dir)} sort={sort} dir={dir} />;
}
