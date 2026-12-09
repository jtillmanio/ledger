import type { Metadata } from "next";
import { DashboardVerbs, HeaderVerbs, ThumbBar } from "@/components/ThumbBar";
import TitleRow from "@/components/TitleRow";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchSearch from "@/components/WatchSearch";
import { watchList } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch · Ledger" };

// With nothing tracked, /watch is the TMDB search at full width, three example queries and the attribution,
// never a *no items* message (task 8.2, TASK-185; frame B27; D-28). The thumb bar then holds *Save to inbox*
// (task 1.8b), the fallback when TMDB has nothing; once something is tracked it holds *+ Add*, which opens
// /watch/add, and the page is the watch list (task 8.3, TASK-187; frame B16): every film and show with its
// facts, a show's derived progress, and the status, day and rating in place. One read serves both: no rows is
// the first run. 8.7 (TASK-196) puts the dashboard here and moves the list to /watch/list; TASK-188 adds its
// filters. TMDB is credited at the foot of every /watch page (8.1, its free tier's condition).
export default async function Watch() {
  await requireUserId();
  const rows = await watchList();
  const tracking = rows.length > 0;
  const films = rows.filter((r) => r.kind === "movie").length;
  return (
    <DashboardVerbs config={{ kind: "empty", verb: tracking ? { label: "+ Add", href: "/watch/add" } : { label: "Save to inbox", href: "/inbox" } }}>
      <main>
        <header className="pagehead">
          <div className="titlerow">
            <h1>Watch</h1>
            {tracking ? <span className="unit">time · seasons</span> : <span className="small muted">Films and shows, by the season.</span>}
          </div>
          <HeaderVerbs />
        </header>
        {tracking ? (
          <>
            <p className="lede watch-count">
              <span className="mono">{rows.length}</span> tracked: <span className="mono">{films}</span> {films === 1 ? "film" : "films"},{" "}
              <span className="mono">{rows.length - films}</span> {rows.length - films === 1 ? "show" : "shows"}.
            </p>
            <div className="rows title-rows">
              {rows.map((row) => <TitleRow key={row.id} row={row} />)}
            </div>
          </>
        ) : (
          <WatchSearch first />
        )}
        <TmdbCredit />
      </main>
      <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
