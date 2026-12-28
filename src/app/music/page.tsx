import type { Metadata } from "next";
import { MusicCredit } from "@/components/MusicCredit";
import MusicSearch from "@/components/MusicSearch";
import { musicFollowsAny } from "@/db/music-queries";
import { requireUserId } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Music · Ledger" };

/**
 * /music (task 9.2, TASK-231; F-55; frame C3, mockup `musicempty`). With nothing followed it is the first run: the
 * MusicBrainz search at full width with example queries, never a *no items* slate. Once an artist is followed it is
 * the same search without them, until 9.6 makes this the dashboard (TASK-241). No thumb bar, as the frame says:
 * there is nothing yet to mark. MusicBrainz is asked when you search, never while the page renders (task 0.9).
 */
export default async function MusicPage() {
  await requireUserId();
  const following = await musicFollowsAny();
  return (
    <main>
      <header className="pagehead">
        <div className="titlerow">
          <h1>Music</h1>
          <span className="small muted">Albums by the artists you follow.</span>
        </div>
      </header>
      <MusicSearch first={!following} />
      <MusicCredit />
    </main>
  );
}
