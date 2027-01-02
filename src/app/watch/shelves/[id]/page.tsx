import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import EmptySlate from "@/components/EmptySlate";
import { ShelfDescription } from "@/components/ShelfBooks";
import ShelfTitles from "@/components/ShelfTitles";
import TitleShelfHeading from "@/components/TitleShelfHeading";
import { titleShelfDetail } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { TITLE_SHELVES_API } from "@/lib/title-shelves";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { WATCH_LIST_PATH } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** A poster as the watch rows draw it: w185, the documented TMDB base, so the page asks TMDB nothing (ui.md). */
const POSTER = "w185";

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(titleShelfDetail);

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
 * A title shelf's page (task 8.6, TASK-202; F-34, D-229; frame B30, design/MR-B2-Watch-screens-2.dc.html): the book
 * shelf's page for films and shows. Its name (taking focus after *+ New shelf*, `TitleShelfHeading`; title shelves
 * have no rename or delete, D-229), its description under it, edited in place and drawn only when there is one,
 * how many titles it holds, and *+ Add to shelf*, which opens the watch list: a title's sheet has *Add to shelf…*
 * and a filtered list *Add these to a shelf…*. Then its films and shows together in shelf order, each with its
 * note, reorderable by keyboard and drag (`ShelfTitles`). A shelf with nothing on it is an empty slate whose one
 * action is that link, drawn by `ShelfTitles` so taking the last title off lands on it. A shelf that is missing,
 * deleted or a book shelf is a 404 (`titleShelfDetail` answers null). Two statements, one wave.
 */
export default async function TitleShelfPage(p: Params) {
  const shelf = await load(p);
  if (!shelf) notFound();

  const add = (cls: string) => <Link prefetch={false} className={cls} href={WATCH_LIST_PATH}>+ Add to shelf</Link>;

  return (
    <main className="shelf-page title-shelf-page">
      <div className="shelf-head">
        <p className="shelf-back"><Link href="/watch/shelves">‹ Shelves</Link></p>
        <TitleShelfHeading shelfId={shelf.id} name={shelf.name} />
        <div className="shelf-headtext">
          <ShelfDescription shelfId={shelf.id} name={shelf.name} description={shelf.description} api={TITLE_SHELVES_API} />
        </div>
      </div>
      <div className="shelf-side">
        <p className="shelf-sum"><span className="mono">{shelf.rows.length}</span> {shelf.rows.length === 1 ? "title" : "titles"}</p>
        {shelf.rows.length > 0 && add("btn sec shelf-add")}
      </div>
      <div className="shelf-main shelf-books">
        <ShelfTitles shelfId={shelf.id} shelfName={shelf.name}
          titles={shelf.rows.map((r) => ({ ...r, poster: r.poster_path ? `${DEFAULT_IMAGE_BASE}${POSTER}${r.poster_path}` : null }))}
          empty={
          <EmptySlate title="Nothing on this shelf yet" action={add("btn sm")}>
            Add a film or show from its sheet on the list, or everything a filtered list shows. Each joins the end of
            the shelf.
          </EmptySlate>
        } />
      </div>
    </main>
  );
}
