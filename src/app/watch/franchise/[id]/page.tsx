import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import EmptySlate from "@/components/EmptySlate";
import FranchiseTree, { type Order } from "@/components/FranchiseTree";
import { franchiseDetail } from "@/db/franchise-queries";
import { requireUserId } from "@/lib/auth";
import { franchiseHue } from "@/lib/franchise-hue";
import { FRANCHISES_PATH, filmsAndShows, franchiseHref, percent } from "@/lib/franchises";
import { DEFAULT_IMAGE_BASE } from "@/lib/tmdb";
import { WATCH_LIST_PATH } from "@/lib/watch-filters";

export const dynamic = "force-dynamic";

/** A poster as the watch rows draw it: w185, the documented TMDB base, so the page asks TMDB nothing (ui.md). */
const POSTER = "w185";
const withPoster = <T extends { poster: string | null }>(t: T): T => ({ ...t, poster: t.poster ? `${DEFAULT_IMAGE_BASE}${POSTER}${t.poster}` : null });

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ order?: string | string[] }> };

/** One read for the title and the page (task 6.54): Next asks for both in one request. */
const read = cache(franchiseDetail);

async function load({ params }: Pick<Props, "params">) {
  const { id: raw } = await params;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch {
    notFound();
  }
  await requireUserId();
  return read(id);
}

export async function generateMetadata(p: Props): Promise<Metadata> {
  const d = await load(p);
  return { title: d ? `${d.name} · Ledger` : "Ledger" };
}

/**
 * A franchise's page (task 8.5, TASK-194; F-52; frames B28 and B29, design/MR-B2-Watch-screens-2.dc.html, which
 * supersede the mockup's `franchise`): its name with its hue as a swatch (`franchiseHue`: one colour on every
 * screen, and the hue's token named in the rail, so nothing is told by the hue alone), the combined progress
 * (*7 / 14 watched, 9 films and 5 shows*, `franchise_tree_progress`: its own titles and its children's, each
 * once) with its meter, and the order toggle above the tree it reorders (`FranchiseTree`; `?order=chronological`
 * opens on *Chronological*). At 1024px and up the progress and *In this franchise* (hue, source, how many are
 * unplaced) sit in the rail. A franchise that is missing is a 404; one with nothing in it is an empty slate whose
 * one action is the list, where a title's sheet adds it. Two statements, one wave. The loading state is
 * ./loading.tsx, the error ./error.tsx.
 */
export default async function FranchisePage(p: Props) {
  const [d, { order }] = await Promise.all([load(p), p.searchParams]);
  if (!d) notFound();

  const hue = franchiseHue({ id: d.id, hue: d.hue });
  const holds = d.own.length + d.children.reduce((n, c) => n + c.titles.length, 0);
  const unplaced = [...d.own, ...d.children.flatMap((c) => c.titles)].filter((t) => t.chronology === null).length;
  const pct = percent(d.watched, d.total);
  const initial: Order = order === "chronological" ? "chronological" : "release";

  const progress = (
    <div className="fr-progress">
      <div className="fr-count">
        <span className="mono fr-ratio">{d.watched} / {d.total}</span>
        <span className="cap">watched, {filmsAndShows(d.films, d.shows)}</span>
      </div>
      <span className="meter" role="img" aria-label={`${pct}% done`}><i style={{ width: `${pct}%` }} /></span>
      <p className="cap">
        {d.fromTmdb
          ? "From a TMDB collection: its films are listed for you."
          : "Cross-media, so curated by you: TMDB links films to films, never to shows."}
      </p>
    </div>
  );

  return (
    <main className="shelf-page franchise-page" data-franchise-id={d.id}>
      <div className="shelf-head">
        <p className="shelf-back">
          {d.parent
            ? <Link href={franchiseHref(d.parent.id)}>‹ {d.parent.name}</Link>
            : <Link href={FRANCHISES_PATH}>‹ Franchises</Link>}
        </p>
        {/* Takes focus when the last row's button leaves (6.106). */}
        <h1 className="fr-title" tabIndex={-1}>
          <span className="fr-swatch" style={{ background: `var(${hue})` }} aria-hidden="true" />
          <span>{d.name}</span>
        </h1>
      </div>
      <div className="shelf-side">
        {progress}
        <div className="fr-about">
          <h2 className="s">In this franchise</h2>
          <dl className="fr-kv">
            <dt>Hue</dt>
            <dd><span className="fr-swatch" style={{ background: `var(${hue})` }} aria-hidden="true" /><span className="mono">{hue}</span></dd>
            <dt>Source</dt>
            <dd>{d.fromTmdb ? "TMDB collection" : "Curated by you"}</dd>
            <dt>Unplaced</dt>
            <dd><span className="mono">{unplaced}</span> in chronology</dd>
          </dl>
        </div>
      </div>
      <div className="shelf-main">
        {holds === 0 && d.children.length === 0 ? (
          <EmptySlate title="Nothing in this franchise yet" href={WATCH_LIST_PATH} label="Open the list">
            Add a film or a show from its sheet: <b>Add to franchise…</b>. Each joins in release order, unplaced in story order.
          </EmptySlate>
        ) : (
          <FranchiseTree franchiseId={d.id} name={d.name} hasParent={d.parent !== null} own={d.own.map(withPoster)} series={d.children.map((c) => ({ ...c, titles: c.titles.map(withPoster) }))}
            initialOrder={initial} />
        )}
      </div>
    </main>
  );
}
