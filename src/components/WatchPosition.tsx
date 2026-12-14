"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Link from "next/link";
import { fitLabel, isStub, layoutRail, type RailItem } from "@/components/telescope/layout";
import type { PositionTitle, WatchPositionRow } from "@/db/watch-queries";
import { franchiseHue } from "@/lib/franchise-hue";
import { titleHref } from "@/lib/watch-filters";

/** One unit on a rail: how much of it there is (its width's share), how it is drawn, and what it reads as. */
type Unit = {
  key: string;
  units: number;
  /** `r` watched (solid `--ready`), `h` the head (you are here), or neither. */
  state: "r" | "h" | "";
  /** The share of it watched, filled from the left; a show part-way through. */
  fill?: number;
  /** The inline label's candidates, longest first (STYLE_GUIDE §2.4); none on the coarse rail. */
  labels?: string[];
  /** What a screen reader reads for it. */
  name: string;
};

/** A rail's measured width and its cell floor (`--tele-min`, 14px phone, 16px from 900px). */
type Measure = { W: number; min: number };

/** Measures a rail as it lays out and again on every resize; null until it has. */
function useMeasure(ref: React.RefObject<HTMLElement | null>): Measure | null {
  const [m, setM] = useState<Measure | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const W = el.getBoundingClientRect().width;
      const min = parseFloat(getComputedStyle(el).getPropertyValue("--tele-min")) || 14;
      setM((old) => (old && Math.abs(old.W - W) < 0.25 && old.min === min ? old : { W, min }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return m;
}

const GAP = 2;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * A rail: an ordered list a screen reader reads item by item. Laid out by `layoutRail` (design § 5) once its
 * width is measured; before that, flex draws the same widths (each cell `--tele-min` plus its share of the rest,
 * by its units), so nothing moves when the measure lands. A floored cell carries the dot; overflow folds into
 * stubs that say what they hold. Its cells are not links: at 14–18px they are under the floor's 24px target, and
 * the ladder below names the show with a link (UX floor; TASK-197's plan).
 */
function Rail({ kind, label, units, head, foldWord, onLayout }: {
  kind: "fran" | "show";
  label: string;
  units: Unit[];
  head: number;
  /** What a stub counts: *titles* on the franchise rail, *seasons* on the show's. */
  foldWord: [string, string];
  onLayout?: (items: RailItem[] | null, W: number) => void;
}) {
  const ref = useRef<HTMLOListElement>(null);
  const m = useMeasure(ref);
  const items = m ? layoutRail(units.map((u) => u.units), m.W, GAP, m.min, head) : null;
  useEffect(() => onLayout?.(items, m?.W ?? 0));
  const cell = (u: Unit, style: CSSProperties, w: number | null, floored = false) => {
    const label = u.labels ? (w === null ? u.labels[u.labels.length - 1] : fitLabel(u.labels, w, true)) : null;
    return (
      <li key={u.key} className={`pos-cell ${u.state}`.trim()} style={style} data-head={u.state === "h" || undefined}>
        {u.fill !== undefined && u.fill > 0 && <i style={{ width: `${Math.min(u.fill, 1) * 100}%` }} />}
        {label && <span aria-hidden="true">{label}</span>}
        {floored && <b className="pos-dot" aria-hidden="true" />}
        <span className="sr-only">{u.name}</span>
      </li>
    );
  };
  return (
    <ol ref={ref} className="pos-rail" data-rail={kind} data-measured={items ? "" : undefined} aria-label={label}>
      {items
        ? items.map((it) => !isStub(it)
          ? cell(units[it.i], { width: it.w }, it.w, it.floored)
          : (
            <li key={`stub-${it.side}`} className="pos-cell stub" style={{ width: it.w }}>
              <span className="sr-only">
                {`+${plural(it.count, ...foldWord)}${kind === "fran" ? ` · ${plural(it.sum, "season or film", "seasons and films")}` : ""} ${it.side === "before" ? "before" : "after"}`}
              </span>
            </li>
          ))
        : units.map((u) => cell(u, { flex: `${u.units} 0 var(--tele-min)` }, null))}
    </ol>
  );
}

/** A coarse-rail title's words: watched, part-way (*1 of 2 seasons watched*), or not watched. */
function titleName(t: PositionTitle, here: boolean): string {
  const part = t.kind === "tv" && !t.watched && (t.watched_seasons ?? 0) > 0
    ? `${t.watched_seasons} of ${plural(t.total_seasons ?? 0, "season", "seasons")} watched` : null;
  const state = t.watched ? "watched" : part ?? "not watched";
  return here ? `${t.name}, watching now, ${state}` : `${t.name}, ${state}`;
}

/** The bracket from the head cell down to the whole show rail; drawn once the coarse rail is measured. */
function Bracket({ head, W }: { head: RailItem | null; W: number }) {
  return (
    <svg className="pos-bracket" aria-hidden="true" focusable="false" viewBox={`0 0 ${W || 1} 16`} preserveAspectRatio="none">
      {head && W > 0 && (
        <>
          <polygon points={`${head.x},0 ${head.x + head.w},0 ${W},16 0,16`} />
          <line x1={head.x} y1={0} x2={0} y2={16} />
          <line x1={head.x + head.w} y1={0} x2={W} y2={16} />
        </>
      )}
    </svg>
  );
}

/**
 * Position, the watch dashboard's third slot (task 8.7, TASK-197; D-179, MR-D10; STYLE_GUIDE §2.7, §17.3; design
 * § 5.1; frames B1 and B2): *Where you are*. A show in a franchise draws the 2-rail telescope, franchise → seasons:
 * the card's 3px stripe and the swatch in the franchise's hue (`franchiseHue`, one colour on every screen), *Franchise
 * · release order*, the unit badge *seasons*, the franchise's titles in release order (a film one unit, a show its
 * seasons; watched solid `--ready`, the show part-filled by its seasons watched and ringed as the head), the bracket
 * down to the show's seasons (watched solid, the one under way the head), and the ladder: *Star Wars · 7 of 14
 * watched*, *Andor · season 2 of 2*. A show in no franchise draws the 1-rail variant: its seasons alone, no bracket,
 * and the ladder's FRAN row *In no franchise*, so the shape is explained, not missing. No episode rail (2.5c).
 */
export default function WatchPosition({ row }: { row: WatchPositionRow }) {
  const f = row.franchise;
  const [coarse, setCoarse] = useState<{ head: RailItem | null; W: number }>({ head: null, W: 0 });
  const seasonHead = Math.max(row.seasons.findIndex((s) => s.number === row.season_number), 0);
  const seasons: Unit[] = row.seasons.map((s) => ({
    key: `s${s.number}`,
    units: 1,
    state: s.number === row.season_number ? "h" : s.status === "watched" ? "r" : "",
    labels: [`S${s.number}`],
    name: `Season ${s.number}, ${s.number === row.season_number ? "watching" : s.status === "watched" ? "watched" : "not watched"}`,
  }));
  const franchiseHead = f ? Math.max(f.titles.findIndex((t) => t.id === row.id), 0) : 0;
  const titles: Unit[] = f ? f.titles.map((t) => ({
    key: t.id,
    units: t.units,
    state: t.id === row.id ? "h" : t.watched ? "r" : "",
    fill: !t.watched && t.kind === "tv" && t.total_seasons ? (t.watched_seasons ?? 0) / t.total_seasons : undefined,
    name: titleName(t, t.id === row.id),
  })) : [];
  const style = f ? ({ "--pos-hue": `var(${franchiseHue({ id: f.id, hue: f.hue })})` } as CSSProperties) : undefined;
  const showLine = (
    <li>
      <span className="pos-key">SHOW</span>{" "}
      <span>
        <Link href={titleHref(row.id)} scroll={false} prefetch={false} className="pos-name">{row.name}</Link>
        {" · "}<span className="mono">season {row.season_number} of {row.seasons.length}</span>
      </span>
    </li>
  );
  return (
    <section className="watch-pos" aria-labelledby="pos-head" data-slot="position">
      <div className="slot-head"><h2 id="pos-head">Where you are</h2></div>
      <div className="pos-card" data-rails={f ? 2 : 1} style={style}>
        {f && <span className="pos-stripe" aria-hidden="true" />}
        <div className="pos-top">
          {f && <span className="pos-swatch" aria-hidden="true" />}
          <span className="pos-kick">{f ? "Franchise · release order" : `${row.name} · seasons`}</span>
          {/* The 1-rail kick already says *seasons*: the badge is read once. */}
          <span className="pos-unit" aria-hidden={f ? undefined : true}>seasons</span>
        </div>
        <div className="pos-grid">
          {f && (
            <>
              <span className="pos-key" aria-hidden="true">FRAN</span>
              <Rail kind="fran" label={`${f.name} in release order`} units={titles} head={franchiseHead}
                foldWord={["title", "titles"]}
                onLayout={(items, W) => {
                  const head = items?.find((i) => !isStub(i) && i.i === franchiseHead) ?? null;
                  if (head?.x !== coarse.head?.x || head?.w !== coarse.head?.w || W !== coarse.W) setCoarse({ head, W });
                }} />
              <span aria-hidden="true" />
              <Bracket head={coarse.head} W={coarse.W} />
            </>
          )}
          <span className="pos-key" aria-hidden="true">SHOW</span>
          <Rail kind="show" label={`${row.name}, its seasons`} units={seasons} head={seasonHead} foldWord={["season", "seasons"]} />
        </div>
        <ul className="pos-ladder">
          {f ? (
            <>
              <li>
                <span className="pos-key">FRANCHISE</span>{" "}
                <span><b>{f.name}</b>{" · "}<span className="mono">{f.watched} of {f.total}</span> watched</span>
              </li>
              {showLine}
            </>
          ) : (
            <>
              {showLine}
              <li>
                <span className="pos-key">FRAN</span>{" "}
                <span className="pos-none">In no franchise</span>
              </li>
            </>
          )}
        </ul>
      </div>
    </section>
  );
}
