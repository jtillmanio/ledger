"use client";

import { useId, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";
import type { SearchAnswer } from "@/app/api/metron/search/route";
import Cover, { Pending } from "@/components/Cover";
import { HandOnButton, type HandOnTo } from "@/components/HandOn";
import { coverMonth, type SearchResult } from "@/lib/issue-search";
import { send } from "@/lib/send";
import { useSearch } from "@/lib/use-search";

/** What Add issues can ask of the search. */
export type IssueSearchHandle = {
  /** After an insert: the last search again (from the cache), so its rows read *already in this run*. */
  rerun: () => void;
};

/** *Try again* goes once it is pressed: the keyboard waits in the box, then goes to the first result (6.106). */
const RETRY: HandOnTo = { kind: "search-retry", rest: ["#issue-q"] };

/** `in 1 run · Thor Tales`, as the mockup has it; `in 3 runs` past one. */
const runCount = (n: number, titles: string[]) =>
  n === 1 && titles[0] ? `in 1 run · ${titles[0]}` : `in ${n} ${n === 1 ? "run" : "runs"}`;

/**
 * Add issues, the *Search* half (task 1.3b, 1.22). It searches as you type
 * (`useSearch`: 3 characters and a 500 ms pause, or Enter at once): your
 * catalog first, then Metron, through `POST /api/metron/search`, which asks
 * Metron nothing for a label that doesn't parse. Each result is tapped **Add**
 * to stage it in the shared review; the catalog's own rows say where they
 * already are (*in 2 runs*), one already in this run has no Add, and a row only
 * Metron has says *Metron*. Each row is named by its label and that tag.
 * A chosen row says *✓ Added* only once its line needs no answer; until then
 * *✓ Selected*, and what it waits for (6.111).
 * Loading, rate-limited and error are each a `role="status"` line, once per
 * request; rate-limited counts Metron's wait down, holds the search, and
 * retries once at 0. *Type it instead* always works, with the query carried
 * over. *Try again* pressed with the keyboard leaves focus in the box while the
 * search is out, then on the first result's *Add*.
 * `initialQuery` pre-fills the field (an inbox note's text, task 1.4b) and
 * searches nothing until it is typed in or submitted.
 */
export default function IssueSearch({ ref, runId, staged, waiting: unanswered, placed, onToggle, onAnswer, onTypeInstead, initialQuery = "" }: {
  ref?: Ref<IssueSearchHandle>;
  runId: string;
  initialQuery?: string;
  /** Keys of the staged results. */
  staged: Set<string>;
  /** The staged results whose line in the review needs an answer first: key to what it is about, "" when that is all. */
  waiting?: Map<string, string>;
  /** Keys of what the run holds now, whatever it held when the search answered: those have no Add. */
  placed: Set<string>;
  onToggle: (result: SearchResult) => void;
  onAnswer: (answer: SearchAnswer) => void;
  onTypeInstead: (query: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);

  const search = useSearch<SearchAnswer>(async (query, signal) => {
    const res = await send<SearchAnswer>("/api/metron/search", "POST", { q: query, runId }, { signal });
    if (!res.ok) throw new Error(String(res.status));
    return res.body;
  }, {
    initialQuery,
    onAnswer,
    waitOf: (answer) => (answer.status === "rate_limited" ? answer.retryIn ?? 60 : null),
  });
  const { q, state, left } = search;
  const waiting = left > 0;

  // Try again was pressed with the keyboard, and its answer isn't in yet.
  const again = useRef(false);
  useLayoutEffect(() => {
    if (state.phase === "loading" || !again.current) return;
    again.current = false;
    if (state.phase !== "answered" || state.answer.status !== "ok" || document.activeElement !== input.current) return;
    document.querySelector<HTMLElement>(".res-add")?.focus();
  }, [state]);

  useImperativeHandle(ref, () => ({
    rerun: () => {
      if (state.phase !== "idle") search.run(state.q);
    },
  }));
  const answered = state.phase === "answered" ? state : null;
  // Enter on the query already out does nothing; on a newer one it searches at once.
  const busySearching = state.phase === "loading" && state.q === q.trim();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (waiting || busySearching) return;
    if (!search.submit()) input.current?.focus();
  }

  const typeInstead = (
    <button type="button" className="btn sec sm" onClick={() => onTypeInstead(answered?.q ?? q)}>Type it instead</button>
  );
  const answer = answered?.answer;
  const catalog = answer?.catalog ?? [];
  const metron = answer?.metron ?? [];

  let line: React.ReactNode = null;
  let tone = "";
  if (state.phase === "loading") {
    line = <><span className="spin" aria-hidden="true" />Searching your catalog, then Metron…</>;
  } else if (state.phase === "failed" || answer?.status === "error") {
    tone = "err";
    line = (
      <>
        <span className="x" aria-hidden="true">×</span>
        <span>{answer?.unconfigured
          ? "Metron isn't set up. Only your catalog was searched."
          : "Metron didn't respond."}</span>
        {!answer?.unconfigured && (
          <HandOnButton focusId={RETRY.kind} to={RETRY} className="btn sec sm" onClick={(e) => {
            // `detail` is 0 for a key press: a mouse press leaves focus where you put it next.
            again.current = e.detail === 0;
            search.run(state.phase === "failed" ? state.q : answered!.q);
          }}>Try again</HandOnButton>
        )}
        {typeInstead}
      </>
    );
  } else if (answer?.status === "rate_limited") {
    tone = "wait";
    line = waiting ? (
      <>
        <span aria-hidden="true">⏳</span>
        <span>Metron is busy. Retrying in <b className="mono">{left}s</b>.</span>
        {typeInstead}
      </>
    ) : (
      <><span>Metron is busy. Try again later.</span>{typeInstead}</>
    );
  } else if (answer?.status === "too_many") {
    line = <><span>Up to 10 issues a search. <i>Type it</i> takes any range.</span>{typeInstead}</>;
  } else if (answer?.status === "empty") {
    line = <span>Type a series, then a number or a range: <span className="mono">thor 337-340</span>.</span>;
  } else if (answer?.status === "ok" && answer.cut) {
    // Only Metron's first page is read, so what you want can be past it: not "nothing on Metron".
    line = (
      <>
        <span>Metron has more matches than fit here. Add the year: <span className="mono">thor (1966) 337</span>.</span>
        {catalog.length + metron.length === 0 && typeInstead}
      </>
    );
  } else if (answer?.status === "ok" && catalog.length + metron.length === 0) {
    line = <><span>Nothing in your catalog or on Metron for <b>{answered!.q}</b>.</span>{typeInstead}</>;
  }

  return (
    <>
      <form className="isearch" role="search" onSubmit={submit}>
        <label htmlFor="issue-q" className="add-label">Series and number</label>
        <div className="isearch-row">
          <input id="issue-q" ref={input} type="search" className="txt" enterKeyHint="search" autoComplete="off"
            spellCheck={false} placeholder="thor 337-340" value={q} onChange={(e) => {
              again.current = false; // you are typing another search
              search.change(e.target.value);
            }} />
          <button type="submit" className="btn" aria-disabled={waiting || busySearching ? true : undefined}
            aria-describedby={waiting ? "search-wait" : undefined}>Search</button>
        </div>
      </form>
      <p className="small muted seg-note">Searches your catalog, then Metron.</p>
      <div role="status" aria-live="polite" id="search-wait">
        {line && <div className={`statusline${tone ? ` ${tone}` : ""}`}>{line}</div>}
      </div>

      {state.phase === "loading" && (
        <div className="group results" aria-hidden="true">
          {[0, 1].map((i) => (
            <div key={i} className="row res">
              <span className="cv sk" /><div className="rb"><span className="sk l1" /><span className="sk l2" /></div>
            </div>
          ))}
        </div>
      )}
      {catalog.length > 0 && (
        <Results title="In your catalog" more={String(catalog.length)} rows={catalog} staged={staged} waiting={unanswered} placed={placed} onToggle={onToggle} />
      )}
      {metron.length > 0 && (
        <Results title="From Metron" more={`${metron.length} new`} rows={metron} staged={staged} waiting={unanswered} placed={placed} onToggle={onToggle} />
      )}
      {answer && catalog.length + metron.length > 0 && (
        <p className="small muted fallback">Not what you meant? {typeInstead} Your search is kept.</p>
      )}
    </>
  );
}

function Results({ title, more, rows, staged, waiting, placed, onToggle }: {
  title: string; more: string; rows: SearchResult[]; staged: Set<string>; waiting?: Map<string, string>; placed: Set<string>;
  onToggle: (r: SearchResult) => void;
}) {
  const uid = useId();
  return (
    <>
      {/* h2: the page's next level under its h1, beside Selected and Where they land (task 1.22, axe heading-order). */}
      <h2 className="s">{title}<span className="more">{more}</span></h2>
      <ul className="group results" aria-label={title}>
        {rows.map((r, i) => {
          const on = staged.has(r.key);
          const here = placed.has(r.key);
          const about = on && !here ? waiting?.get(r.key) : undefined;
          const waits = about !== undefined;
          const when = coverMonth(r.coverDate);
          // Named by its label and its first tag: where it came from (task 1.22).
          const id = `${uid}${i}`;
          return (
            <li key={r.key} className="row res" data-staged={on || undefined} aria-labelledby={`${id}t ${id}g`}>
              <Cover url={r.coverUrl} pending={r.pending === true} />
              <div className="rb">
                <span className="rh"><span className="rt" id={`${id}t`}>{r.label}</span>{when && <span className="rm mono">{when}</span>}</span>
                <div className="res-tags">
                  {here ? <span className="tag" id={`${id}g`}>already in this run</span>
                    : r.issueId !== null ? <span className="tag" id={`${id}g`}>{runCount(r.runs, r.runTitles)}</span>
                      : <span className="tag" id={`${id}g`}>Metron</span>}
                  {r.unparseable && <span className="tag">not a recognized label</span>}
                  {r.idTaken && <span className="tag">id taken</span>}
                  {waits && <span className="tag tag-held" id={`${id}w`}>needs an answer{about && `: ${about}`}</span>}
                  {r.pending && <Pending />}
                </div>
              </div>
              {!here && (
                <button type="button" className="btn sm res-add" aria-pressed={on}
                  aria-label={`${waits ? "Selected" : "Add"} ${r.label}`} aria-describedby={waits ? `${id}w` : undefined}
                  onClick={() => onToggle(r)}>
                  {waits ? "✓ Selected" : on ? "✓ Added" : "Add"}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
