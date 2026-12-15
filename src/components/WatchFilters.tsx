"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import ChipMenu from "@/components/ChipMenu";
import type { WatchPeopleAnswer } from "@/app/api/watch/people/route";
import type { PersonMatch, WatchFacets } from "@/db/watch-queries";
import type { Choice } from "@/lib/library-sort";
import {
  PERSON_QUERY_MIN, bandRange, countedLabel, lengthBands, toggleGenre, watchFilterHref, withKind, withPerson, withValue,
  type WatchFilter, type WatchKind,
} from "@/lib/watch-filters";

/**
 * The watch list's filters (task 8.3, TASK-188; F-51; frames B16 and B19): *All · Film · TV*, then on a phone
 * and a tablet the chips *Genre*, *Network*, *Studio*, *Where to watch*, *Person* and (once a kind is chosen)
 * *Length*, each a dropdown of links as the Library's (`ChipMenu`); from 1024px the rail: genre chips that wrap, a
 * *Network*, a *Studio* and a *Where to watch* dropdown, the *Person* field and the *Length* segment. *Where to
 * watch* (task 8.9, TASK-205) offers only the services some title streams on in its latest snapshot, and is drawn
 * only once one does. Every choice is a link to the list with
 * that filter (`watchFilterHref`), so the URL carries it and a reload keeps it. The links are built here, in
 * the browser, from `facets` and `filter`, not in the page's markup (the Library's byte budget, D-175); a
 * dropdown draws its choices only while it is open.
 *
 * The page draws both layouts and CSS shows one (`.wf-chips`, `.wf-rail`), so a control exists once at each
 * width: the hidden one is out of the tab order and the accessibility tree.
 */
