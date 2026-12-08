import type { Metadata } from "next";
import { DashboardVerbs, HeaderVerbs, ThumbBar } from "@/components/ThumbBar";
import { TmdbCredit } from "@/components/TmdbCredit";
import WatchSearch from "@/components/WatchSearch";
import { watchTracksAny } from "@/db/watch-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Watch · Ledger" };

// With nothing tracked, /watch is the TMDB search at full width, three example queries and the attribution,
// never a *no items* message (task 8.2, TASK-185; frame B27; D-28). The thumb bar then holds *Save to inbox*
// (task 1.8b), the fallback when TMDB has nothing; once something is tracked it holds *+ Add*, which opens
// /watch/add. 8.7 (TASK-196) puts the dashboard here and gives the bar its watch verbs.
// TMDB is credited at the foot of every /watch page (8.1, its free tier's condition).
export default async function Watch() {
  await requireUserId();
  const tracking = await watchTracksAny();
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
          <div className="slate">
            <p>Your films and shows are tracked. Their list is on its way; <b>+ Add</b> finds more.</p>
          </div>
        ) : (
          <WatchSearch first />
        )}
        <TmdbCredit />
      </main>
      <ThumbBar variant="dash" />
    </DashboardVerbs>
  );
}
