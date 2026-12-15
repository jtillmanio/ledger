"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArtCover } from "@/components/Cover";
import CoverImage from "@/components/CoverImage";
import { useUndo } from "@/components/Undo";
import { WhereLine } from "@/components/WhereToWatch";
import type { WatchNowRow } from "@/db/watch-queries";
import { dayWhen, runtimeWords } from "@/lib/format";
import { titleHref } from "@/lib/watch-filters";
import { markWatched, nowMark } from "@/lib/watch-mark";

/** TMDB's sizes: the still at 16:9, a poster at 2:3. */
const STILL_SIZE = "w780";
const POSTER_SIZE = "w185";
/** A TMDB image's URL from the page's image base (src/lib/tmdb.ts is server-only, so the page passes it in). */
const tmdb = (base: string, size: string, path: string | null) => (path ? `${base}${size}${path}` : null);

/** A Now row's day words: *2 Nov*, *2 Nov 2025* outside this year; null when unknown. */
const started = (row: WatchNowRow) => dayWhen(row.started_on, "exact");

/** The hero's facts: *Apple TV+ · 6 episodes · 2024* for a season, *2021 · 2h 35m* for a film. */
function facts(row: WatchNowRow): string {
  const parts = row.kind === "tv"
    ? [row.network, row.episodes !== null ? `${row.episodes} ${row.episodes === 1 ? "episode" : "episodes"}` : null, row.air_year]
    : [row.release_year, runtimeWords(row.runtime)];
  return parts.filter((p) => p !== null && p !== "").join(" · ");
}

/**
 * Now, the watch dashboard's one large thing (task 8.7, TASK-196; D-40, D-179; STYLE_GUIDE §14.1, frames B1–B6):
 * the first row of `watchNow` as the hero, on `--r-hero`, led by a 16:9 still (the title's backdrop; the neutral
 * box without one), *Up now*, its name (a link to its sheet, which agrees on its state), the season as the unit,
 * **S2**, and its facts; a show's *1 of 2 seasons watched · Started 2 Nov*. Every other row is an *Also* line
 * under it, each with its own *Mark S4 watched*; under the hero's facts, *Where to watch: Disney+ · as of 3 Nov* (task
 * 8.9, TASK-205; B1), a grey link to its sheet, dated against `now`, the page's render; the hero's own verb is the thumb bar's (the header's from
 * 1024px), never drawn twice. A film reads *Mark watched*. With nothing under way, a calm line, never blank.
 */
export default function WatchNow({ rows, imageBase, now }: { rows: WatchNowRow[]; imageBase: string; now: string }) {
  const [hero, ...others] = rows;
  if (!hero) {
    return (
      <section className="watch-now" aria-labelledby="now-none" data-slot="now">
        <div className="now-hero watch-hero none">
          <h2 id="now-none" className="now-name">Nothing under way</h2>
          <p className="watch-facts">Start something from Up next, and it is here.</p>
        </div>
      </section>
    );
  }
  const still = tmdb(imageBase, STILL_SIZE, hero.backdrop_path);
  const tv = hero.kind === "tv";
  const day = started(hero);
  return (
    <section className="watch-now" aria-labelledby="now-name" data-slot="now">
      <div className="now-hero watch-hero">
        <div className="watch-band">
          {still
            ? <CoverImage url={still} width={640} height={360} box="watch-still art" placeholder="watch-still none" />
            : <span className="watch-still none" aria-hidden="true" />}
          <div className="watch-body">
            <span className="now-kick">Up now</span>
            <div className="watch-titleline">
              <h2 id="now-name" className="now-name">
                <Link href={titleHref(hero.id)} scroll={false} prefetch={false}>{hero.name}</Link>
              </h2>
              {tv && <span className="watch-unit mono"><span className="sr-only">Season </span>S{hero.season_number}</span>}
            </div>
            <p className="watch-facts">{facts(hero)}</p>
            {tv && (
              <p className="watch-progress">
                <span><b className="mono">{hero.watched_seasons ?? 0}</b> of {hero.total_seasons ?? 0} seasons watched</span>
                {day && <span className="watch-started">Started {day}</span>}
              </p>
            )}
            <p className="watch-where"><WhereLine titleId={hero.id} snapshot={hero.where} now={now} /></p>
          </div>
        </div>
        {others.length > 0 && (
          <ul className="watch-also" aria-label="Also under way">
            {others.map((row) => <AlsoRow key={row.season_id ?? row.id} row={row} imageBase={imageBase} />)}
          </ul>
        )}
      </div>
    </section>
  );
}

/** An *Also* line: the poster, the name (to its sheet), *S2 · started 2 Nov*, and its own mark, with Undo. */
function AlsoRow({ row, imageBase }: { row: WatchNowRow; imageBase: string }) {
  const router = useRouter();
  const undo = useUndo();
  const [busy, setBusy] = useState(false);
  const held = useRef(false);
  const mark = nowMark(row);
  const day = started(row);
  const sub = row.kind === "tv" ? [`S${row.season_number}`, day ? `started ${day}` : null] : ["Film", day];
  async function press() {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    try {
      await markWatched(mark, undo, () => router.refresh());
    } finally {
      held.current = false;
      setBusy(false);
    }
  }
  return (
    <li className="watch-also-row">
      <span className="now-also-kick">Also</span>
      <ArtCover url={tmdb(imageBase, POSTER_SIZE, row.poster_path)} w={28} />
      <span className="watch-also-text">
        <Link href={titleHref(row.id)} scroll={false} prefetch={false} className="watch-also-name">{row.name}</Link>
        <span className="watch-also-sub">{sub.filter(Boolean).join(" · ")}</span>
      </span>
      <button type="button" className="btn sec watch-also-mark" aria-label={mark.name} aria-disabled={busy || undefined}
        onClick={() => void press()}>
        {mark.verb}
      </button>
    </li>
  );
}
