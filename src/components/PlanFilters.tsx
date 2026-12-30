"use client";

import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from "react";
import { formatWords } from "@/lib/format";
import ChipMenu, { type ButtonChoice } from "@/components/ChipMenu";
import type { PlanFilterChoices } from "@/db/plan-pick-queries";
import {
  type PlanFilterKey, type PlanFilters as PlanFilterSet, PLAN_LENGTH_WORDS, PLAN_LENGTHS, PLAN_OWN_WORDS, PLAN_SERIES_WORDS,
  planFilterCount, planFilterQuery, planFilterWords, hasPlanFilters, NO_PLAN_FILTERS,
} from "@/lib/plan-filters";
import type { PlanLength, PlanOwned, PlanSeries } from "@/lib/plan-filters";

/** A pause in the tag box this long asks the server for the tags holding its text (the 30 listed are only the busiest). */
const TAG_PAUSE_MS = 300;

const lower = (s: string) => s.toLowerCase();

/**
 * *Short is under 80k words, Long is over 150k.* and, when some books have no word count, how many (task 5.58, D-259):
 * `unknown` is counted among the books the filters leave, so the line says *books*, from the four lengths added up.
 */
export function lengthLine(length: PlanFilterChoices["length"] | null): string {
  const bands = `Short is under ${formatWords(PLAN_LENGTHS.short.to + 1)} words, Long is over ${formatWords(PLAN_LENGTHS.long.from - 1)}.`;
  if (!length || length.unknown === 0) return bands;
  const all = length.short + length.medium + length.long + length.unknown;
  const none = length.unknown === 1 ? "1 has no word count, so no length shows it" : `${length.unknown} have no word count, so no length shows them`;
  return `${bands} ${all} ${all === 1 ? "book" : "books"}: ${none}.`;
}

/**
 * The planning sheet's filters (task 5.58, TASK-296, F-65, D-253; mockup `plan`, the `filters`, `filtered` and
 * `filter-none` frames). Controlled: the sheet holds `filters`, so an open recipe slot (5.60) and *Surprise me*
 * (5.62) can set and read them. Three parts, in the order the frames draw them:
 *
 * - *Filter* (`Filter · 2` with two in force), a button that opens the panel in place;
 * - the panel, five fieldsets (*Genre · Tag · Length · Own it · Series*): Genre and Tag are chip menus, the rest
 *   `aria-pressed` chips, each with the books it would leave from `GET /api/plan/filters` (read when the panel opens
 *   and when a filter changes; the old counts stay while the new ones load, a late answer is dropped) and the length
 *   line;
 * - the filters in force, in words, panel open or folded, each a chip that takes it off, *Clear*, and the books
 *   that match in a polite live region that is always in the tree.
 *
 * One choice each; pressing the chosen one takes it off. A choice that leaves none stays pressable. Focus stays on
 * the control: a chip taken off gives it to the next one, else the one before, else *Filter*; *Clear* gives it to *Filter*.
 */
