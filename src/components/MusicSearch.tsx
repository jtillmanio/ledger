"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import type { MusicSearchAnswer, MusicSearchResult } from "@/app/api/music/search/route";
import MusicTrim, { listed, withType } from "@/components/MusicTrim";
import { useUndo } from "@/components/Undo";
import type { FollowChange, Followed, FollowedAlbum, ReleaseType } from "@/db/music-writes";
import { undoError } from "@/lib/undo-refusal";
import { useSearch } from "@/lib/use-search";

/** What the search route answers: its artists, or MusicBrainz's failure (the route's 429, 502 and 503 bodies). */
type Answer =
  | MusicSearchAnswer
  | { status: "rate_limited"; retryIn: number }
  | { status: "error"; reason: "failed" | "unconfigured" | "not_found" };

type Follow = NonNullable<MusicSearchResult["followed"]>;

/** Example queries on the first run (roadmap 9.2): one name four artists share, a band, a person. */
const EXAMPLES = ["Genesis", "Radiohead", "Nina Simone"];

/** A follow's state as a row says it: `want` is *following* (D-248). */
const STATES: Record<string, { text: string; glyph: string | null; tone: string }> = {
  want: { text: "following", glyph: null, tone: "dn" },
  listening: { text: "listening", glyph: "◐", tone: "rg" },
};

/** What tells same-named artists apart: MusicBrainz's disambiguation, else where and when they began. */
const noteOf = (r: MusicSearchResult) =>
  r.disambiguation ?? ([r.area, r.beginYear && `since ${r.beginYear}`].filter(Boolean).join(", ") || null);
const rowName = (r: MusicSearchResult) => {
  const n = noteOf(r);
  return n ? `${r.name} (${n})` : r.name;
};

const send = (path: string, method: "POST" | "DELETE", body: unknown) =>
  fetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const FOLLOW_API = "/api/music/artists";
const HIDE_API = "/api/music/not-for-me";

/**
 * Add an artist, the *Search* (task 9.2, TASK-231; F-55; frames C3 and C17–C19; D-28, D-64, D-84, D-248). One box asks
 * MusicBrainz through `POST /api/music/search` (`useSearch`: 3 characters and a 500 ms pause, or Enter at once). Each
 * result is the artist's name with MusicBrainz's note, so same-named artists are told apart; one you follow shows its
 * state and **Open**, not **Add**.
 *
 * **Add** follows through `POST /api/music/artists` and opens the trim (`MusicTrim`) in place of the results: the
 * release types and *Not for me*, each written as it is pressed. **Open** brings the trim back by following again with
 * no types, which keeps the follow as it is, until the artist has a page (9.3, TASK-233). The follow's toast names the
 * artist, and its **Undo** takes back the types changed since, newest first, then the follow: the server refuses the
 * follow's own change once the types have moved on. *Not for me* has its own toast, which commits the follow (one
 * toast at a time).
 *
 * Loading, rate-limited (a countdown, one retry at 0) and error are each a `role="status"` line, the error a grey `×`.
 * There is no freeform path (D-28), so an error and an empty result offer **Save to inbox**: the query as a Music
 * note. `initialQuery` (an inbox note's text) fills the box and searches nothing until submitted; `note` rides with the
 * first follow, which resolves it (D-64). `first` is /music's first run: a big box, with example queries.
 */
