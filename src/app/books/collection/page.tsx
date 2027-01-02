import type { Metadata } from "next";
import CollectionBody from "@/components/Collection";
import { collection } from "@/db/collection-queries";
import { requireUserId } from "@/lib/auth";
import { parseCollection } from "@/lib/collection";
import { today } from "@/lib/finish-date";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Collection · Ledger" };

/**
 * Collection (task 5.54, TASK-284, D-249; mockup `collection`): the copies you want and the ones you own, by series,
 * with the gaps showing. The tab, *Want · Own*, the format, *Paper · Audiobook · Both*, and the page are in the URL
 * (`parseCollection`), opening on *Want* and *Both*; the list is one statement (`collection()`, TASK-282). Wanting a
 * copy changes no status, plan or count.
 */
export default async function CollectionPage({ searchParams }: {
  searchParams: Promise<{ tab?: string | string[]; format?: string | string[]; page?: string | string[] }>;
}) {
  const [asked] = await Promise.all([searchParams, requireUserId()]);
  const { tab, format, page } = parseCollection(asked);
  const day = today();
  const data = await collection(tab, { format, today: day, page });
  return <CollectionBody data={data} tab={tab} format={format} page={page} today={day} />;
}
