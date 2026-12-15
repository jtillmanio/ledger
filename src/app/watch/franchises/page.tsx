import type { Metadata } from "next";
import Link from "next/link";
import EmptySlate from "@/components/EmptySlate";
import NewFranchise from "@/components/NewFranchise";
import { franchiseList } from "@/db/franchise-queries";
import { requireUserId } from "@/lib/auth";
import { franchiseHue } from "@/lib/franchise-hue";
import { FRANCHISES_ABOUT, FRANCHISES_LEDE, franchiseCounts, franchiseHref, percent } from "@/lib/franchises";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Franchises · Watch · Ledger" };

/**
 * Watch's Franchises (task 8.5, TASK-194; F-52; the mockup's `franchise`, frames B28–B29): your franchises by
 * name, each a link to its page with its progress (*7 / 14*, its titles and its series' together), what it holds
 * (*3 series · 9 films, 5 shows*) and a meter, a grey *from TMDB* tag on one a TMDB collection made. The hue is a
 * 3px stripe, never the only way to tell one from another: the name is the row. A franchise nested under another
 * is a named group on its parent's page, so only the top-level ones are listed. *+ New franchise* makes an empty
 * one (`NewFranchise`; at 1024px and up it and the explainer sit in the rail, as Shelves'). With none, an empty
 * slate whose one action is *+ New franchise*. The loading state is ./loading.tsx, the error ./error.tsx.
 */
export default async function WatchFranchisesPage() {
  await requireUserId();
  const franchises = (await franchiseList()).filter((f) => f.parentId === null);
  if (franchises.length === 0) {
    return (
      <main className="shelves-page franchises-page">
        <h1 className="shelves-head">Franchises</h1>
        <div className="shelves-list">
          <EmptySlate title="No franchises yet" action={<NewFranchise primary />}>{FRANCHISES_ABOUT}</EmptySlate>
        </div>
      </main>
    );
  }
  return (
    <main className="shelves-page franchises-page">
      <div className="shelves-head">
        <h1>Franchises</h1>
        <p className="lede">{FRANCHISES_LEDE}</p>
      </div>
      <ul className="group shelf-rows shelves-list" aria-label="Your franchises">
        {franchises.map((f) => (
          <li key={f.id} className="row shelf-row fr-index-row" data-franchise-id={f.id}>
            <span className="edge" style={{ background: `var(${franchiseHue({ id: f.id, hue: f.hue })})` }} aria-hidden="true" />
            <div className="rb">
              <span className="rh">
                <Link className="row-link rt" href={franchiseHref(f.id)}>{f.name}</Link>
                <span className="rm">{f.watched} / {f.total}</span>
              </span>
              <div className="rs">
                {franchiseCounts(f)}
                {f.fromTmdb && <> <span className="bdg dn">from TMDB</span></>}
              </div>
              <span className="meter" role="img" aria-label={`${percent(f.watched, f.total)}% done`}>
                <i style={{ width: `${percent(f.watched, f.total)}%` }} />
              </span>
            </div>
            <span className="chev" aria-hidden="true">&#8250;</span>
          </li>
        ))}
      </ul>
      <div className="shelves-aside">
        <NewFranchise />
        <p className="lede">{FRANCHISES_ABOUT}</p>
      </div>
    </main>
  );
}