export default function MusicSearch({ initialQuery = "", note = null, first = false }: {
  initialQuery?: string;
  note?: number | null;
  first?: boolean;
}) {
  const { push, fail } = useUndo();
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);

  /** What a follow or its undo made of a row, by the artist's MusicBrainz id. */
  const [follows, setFollows] = useState<Record<string, Follow | null>>({});
  const [trim, setTrim] = useState<{ mbid: string; followed: Followed } | null>(null);
  /** The one write in flight: a control's press is dropped until it is done, a toast's waits for it. */
  const writing = useRef<Promise<unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  /** Each artist's changes since its follow, oldest first: the follow, then its chips. What the follow's Undo takes back. */
  const changes = useRef<Record<string, FollowChange[]>>({});
  /** The types each follow keeps as the server last said: a chip, or its Retry, turns one of these on or off. */
  const kept = useRef<Record<string, string[]>>({});
  /** Counts searches, so a follow answered after a newer search doesn't open its trim over that one's results. */
  const searches = useRef(0);
  /** The row focus goes back to once the trim has closed. */
  const backTo = useRef<string | null>(null);
  /** The note rides with the first follow that resolves it; an undo reopens it, so the next follow sends it again. */
  const noteSent = useRef(false);
  /** *Save to inbox*: the query kept, once it has been; or why it wasn't. */
  const [saved, setSaved] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const search = useSearch<Answer>(async (query, signal) => {
    const res = await fetch("/api/music/search", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: query }), signal,
    });
    // MusicBrainz's own failures answer as data; anything else (a 400, a dropped connection) is a failed request.
    if (res.ok || res.status === 429 || res.status === 502 || res.status === 503) return await res.json() as Answer;
    throw new Error(String(res.status));
  }, {
    initialQuery,
    onSearch: () => {
      searches.current++;
      setTrim(null);
      setSaved(null);
      setSaveFailed(false);
    },
    waitOf: (answer) => (answer.status === "rate_limited" ? answer.retryIn : null),
  });
  const { q, state, left } = search;
  const waiting = left > 0;

  /** The open trim. An emptied box closes it, as a new search does: there are no results left to go back to. */
  const open = state.phase === "idle" ? null : trim;

  useEffect(() => {
    if (open || !backTo.current) return;
    const row = document.getElementById(`${uid}act-${backTo.current}`);
    backTo.current = null;
    if (document.activeElement === document.body) (row ?? input.current)?.focus();
  }, [open, follows, uid]);

  const answered = state.phase === "answered" ? state : null;
  const answer = answered?.answer;
  // Enter on the query already out does nothing; on a newer one it searches at once.
  const busySearching = state.phase === "loading" && state.q === q.trim();
  /** The query a result or a failure belongs to: what *Save to inbox* keeps. */
  const query = state.phase === "idle" ? q.trim() : state.q;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (waiting || busySearching) return;
    if (!search.submit()) input.current?.focus();
  }

  function tryExample(text: string) {
    search.change(text);
    search.run(text);
    input.current?.focus();
  }

  async function saveToInbox() {
    if (saving || !query) return;
    setSaving(true);
    setSaveFailed(false);
    try {
      const res = await send("/api/inbox", "POST", { text: query, kind: "music" });
      if (!res.ok) throw new Error(String(res.status));
      setSaved(query);
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  }

  /**
   * Runs one write at a time. A press while another is out is dropped, as its control says (`aria-disabled`); a
   * toast's Undo or Retry (`wait`) takes its turn instead, since its toast goes when it is pressed.
   */
  async function write(work: () => Promise<void>, wait = false) {
    while (writing.current) {
      if (!wait) return;
      await writing.current;
    }
    setBusy(true);
    const p = work();
    writing.current = p.catch(() => {});
    try {
      await p;
    } finally {
      writing.current = null;
      setBusy(false);
    }
  }

  /** A follow's answer, or the line that says why there is none. */
  async function follow(body: { mbid: string; types?: ReleaseType[]; note?: number }, failed: string, nothing: string): Promise<Followed | string> {
    try {
      const res = await send(FOLLOW_API, "POST", body);
      const answer = await res.json().catch(() => null);
      if (res.ok && answer?.ok) return answer as Followed;
      return res.status === 429 ? `MusicBrainz is busy. ${nothing}; try again in a moment.` : `${failed}. ${nothing}.`;
    } catch {
      return `${failed}. ${nothing}.`;
    }
  }

  /**
   * The changes since a follow, taken back newest first, then the follow itself. Throws on the first refusal; the types
   * taken back by then stay so, and the trim shows them.
   */
  async function takeBack(mbid: string, resolved: boolean) {
    await write(async () => {
      const made = changes.current[mbid] ?? [];
      let was: Follow | null = null;
      while (made.length > 0) {
        const change = made[made.length - 1];
        const res = await send(FOLLOW_API, "DELETE", { change });
        if (!res.ok) throw await undoError(res);
        made.pop();
        const { before } = change;
        // What the artist is left as: nothing, unless they were followed already (a Retry after a lost answer).
        was = before && { artistId: change.artistId, state: before.state };
        if (before) kept.current[mbid] = before.releaseTypes;
        // A chip's change undone, with the follow's still to go: the trim shows the types as they are now.
        if (before) setTrim((t) => (t?.mbid === mbid ? { mbid, followed: { ...t.followed, releaseTypes: before.releaseTypes } } : t));
      }
      if (resolved) noteSent.current = false;
      setFollows((f) => ({ ...f, [mbid]: was }));
      backTo.current = mbid;
      setTrim((t) => (t?.mbid === mbid ? null : t));
    }, true);
  }

  const add = (r: MusicSearchResult, wait = false) => write(async () => {
    const asked = searches.current;
    const sendNote = note !== null && !noteSent.current;
    const f = await follow({ mbid: r.mbid, ...(sendNote && { note }) }, `Couldn't add ${r.name}`, "Nothing was added");
    if (typeof f === "string") {
      fail({ label: f, retry: () => void add(r, true) });
      return;
    }
    const resolved = f.note !== null;
    if (resolved) noteSent.current = true;
    changes.current[r.mbid] = [f.change];
    kept.current[r.mbid] = f.releaseTypes;
    setFollows((all) => ({ ...all, [r.mbid]: { artistId: f.artistId, state: f.state } }));
    if (asked === searches.current) setTrim({ mbid: r.mbid, followed: f });
    const n = listed(f).length;
    push({
      label: `Following ${f.name}`,
      detail: `${n} ${n === 1 ? "album" : "albums"} to listen to`,
      undo: () => takeBack(r.mbid, resolved),
    });
  }, wait);

  /** **Open**: the follow again with no types, which changes nothing it holds and answers its albums. */
  const reopen = (r: MusicSearchResult, wait = false) => write(async () => {
    const asked = searches.current;
    const f = await follow({ mbid: r.mbid }, `Couldn't open ${r.name}`, "Nothing changed");
    if (typeof f === "string") {
      fail({ label: f, retry: () => void reopen(r, true) });
      return;
    }
    kept.current[r.mbid] = f.releaseTypes;
    if (asked === searches.current) setTrim({ mbid: r.mbid, followed: f });
  }, wait);

  /** One chip. Its Retry turns the same type on or off among the types kept by then, never the list it first sent. */
  const setType = (mbid: string, name: string, type: ReleaseType, on: boolean, wait = false) => write(async () => {
    const types = withType(kept.current[mbid] ?? [], type, on);
    if (types.length === 0) return;
    const f = await follow({ mbid, types }, `Couldn't change what you keep of ${name}`, "Nothing changed");
    if (typeof f === "string") {
      fail({ label: f, retry: () => void setType(mbid, name, type, on, true) });
      return;
    }
    changes.current[mbid]?.push(f.change);
    kept.current[mbid] = f.releaseTypes;
    setTrim((t) => (t?.mbid === mbid ? { mbid, followed: f } : t));
  }, wait);

  /** Marks one album in the open trim, by *Not for me* or its undo. */
  const mark = (mbid: string, id: string, status: string) => setTrim((t) => (t?.mbid === mbid ? {
    mbid, followed: { ...t.followed, albums: t.followed.albums.map((a) => (a.id === id ? { ...a, status } : a)) },
  } : t));

  const hide = (mbid: string, album: FollowedAlbum, wait = false) => write(async () => {
    const failed = () => fail({
      label: `Couldn't take ${album.title} off. Nothing changed.`, retry: () => void hide(mbid, album, true),
    });
    try {
      const res = await send(HIDE_API, "POST", { albumIds: [album.id] });
      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.ok) return failed();
      mark(mbid, album.id, "not_for_me");
      push({
        label: `${album.title} taken off`,
        detail: "Not for me",
        undo: () => write(async () => {
          const back = await send(HIDE_API, "DELETE", { change: body.change });
          if (!back.ok) throw await undoError(back);
          mark(mbid, album.id, "to_listen");
        }, true),
      });
    } catch {
      failed();
    }
  }, wait);

  const artists = answer?.status === "ok" ? answer.artists : [];
  const keepSlate = (why: string) => (
    <div className="slate keep">
      <h2 className="s">Keep it for later</h2>
      {saved !== null ? (
        <p role="status">Saved to your Inbox. <Link href="/inbox">Open Inbox</Link></p>
      ) : (
        <>
          <p>{why}</p>
          {saveFailed && <p className="neutral-error">Couldn&rsquo;t save it. Try again.</p>}
          <button type="button" className="btn" aria-disabled={saving ? true : undefined} onClick={() => void saveToInbox()}>
            Save to inbox
          </button>
        </>
      )}
    </div>
  );

  let line: React.ReactNode = null;
  let tone = "";
  let slate: React.ReactNode = null;
  if (state.phase === "loading") {
    line = <><span className="spin" aria-hidden="true" />Searching artists…</>;
  } else if (state.phase === "failed" || answer?.status === "error") {
    const unconfigured = answer?.status === "error" && answer.reason === "unconfigured";
    tone = "err";
    line = (
      <>
        <span className="x" aria-hidden="true">×</span>
        <span>
          {unconfigured ? "MusicBrainz isn’t set up. Nothing was added." : "MusicBrainz didn’t answer. Nothing was added."}
          {!unconfigured && <> <span className="muted">It limits how fast anyone can ask; a minute usually does it.</span></>}
        </span>
        {!unconfigured && (
          <button type="button" className="btn sec sm" onClick={() => search.run(query)}>Try again</button>
        )}
      </>
    );
    slate = keepSlate("Save the search as an Inbox note, then add the artist when MusicBrainz is back.");
  } else if (answer?.status === "rate_limited") {
    tone = "wait";
    line = waiting
      ? <><span aria-hidden="true">⏳</span><span>MusicBrainz is busy. Retrying in <b className="mono">{left}s</b>.</span></>
      : <span>MusicBrainz is busy. Try again later.</span>;
    slate = keepSlate("Save the search as an Inbox note and add the artist later.");
  } else if (answer?.status === "ok" && artists.length === 0) {
    line = <span><b>Nothing on MusicBrainz matches “{answered!.q}”.</b> Check the spelling.</span>;
    slate = keepSlate("Save the search as an Inbox note, then add it here when MusicBrainz has it.");
  } else if (answer?.status === "ok" && !open) {
    line = <span>Artists on MusicBrainz, each with its note. {artists.length} found.</span>;
  }

  return (
    <>
      <form className={`isearch${first ? " first" : ""}`} role="search" onSubmit={submit}>
        <label htmlFor={`${uid}q`} className="add-label">{first ? "Find an artist" : "Artist"}</label>
        <div className="isearch-row">
          <input id={`${uid}q`} ref={input} type="search" className="txt" enterKeyHint="search" autoComplete="off"
            spellCheck={false} placeholder="genesis" value={q} onChange={(e) => search.change(e.target.value)} />
          <button type="submit" className="btn" aria-disabled={waiting || busySearching ? true : undefined}
            aria-describedby={waiting ? `${uid}w` : undefined}>Search</button>
        </div>
      </form>
      <p className="small muted seg-note">
        Search MusicBrainz after three letters. Adding an artist follows it and lists its albums for you to trim.
      </p>
      {first && state.phase === "idle" && (
        <div className="wex" role="group" aria-label="Example searches">
          <span className="small muted">Try</span>
          {EXAMPLES.map((e) => (
            <button key={e} type="button" className="btn sec sm" onClick={() => tryExample(e)}>{e}</button>
          ))}
        </div>
      )}
      <div role="status" aria-live="polite" id={`${uid}w`}>
        {line && <div className={`statusline wline${tone ? ` ${tone}` : ""}`}>{line}</div>}
      </div>

      {state.phase === "loading" && (
        <div className="group results" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="row res wres"><div className="rb"><span className="sk l1" /><span className="sk l2" /></div></div>
          ))}
        </div>
      )}
      {open ? (
        <MusicTrim key={open.mbid} followed={open.followed} busy={busy}
          onType={(type, on) => void setType(open.mbid, open.followed.name, type, on)}
          onHide={(album) => void hide(open.mbid, album)}
          onDone={() => { backTo.current = open.mbid; setTrim(null); }} />
      ) : artists.length > 0 && (
        <ul className="group results" aria-label="Artists">
          {artists.map((r, i) => {
            const id = `${uid}r${i}`;
            const here = r.mbid in follows ? follows[r.mbid] : r.followed;
            const badge = here ? STATES[here.state] ?? STATES.want : null;
            const about = noteOf(r);
            return (
              <li key={r.mbid} className="row res wres" aria-labelledby={`${id}n ${id}k`}>
                <div className="rb">
                  <span className="rh"><span className="rt" id={`${id}n`}>{r.name}</span></span>
                  {about && <span className="wkind" id={`${id}k`}>{about}</span>}
                </div>
                <div className="wact">
                  {badge && <span className={`bdg ${badge.tone}`}>{badge.glyph && <span aria-hidden="true">{badge.glyph}</span>}{badge.text}</span>}
                  <button type="button" id={`${uid}act-${r.mbid}`} className={`btn sm res-add${here ? " sec" : ""}`}
                    aria-label={`${here ? "Open" : "Add"} ${rowName(r)}`} aria-disabled={busy ? true : undefined}
                    onClick={() => void (here ? reopen(r) : add(r))}>{here ? "Open" : "Add"}</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {slate}
    </>
  );
}
