import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import EmptySlate from "@/components/EmptySlate";
import { FollowControl } from "@/components/FollowOptions";
import ShelfBooks, { ShelfDescription, ShelfHeading } from "@/components/ShelfBooks";
import type { Grouping } from "@/db/follow-queries";
import { shelfDetail } from "@/db/shelf-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const UNREAD_DONE = new Set(["read", "dnf"]);

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(shelfDetail);

async function load({ params }: Params) {
  const { id: raw } = await params;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  return read(await requireUserId(), id);
}

export async function generateMetadata(p: Params): Promise<Metadata> {
  const shelf = await load(p);
  return { title: shelf ? `${shelf.name} · Ledger` : "Ledger" };
}

/**
 * A shelf's page (task 5.1; mockup `shelves`): its name, its description under
 * it only when it has one (never an empty line), `read / total` with a meter
 * filled with --ready (D-26), *Reading · Tracking · Not following* as the
 * *Follow…* sheet draws it (2.2c), and *+ Add to shelf*, which opens Add books
 * with this shelf chosen (`/books/add?shelf=<id>`, task 1.4c), in this page's place
 * in the history (task 5.25: Add books' *Back to <shelf>* replaces it in turn, so Back
 * from the shelf is Shelves). The heading takes focus after *+ New shelf* (`ShelfHeading`); it is
 * edited in place to rename the shelf, and the page's own ⋯ beside it holds *Delete shelf* (task 5.49,
 * D-227; a deleted shelf is a 404 here, as `shelfDetail` leaves it out). Then its books in
 * shelf order, each with its note under it, edited in place, and the reorder
 * controls (`ShelfBooks`), whose ⋯ takes a book off (task 5.1b). A shelf with
 * no books is an empty slate whose one action is *+ Add to shelf*, drawn by
 * `ShelfBooks` so taking the last book off lands on it. A shelf that is missing, another reader's or a
 * titles shelf is a 404 (`shelfDetail` answers null).
 */
export default async function ShelfPage(p: Params) {
  const shelf = await load(p);
  if (!shelf) notFound();

  const pct = shelf.total > 0 ? Math.round((shelf.read / shelf.total) * 100) : 0;
  const add = `/books/add?shelf=${encodeURIComponent(shelf.id)}`;
  // The follow control's words: *On hold* while part-read reads `unread` (D-118), the live books neither read nor DNF.
  const grouping: Grouping = {
    kind: "shelf", id: shelf.id, name: shelf.name, read: shelf.read, total: shelf.total,
    unread: shelf.books.filter((b) => !UNREAD_DONE.has(b.status ?? "")).length, state: shelf.followState,
  };

  return (
    <main className="shelf-page">
      <div className="shelf-head">
        <p className="shelf-back"><Link href="/books/shelves">‹ Shelves</Link></p>
        <ShelfHeading shelfId={shelf.id} name={shelf.name} />
        <div className="shelf-headtext">
          <ShelfDescription shelfId={shelf.id} name={shelf.name} description={shelf.description} />
        </div>
      </div>
      <div className="shelf-side">
        <p className="shelf-sum"><span className="mono">{shelf.read} / {shelf.total}</span> read</p>
        <span className="meter" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
        <FollowControl grouping={grouping} />
        {shelf.books.length > 0 && <Link prefetch={false} replace className="btn shelf-add" href={add}>+ Add to shelf</Link>}
      </div>
      <div className="shelf-main shelf-books">
        <ShelfBooks shelfId={shelf.id} shelfName={shelf.name} books={shelf.books} empty={
          <EmptySlate title="Nothing on this shelf yet"
            action={<Link prefetch={false} replace href={add} className="btn sm">+ Add to shelf</Link>}>
            New books are added to the end of the shelf.
          </EmptySlate>
        } />
      </div>
    </main>
  );
}
