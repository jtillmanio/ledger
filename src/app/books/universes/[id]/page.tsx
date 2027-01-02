import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import GroupingBooks, { universeOrder } from "@/components/GroupingBooks";
import { universePage } from "@/db/grouping-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(universePage);

async function load({ params }: Pick<Props, "params">) {
  const { id: raw } = await params;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  return read(await requireUserId(), id);
}

export async function generateMetadata(p: Props): Promise<Metadata> {
  const page = await load(p);
  return { title: page ? `${page.name} · Ledger` : "Ledger" };
}

/**
 * One universe's page (task 5.11; mockup `author`; D-42, D-43, D-90): `read / total` from
 * `universe_progress`, a --ready meter, 2.2c's follow control, and the live books under their series or, with
 * `?order=flat`, in universe order (`GroupingBooks`). A universe with no live books (Grishaverse until Calibre
 * names its books) is an empty state, never an error; one that isn't there is a 404.
 */
export default async function UniversePage(p: Props) {
  const [page, sp] = await Promise.all([load(p), p.searchParams]);
  if (!page) notFound();
  return <GroupingBooks page={page} order={universeOrder(sp.order)} />;
}
