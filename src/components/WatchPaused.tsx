import Link from "next/link";
import { ArtCover } from "@/components/Cover";
import type { PausedRow } from "@/db/watch-queries";
import { dayWhen } from "@/lib/format";
import { titleHref } from "@/lib/watch-filters";

/**
 * Paused, the watch dashboard's situation (task 8.7, TASK-196; FP-D12, MR-Q7; frames B1–B6): shows untouched for
 * more than four weeks, as grey rows with no nudge, each a show at its season (*S3 · last watched 14 Sep*), and
 * *Still here when you want them.* These are the dashboard's season rows, which `SeasonRowsSkeleton` is measured
 * against (TASK-197). Nothing when nothing is paused.
 */
export default function WatchPaused({ rows, imageBase }: { rows: PausedRow[]; imageBase: string }) {
  if (rows.length === 0) return null;
  return (
    <section className="watch-paused" aria-labelledby="paused-head" data-slot="situation">
      <div className="slot-head">
        <h2 id="paused-head">Paused</h2>
        <span className="mono n">{rows.length}</span>
      </div>
      <div className="paused-list">
        <ul>
          {rows.map((p) => (
            <li key={p.id} className="paused-row" data-title-id={p.id}>
              <ArtCover url={p.poster_path ? `${imageBase}w185${p.poster_path}` : null} w={36} />
              <span className="paused-text">
                <Link href={titleHref(p.id)} scroll={false} prefetch={false} className="paused-name">{p.name}</Link>
                <span className="paused-sub">S{p.season_number} · last watched {dayWhen(p.last_touched, "exact")}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="paused-note">Still here when you want them.</p>
      </div>
    </section>
  );
}
