"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import type { OtherWork, OtherWorkAnswer } from "@/app/api/watch/person/[id]/route";
import Cover from "@/components/Cover";
import { comesBack, HandOnButton, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import { send } from "@/lib/send";
import { ROLES } from "@/lib/watch-person";
import { refusedUndo } from "@/lib/undo-refusal";

/** w185 is the smallest TMDB size that stays sharp at 2× in a 40px cover, as Search's. */
const POSTER_SIZE = "w185";

type Phase =
  | { phase: "idle" }
  | { phase: "pending" }
  | { phase: "ok"; answer: OtherWorkAnswer }
  | { phase: "error"; message: string };

const rowName = (r: OtherWork) => (r.year ? `${r.name} (${r.year})` : r.name);

// Where focus goes when a button here leaves (6.106): the heading, and after a search the first *Add*.
const HEADING = ".person-other > h2";
const ADD: HandOnTo = { kind: "other-add", rest: [HEADING] };
const FIND: HandOnTo = { kind: "other-find", rest: [`.person-other [data-hand-on="${ADD.kind}"]`, HEADING] };

/**
 * *Their other work* on a person's page (task 8.10, TASK-206; F-54, frame B31): a search you start. Nothing is asked
 * until *Find their other work* is tapped; then one `GET /api/watch/person/{id}` (one TMDB call), with its pending
 * and its error drawn (the UX floor). The answer is the films and shows TMDB credits them on that your watchlist
 * lacks, grouped by role as the page is, each with *Add* (TASK-184's `POST /api/watch/titles`, a film to watch, a
 * show with nothing watched) and the add's toast with *Undo*. An add refreshes the page, so the title appears
 * under its role, and leaves this list; its Undo puts it back here.
 *
 * Not B31's *Opens Add with a TMDB search*: the roadmap's search is the person's credits, so the results are here.
 */
export default function PersonOtherWork({ personId, name }: { personId: string; name: string }) {
  const router = useRouter();
  const { push, fail } = useUndo();
  const uid = useId();
  const [state, setState] = useState<Phase>({ phase: "idle" });
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  async function find() {
    if (state.phase === "pending") return;
    setState({ phase: "pending" });
    let res: Response;
    try {
      res = await fetch(`/api/watch/person/${encodeURIComponent(personId)}`);
    } catch {
      setState({ phase: "error", message: "Couldn't reach TMDB. Nothing was looked up." });
      return;
    }
    const body = await res.json().catch(() => null) as (OtherWorkAnswer & { retryIn?: number }) | null;
    if (res.ok && body?.status === "ok") {
      setState({ phase: "ok", answer: body });
      return;
    }
    const message = res.status === 429
      ? `TMDB is busy. Try again in ${body?.retryIn ?? 10} seconds.`
      : res.status === 503 ? "TMDB isn't set up here, so nothing can be looked up."
        : "Couldn't reach TMDB. Nothing was looked up.";
    setState({ phase: "error", message });
  }

  async function add(r: OtherWork) {
    if (busy) return;
    setBusy(r.id);
    try {
      const res = await send<{ ok: boolean; name?: string; change: unknown }>("/api/watch/titles", "POST", { kind: r.kind, tmdbId: r.tmdbId });
      if (!res.ok || !res.body.ok) {
        const label = !res.ok && res.status === 429 ? "TMDB is busy. Nothing was added; try again in a moment."
          : `Couldn't add ${r.name}. Nothing was added.`;
        fail({ label, retry: () => void add(r) });
        return;
      }
      const body = res.body;
      setAdded((s) => new Set(s).add(r.id));
      router.refresh();
      push({
        label: `${body.name ?? r.name} added`,
        undo: async () => {
          const back = await send("/api/watch/titles", "DELETE", { change: body.change });
          if (!back.ok) throw refusedUndo(back);
          comesBack(`other-add:${r.role}-${r.id}`);
          setAdded((s) => {
            const next = new Set(s);
            next.delete(r.id);
            return next;
          });
          router.refresh();
        },
      });
    } catch {
      fail({ label: `Couldn't add ${r.name}. Nothing was added.`, retry: () => void add(r) });
    } finally {
      setBusy(null);
    }
  }

  const pending = state.phase === "pending";
  const results = state.phase === "ok" ? state.answer.results.filter((r) => !added.has(r.id)) : [];

  return (
    <section className="person-other" aria-labelledby={`${uid}h`}>
      <h2 className="s" id={`${uid}h`} tabIndex={-1}>Their other work</h2>
      {state.phase !== "ok" && (
        <>
          <HandOnButton focusId="other-find" to={FIND} className="btn sec person-find" aria-disabled={pending ? true : undefined}
            onClick={() => void find()}>
            {pending ? "Looking them up…" : state.phase === "error" ? "Try again" : "Find their other work"}
          </HandOnButton>
          {state.phase === "idle" && (
            <p className="lede person-find-cap">
              A TMDB search for the films {name} directed or starred in and the shows they created, if they
              aren&rsquo;t in your watchlist. Nothing is looked up until you tap it.
            </p>
          )}
        </>
      )}
      <div role="status" aria-live="polite" className="person-other-status">
        {pending && <span className="sr-only">Looking up {name}&rsquo;s other work</span>}
        {state.phase === "error" && <p className="neutral-error">{state.message}</p>}
        {state.phase === "ok" && results.length === 0 && (
          <p className="lede">Everything TMDB credits {name} with in these roles is in your watchlist.</p>
        )}
      </div>
      {pending && (
        <div className="group results" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="row res wres">
              <span className="cv sk" /><div className="rb"><span className="sk l1" /><span className="sk l2" /></div>
            </div>
          ))}
        </div>
      )}
      {state.phase === "ok" && ROLES.map(({ role, heading }) => {
        const mine = results.filter((r) => r.role === role);
        if (mine.length === 0) return null;
        return (
          <div key={role} className="person-other-role">
            <div className="person-role-head">
              <h3 className="s">{heading}</h3>
              <span className="small muted"><span className="mono">{mine.length}</span> {mine.length === 1 ? "title" : "titles"}</span>
            </div>
            <ul className="group results" aria-label={`${heading}: their other work`}>
              {mine.map((r) => (
                <li key={`${role}-${r.id}`} className="row res wres">
                  <Cover url={r.posterPath ? `${state.answer.imageBase}${POSTER_SIZE}${r.posterPath}` : null} pending={false} />
                  <div className="rb">
                    <span className="rh"><span className="rt">{r.name}</span></span>
                    <span className="wkind">
                      {r.kind === "movie" ? "Film" : "Show"}{r.year && <> · <span className="mono">{r.year}</span></>}
                    </span>
                  </div>
                  <div className="wact">
                    <HandOnButton focusId={`other-add:${r.role}-${r.id}`} to={ADD} className="btn sm res-add"
                      aria-label={`Add ${rowName(r)}`} aria-disabled={busy !== null ? true : undefined}
                      onClick={() => void add(r)}>Add</HandOnButton>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