export default function WatchFilters({ filter, facets }: { filter: WatchFilter; facets: WatchFacets }) {
  const chosen = filter.genres ?? [];
  const href = (f: WatchFilter) => watchFilterHref(f);

  const kinds: { label: string; kind: WatchKind | undefined }[] = [
    { label: "All", kind: undefined }, { label: "Film", kind: "movie" }, { label: "TV", kind: "tv" },
  ];

  const genreChoices: Choice[] = facets.genres.map((g) => ({
    label: g.name, href: href(toggleGenre(filter, g.name)), current: chosen.includes(g.name),
  }));
  // A genre in the link that the catalog no longer has is still shown, so it can be turned off.
  for (const g of chosen) {
    if (!facets.genres.some((f) => f.name === g)) genreChoices.unshift({ label: g, href: href(toggleGenre(filter, g)), current: true });
  }

  const valueChoices = (key: "network" | "studio" | "provider", names: { name: string }[]): Choice[] => {
    const now = filter[key];
    const list = names.map((n) => ({ label: n.name, href: href(withValue(filter, key, n.name)), current: n.name === now }));
    if (now && !names.some((n) => n.name === now)) list.unshift({ label: now, href: href(withValue(filter, key, undefined)), current: true });
    return [{ label: "Any", href: href(withValue(filter, key, undefined)), current: now === undefined, divider: false }, ...list];
  };
  const networkChoices = valueChoices("network", facets.networks);
  const studioChoices = valueChoices("studio", facets.studios);
  const providerChoices = valueChoices("provider", facets.providers);
  // Nothing has been checked yet, and no filter says otherwise: no *Where to watch* control at all.
  const offerProvider = facets.providers.length > 0 || filter.provider !== undefined;

  const bands = filter.kind ? lengthBands(filter.kind) : [];
  const lengthChoices: Choice[] = [
    { label: "Any", href: href(withValue(filter, "length", undefined)), current: filter.length === undefined },
    ...bands.map((b) => ({ label: b.words, href: href(withValue(filter, "length", b.band)), current: filter.length === b.band })),
  ];
  const lengthWords = filter.kind && filter.length && bandRange(filter.kind, filter.length)
    ? bands.find((b) => b.band === filter.length)?.words : undefined;

  const person = filter.person
    ? { name: facets.person ?? "Someone", role: filter.role, clear: href(withPerson(filter)) }
    : null;
  const personWords = person ? `${person.name}${person.role ? ` · ${person.role}` : ""}` : "";

  const [phonePerson, setPhonePerson] = useState(false);

  return (
    <div className="watch-filters">
      <div className="seg w" role="group" aria-label="Film or TV">
        {kinds.map((k) => (
          <Link key={k.label} prefetch={false} href={href(withKind(filter, k.kind))} aria-current={filter.kind === k.kind || undefined}>
            {k.label}
          </Link>
        ))}
      </div>

      <div className="wf-chips">
        <div className="filters" role="group" aria-label="Filter">
          <ChipMenu text={countedLabel("Genre", chosen.length)} group="Genre" choices={genreChoices} />
          <ChipMenu text={filter.network ? `Network: ${filter.network}` : "Network"} group="Network" choices={networkChoices} />
          <ChipMenu text={filter.studio ? `Studio: ${filter.studio}` : "Studio"} group="Studio" choices={studioChoices} />
          {offerProvider && (
            <ChipMenu text={filter.provider ? `Where to watch: ${filter.provider}` : "Where to watch"} group="Where to watch"
              choices={providerChoices} />
          )}
          {person ? (
            <ChosenPerson words={personWords} clear={person.clear} />
          ) : (
            <button type="button" className="chip dd" aria-expanded={phonePerson} onClick={() => setPhonePerson((o) => !o)}>
              Person
              <svg className="caret" aria-hidden="true" viewBox="0 0 24 24" width="14" height="14"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          )}
          {filter.kind && (
            <ChipMenu text={lengthWords ? `Length: ${lengthWords}` : "Length"} group="Length" choices={lengthChoices} />
          )}
        </div>
        {!person && phonePerson && <PersonField label="Person" filter={filter} />}
      </div>

      <div className="wf-rail">
        <h2 className="wf-head">Filter</h2>
        <div className="wf-field">
          <span className="wf-label" id="wf-genre">Genre</span>
          <div className="chips wrap" role="group" aria-labelledby="wf-genre">
            {genreChoices.map((c) => (
              <Link key={c.label} prefetch={false} href={c.href} className="chip" aria-current={c.current || undefined}>{c.label}</Link>
            ))}
            {genreChoices.length === 0 && <span className="small muted">No genres yet.</span>}
          </div>
        </div>
        <div className="wf-field">
          <span className="wf-label">Network</span>
          <ChipMenu text={filter.network ?? "Any"} name={`Network: ${filter.network ?? "Any"}`} group="Network" choices={networkChoices} />
        </div>
        <div className="wf-field">
          <span className="wf-label">Studio</span>
          <ChipMenu text={filter.studio ?? "Any"} name={`Studio: ${filter.studio ?? "Any"}`} group="Studio" choices={studioChoices} />
        </div>
        {offerProvider && (
          <div className="wf-field">
            <span className="wf-label">Where to watch</span>
            <ChipMenu text={filter.provider ?? "Any"} name={`Where to watch: ${filter.provider ?? "Any"}`} group="Where to watch"
              choices={providerChoices} />
          </div>
        )}
        <div className="wf-field">
          <span className="wf-label">Person</span>
          {person ? <ChosenPerson words={personWords} clear={person.clear} /> : <PersonField label="Person" filter={filter} />}
        </div>
        {filter.kind && (
          <div className="wf-field">
            <span className="wf-label">Length</span>
            <div className="seg w" role="group" aria-label="Length band">
              {lengthChoices.map((c) => (
                <Link key={c.label} prefetch={false} href={c.href} aria-current={c.current || undefined}>{c.label}</Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** A chosen person, *Christopher Nolan · director*, with a named control to take them off. */
function ChosenPerson({ words, clear }: { words: string; clear: string }) {
  return (
    <span className="chip wf-chosen" aria-current="true">
      <span>{words}</span>
      <Link prefetch={false} href={clear} className="wf-x" aria-label={`Clear person filter: ${words}`}>
        <span aria-hidden="true">×</span>
      </Link>
    </span>
  );
}

/** How long the field waits after a keystroke before it asks, and the pairs it asks for (`PEOPLE_LIMIT`). */
const ASK_AFTER_MS = 250;

/**
 * The person field: a combobox over `/api/watch/people` (our own credits, so from two characters, not the
 * three of an outside search). Choosing a match (a click, or Enter on the active one) goes to the list with
 * that person in that role. Arrow keys move through the matches, Esc closes them.
 */
function PersonField({ label, filter }: { label: string; filter: WatchFilter }) {
  const router = useRouter();
  const listId = useId();
  const [text, setText] = useState("");
  const [found, setFound] = useState<PersonMatch[] | null>(null);
  const [active, setActive] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const abort = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => { clearTimeout(timer.current); abort.current?.abort(); }, []);

  async function ask(q: string) {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    try {
      const res = await fetch(`/api/watch/people?q=${encodeURIComponent(q)}`, { signal: ctl.signal });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as WatchPeopleAnswer;
      setFound(body.people);
      setActive(-1);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setFound([]);
    }
  }

  function change(value: string) {
    setText(value);
    clearTimeout(timer.current);
    abort.current?.abort();
    const q = value.trim();
    if (q.length < PERSON_QUERY_MIN) {
      setFound(null);
      return;
    }
    timer.current = setTimeout(() => void ask(q), ASK_AFTER_MS);
  }

  function choose(m: PersonMatch) {
    setText("");
    setFound(null);
    router.push(watchFilterHref(withPerson(filter, { id: m.id, role: m.role })));
  }

  const open = found !== null && found.length > 0;
  return (
    <div className="wf-person">
      <input type="search" className="wf-input" role="combobox" aria-label={label} aria-autocomplete="list" autoComplete="off"
        placeholder="Director, creator, actor" aria-expanded={open} aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined} value={text}
        onChange={(e) => change(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") { setFound(null); setActive(-1); }
          else if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
            e.preventDefault();
            setActive((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + found.length) % found.length);
          } else if (open && e.key === "Enter" && active >= 0) {
            e.preventDefault();
            choose(found[active]);
          }
        }} />
      {open && (
        <ul id={listId} role="listbox" aria-label={`${label} matches`} className="menu wf-matches">
          {found.map((m, i) => (
            <li key={`${m.id}-${m.role}`} id={`${listId}-${i}`} role="option" aria-selected={i === active} className="opt"
              onMouseDown={(e) => { e.preventDefault(); choose(m); }}>
              <span>{m.name} · {m.role}</span>
              <span className="mono n">{m.titles}</span>
            </li>
          ))}
        </ul>
      )}
      {found !== null && found.length === 0 && <p className="small muted wf-none" role="status">No one by that name in your list.</p>}
    </div>
  );
}
