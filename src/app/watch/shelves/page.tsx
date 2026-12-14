import type { Metadata } from "next";
import Link from "next/link";
import EmptySlate from "@/components/EmptySlate";
import NewShelf from "@/components/NewShelf";
import { titleShelves } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";
import { shelfCounts, TITLE_SHELVES_ABOUT, TITLE_SHELVES_LEDE, titleShelfHref } from "@/lib/title-shelves";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Shelves · Watch · Ledger" };

/**
 * Watch's Shelves (task 8.6, TASK-202; F-34, D-229; frame B30, design/MR-B2-Watch-screens-2.dc.html): your title
 * shelves by name, each a link to its page with how many films and shows it holds, counted on the read
 * (`titleShelves`, hard rule 2). *+ New shelf* makes an empty one (`NewShelf`, the title shelves' routes); at
 * 1024px and up it and the explainer sit in the rail, as the book shelves' do. With no shelves it is an empty
 * slate whose one action is *+ New shelf*. The loading state is ./loading.tsx, the error ./error.tsx.
 */
export default async function WatchShelvesPage() {
  const userId = await requireUserId();
  const shelves = await titleShelves(userId);
  if (shelves.length === 0) {
    return (
      <main className="shelves-page">
        <h1 className="shelves-head">Shelves</h1>
        <div className="shelves-list">
          <EmptySlate title="No shelves yet" action={<NewShelf primary medium="titles" />}>{TITLE_SHELVES_ABOUT}</EmptySlate>
        </div>
      </main>
    );
  }
  return (
    <main className="shelves-page">
      <div className="shelves-head">
        <h1>Shelves</h1>
        <p className="lede">{TITLE_SHELVES_LEDE}</p>
      </div>
      <ul className="group shelf-rows shelves-list" aria-label="Your shelves">
        {shelves.map((s) => (
          <li key={s.id} className="row shelf-row" data-shelf-id={s.id}>
            <div className="rb">
              <span className="rh">
                <Link className="row-link rt" href={titleShelfHref(s.id)}>{s.name}</Link>
              </span>
              <div className="rs">{shelfCounts(s)}</div>
            </div>
            <span className="chev" aria-hidden="true">&#8250;</span>
          </li>
        ))}
      </ul>
      <div className="shelves-aside">
        <NewShelf medium="titles" />
        <p className="lede">{TITLE_SHELVES_ABOUT}</p>
      </div>
    </main>
  );
}