export default function PlanFilters({ target, filters, genreName, onFilters, matches, lead }: {
  target: string;
  filters: PlanFilterSet;
  /** The name of the genre in force (a path's last segment, from the counts' answer), when the sheet knows it. */
  genreName?: string | null;
  /** A filter changed: the whole set, and the name of its genre when the change chose one. */
  onFilters: (next: PlanFilterSet, genreName?: string | null) => void;
  /** The books the sheet lists with the filters as they are, or null while it can't say (loading, or typed matches stand in). */
  matches: number | null;
  /** What comes before *Filter* in its row: *Draft my quarter* (task 5.61). */
  lead?: ReactNode;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<PlanFilterChoices | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [genreFind, setGenreFind] = useState("");
  const [tagFind, setTagFind] = useState("");
  const [tagFound, setTagFound] = useState<{ text: string; tags: PlanFilterChoices["tags"] } | null>(null);
  const filterButton = useRef<HTMLButtonElement>(null);
  const focusAfter = useRef<PlanFilterKey | "filter" | null>(null);
  const query = planFilterQuery(filters);
  // The counts name a genre, and say how many each choice leaves: read while the panel is open, or a genre is in force.
  const wanted = open || filters.genre !== null;

  useEffect(() => {
    if (!wanted) return;
    let live = true;
    fetch(`/api/plan/filters?target=${target}${query}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("filters failed"))))
      .then((body: PlanFilterChoices) => { if (live) { setCounts(body); setFailed(false); } })
      .catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [wanted, target, query, attempt]);

  // The tag box: after a pause, the tags that hold its text, as the other filters leave them. The 30 listed are only
  // the busiest, so a tag further down is found here. A late answer is dropped.
  const tagText = tagFind.trim();
  useEffect(() => {
    if (!open || tagText === "") return;
    let live = true;
    const pause = setTimeout(() => {
      fetch(`/api/plan/filters?target=${target}${query}&tags=${encodeURIComponent(tagText)}`, { cache: "no-store" })
        .then((res) => (res.ok ? res.json() : Promise.reject(new Error("tags failed"))))
        .then((body: PlanFilterChoices) => { if (live) setTagFound({ text: tagText, tags: body.tags }); })
        .catch(() => { /* the busiest 30, narrowed by what was typed, stay */ });
    }, TAG_PAUSE_MS);
    return () => { live = false; clearTimeout(pause); };
  }, [open, tagText, target, query]);

  // Focus follows a chip taken off, once the sheet has redrawn without it.
  useEffect(() => {
    const to = focusAfter.current;
    if (!to) return;
    focusAfter.current = null;
    (to === "filter" ? filterButton.current : document.querySelector<HTMLElement>(`[data-force="${to}"]`))?.focus();
  });

  const inForce = useMemo(() => planFilterWords(
    filters, genreName ?? counts?.genres.find((g) => lower(g.genre) === lower(filters.genre ?? ""))?.name,
  ), [filters, genreName, counts]);
  const n = planFilterCount(filters);

  function change(next: Partial<PlanFilterSet>, name?: string | null) {
    onFilters({ ...filters, ...next }, name);
  }
  function takeOff(key: PlanFilterKey) {
    const keys = inForce.map((f) => f.key);
    const at = keys.indexOf(key);
    const rest = keys.filter((k) => k !== key);
    focusAfter.current = rest[at] ?? rest[at - 1] ?? "filter";
    change({ [key]: null });
  }
  function clear() {
    focusAfter.current = "filter";
    onFilters(NO_PLAN_FILTERS, null);
  }

  // A chip that picks one of a short list of words.
  function pick<K extends "length" | "own" | "series">(key: K, value: NonNullable<PlanFilterSet[K]>, word: string, count: number | undefined) {
    const on = filters[key] === value;
    return (
      <button key={value} type="button" className="chip" aria-pressed={on} data-on={on || undefined}
        onClick={() => change({ [key]: on ? null : value })}>
        {word}
        {count !== undefined && <span className="n">{count}<span className="sr-only"> books</span></span>}
      </button>
    );
  }
  const skeletons = (k: number) => Array.from({ length: k }, (_, i) => <span key={i} className="sk sk-chip pf-sk" aria-hidden="true" />);
  const first = counts === null;

  // Genre: *Any genre* (while one is in force), then every genre at every level with a book, a sub-genre indented.
  const genreFound = lower(genreFind.trim());
  const genreChoices: ButtonChoice[] = [];
  const genreNow = filters.genre === null ? null : lower(filters.genre);
  const genreIn = counts?.genres.find((g) => lower(g.genre) === genreNow);
  if (genreNow !== null) genreChoices.push({ key: "~any", label: "Any genre", current: false, onSelect: () => change({ genre: null }, null) });
  for (const g of counts?.genres ?? []) {
    if (genreFound && !lower(g.genre).includes(genreFound)) continue;
    genreChoices.push({
      key: g.genre, label: g.name, count: g.count, depth: g.depth, current: lower(g.genre) === genreNow,
      onSelect: () => change({ genre: g.genre }, g.name),
    });
  }
  const genreWord = inForce.find((f) => f.key === "genre")?.word;
  // A genre in force that the answer doesn't list leaves none.
  const genreCount = genreNow === null ? undefined : genreIn?.count ?? 0;

  // Tag: the 30 with the most books, or those holding the text typed; a tag in force that isn't listed counts `total`.
  const tagNow = filters.tag === null ? null : lower(filters.tag);
  const listed = tagText !== "" && tagFound?.text === tagText ? tagFound.tags
    : (counts?.tags ?? []).filter((t) => tagText === "" || lower(t.tag).includes(lower(tagText)));
  const tagChoices: ButtonChoice[] = [];
  if (tagNow !== null) tagChoices.push({ key: "~any", label: "Any tag", current: false, onSelect: () => change({ tag: null }) });
  for (const t of listed) {
    tagChoices.push({
      key: t.tag, label: t.tag, count: t.count, current: lower(t.tag) === tagNow, onSelect: () => change({ tag: t.tag }),
    });
  }
  const tagCount = tagNow === null ? undefined
    : (counts?.tags.find((t) => lower(t.tag) === tagNow)?.count ?? counts?.total);

  return (
    <>
      <div className="pf-row">
        {lead}
        <button ref={filterButton} type="button" className="btn sec sm pf-open" aria-expanded={open} aria-controls={open ? panelId : undefined}
          onClick={() => setOpen((o) => !o)}>
          Filter{n > 0 && <> · {n}</>}
        </button>
      </div>
      {open && (
        <div id={panelId} className="pf-panel" role="group" aria-label="Filters">
          <fieldset>
            <legend>Genre</legend>
            <div className="pf-chips">
              {first ? skeletons(1) : (
                <ChipMenu text={genreNow === null ? "Any genre" : genreWord ?? filters.genre!} count={genreCount} active={genreNow !== null}
                  name={genreNow === null ? "Genre: any genre" : `Genre: ${genreWord ?? filters.genre}, ${genreCount} books`}
                  group="Genre" countNoun="books" choices={genreChoices}
                  find={{ label: "Find a genre", value: genreFind, onChange: setGenreFind }} />
              )}
            </div>
          </fieldset>
          <fieldset>
            <legend>Tag</legend>
            <div className="pf-chips">
              {first ? skeletons(1) : (
                <ChipMenu text={filters.tag ?? "Any tag"} count={tagCount} active={tagNow !== null}
                  name={filters.tag === null ? "Tag: any tag" : `Tag: ${filters.tag}, ${tagCount} books`}
                  group="Tag" countNoun="books" choices={tagChoices}
                  find={{ label: "Find a tag", value: tagFind, onChange: setTagFind }} />
              )}
            </div>
          </fieldset>
          <fieldset>
            <legend>Length</legend>
            <div className="pf-chips">
              {first ? skeletons(3) : (["short", "medium", "long"] as PlanLength[]).map((l) => pick("length", l, PLAN_LENGTH_WORDS[l], counts?.length[l]))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Own it</legend>
            <div className="pf-chips">
              {first ? skeletons(3) : (["physical", "audio", "ebook"] as PlanOwned[]).map((o) => pick("own", o, PLAN_OWN_WORDS[o], counts?.own[o]))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Series</legend>
            <div className="pf-chips">
              {first ? skeletons(2) : (["standalone", "series"] as PlanSeries[]).map((s) => pick("series", s, PLAN_SERIES_WORDS[s], counts?.series[s]))}
            </div>
          </fieldset>
          <p className="pf-small">{lengthLine(counts?.length ?? null)}</p>
          {failed && (
            <div className="ps-error">
              <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> Couldn’t count the choices.</p>
              <button type="button" className="btn sec sm" onClick={() => { setFailed(false); setAttempt((a) => a + 1); }}>Try again</button>
            </div>
          )}
        </div>
      )}
      {hasPlanFilters(filters) && (
        <div className="pf-force" role="group" aria-label="Filters in force">
          {inForce.map((f) => (
            <button key={f.key} type="button" className="chip" data-force={f.key} onClick={() => takeOff(f.key)}>
              <span className="sr-only">Take off </span>{f.word}<span aria-hidden="true">×</span>
            </button>
          ))}
          <button type="button" className="btn sm pf-quiet" onClick={clear}>Clear<span className="sr-only"> the filters</span></button>
        </div>
      )}
      {/* Always in the tree, so a screen reader hears each change of the number. */}
      <p className="pf-n" role="status" aria-live="polite">
        {matches !== null && hasPlanFilters(filters) ? `${matches} ${matches === 1 ? "book matches" : "books match"}` : ""}
      </p>
    </>
  );
}
