"use client";

import { useEffect, useId, useRef } from "react";
import type { Followed, FollowedAlbum, ReleaseType } from "@/db/music-writes";

/** The release types in the screen's order (`RELEASE_TYPES`), each as its chip and, on a row, one album of it. */
const TYPES: Record<ReleaseType, { chip: string; one: string }> = {
  studio: { chip: "Studio albums", one: "Studio album" },
  ep: { chip: "EPs", one: "EP" },
  single: { chip: "Singles", one: "Single" },
  live: { chip: "Live", one: "Live" },
  compilation: { chip: "Compilations", one: "Compilation" },
};
const ORDER = Object.keys(TYPES) as ReleaseType[];

/** The kept types with one turned on or off, in the screen's order. */
export const withType = (types: string[], type: ReleaseType, on: boolean): ReleaseType[] =>
  ORDER.filter((t) => (t === type ? on : types.includes(t)));

/** The albums the trim lists: the kept types', without what is *Not for me*. */
export const listed = (f: Pick<Followed, "albums" | "releaseTypes">): FollowedAlbum[] =>
  f.albums.filter((a) => f.releaseTypes.includes(a.releaseType) && a.status !== "not_for_me");

/**
 * The trim on follow (task 9.2, TASK-231; F-55; frame C18; D-248): what following an artist put on your list. The
 * release types are toggles, studio albums alone on a new follow, each with how many MusicBrainz has; the last one on
 * stays on, since a follow keeps at least one type. Below them the albums those types keep, in release order, and
 * *Not for me* on each still to listen. Every press writes at once, so there is no Add bar (C18 draws one):
 * **Done** goes back to the results. `MusicSearch` holds the writes and their undos.
 */
export default function MusicTrim({ followed, busy, onType, onHide, onDone }: {
  followed: Followed;
  busy: boolean;
  onType: (type: ReleaseType, on: boolean) => void;
  onHide: (album: FollowedAlbum) => void;
  onDone: () => void;
}) {
  const uid = useId();
  const head = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** The album just asked off, and the one after it: focus goes there once the row has gone. */
  const leaving = useRef<{ id: string; next: string | null } | null>(null);
  const rows = listed(followed);
  const on = ORDER.filter((t) => followed.releaseTypes.includes(t));

  // The pressed **Add** went with the results, so focus is nowhere: the heading takes it. Not from the box, where the
  // next artist may be being typed while MusicBrainz answered.
  useEffect(() => { if (document.activeElement === document.body) head.current?.focus(); }, []);
  useEffect(() => {
    const left = leaving.current;
    if (!left || rows.some((a) => a.id === left.id)) return;
    leaving.current = null;
    if (document.activeElement !== document.body) return;
    const next = [...(list.current?.querySelectorAll<HTMLButtonElement>("button[data-album]") ?? [])]
      .find((b) => b.dataset.album === left.next);
    (next ?? head.current)?.focus();
  });

  function hide(album: FollowedAlbum) {
    const open = rows.filter((a) => a.status === "to_listen");
    const i = open.findIndex((a) => a.id === album.id);
    leaving.current = { id: album.id, next: (open[i + 1] ?? open[i - 1])?.id ?? null };
    onHide(album);
  }

  return (
    <section className="mtrim" aria-labelledby={`${uid}h`}>
      <h2 id={`${uid}h`} ref={head} tabIndex={-1}>Following {followed.name}</h2>
      <p className="lede">
        {followed.disambiguation && <>{followed.disambiguation}. </>}
        Choose the kinds of release to keep, and take off what isn&rsquo;t for you.
      </p>
      <div className="mtypes" role="group" aria-label="Release types">
        {ORDER.map((t) => {
          const pressed = on.includes(t);
          const last = pressed && on.length === 1;
          return (
            <button key={t} type="button" className="chip" aria-pressed={pressed}
              aria-disabled={last || busy ? true : undefined} aria-describedby={last ? `${uid}last` : undefined}
              onClick={() => { if (!last && !busy) onType(t, !pressed); }}>
              {TYPES[t].chip}<span className="n">{followed.albums.filter((a) => a.releaseType === t).length}</span>
            </button>
          );
        })}
      </div>
      {on.length === 1 && <p id={`${uid}last`} className="small muted">Keep at least one kind on.</p>}
      {rows.length === 0 ? (
        <p className="lede">None of these on your list. Turn on another kind to add some.</p>
      ) : (
        <ul ref={list} className="group results" aria-label="Albums to listen to">
          {rows.map((a) => (
            <li key={a.id} className="row res">
              <div className="rb">
                <span className="rh"><span className="rt">{a.title}</span></span>
                <span className="wkind">
                  {TYPES[a.releaseType as ReleaseType].one}
                  {a.releaseYear !== null && <> · <span className="mono">{a.releaseYear}</span></>}
                </span>
              </div>
              {a.status === "to_listen" ? (
                <button type="button" className="btn sec sm" data-album={a.id} aria-label={`Not for me: ${a.title}`}
                  aria-disabled={busy ? true : undefined} onClick={() => { if (!busy) hide(a); }}>Not for me</button>
              ) : (
                <span className="bdg dn">{a.status}</span>
              )}
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn mtrim-done" onClick={onDone}>Done</button>
    </section>
  );
}
