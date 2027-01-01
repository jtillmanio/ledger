"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SearchAnswer } from "@/app/api/metron/search/route";
import InsertPreview, { type After } from "@/components/InsertPreview";
import IssueSearch, { type IssueSearchHandle } from "@/components/IssueSearch";
import ReviewTable from "@/components/ReviewTable";
import RunChip from "@/components/RunChip";
import { useUndo } from "@/components/Undo";
import { useLastRunAdded } from "@/components/nav/ShellFrame";
import { parseBulk, type KnownSeries, type VolumeRule } from "@/lib/bulk-parse";
import { buildReview, forget, labelKey, type Catalog, type Choices, type Placement } from "@/lib/bulk-review";
import type { SearchResult } from "@/lib/issue-search";
import { send } from "@/lib/send";
import { refusedUndo } from "@/lib/undo-refusal";

export type AddContext = { run: { id: string; title: string }; placements: Placement[] };

type Insert = { after: number; created: number[]; restored: { id: number; sequence: number }[]; revived: string[] };

const api = (runId: string) => `/api/runs/${encodeURIComponent(runId)}/issues`;
const issues = (n: number) => `${n} ${n === 1 ? "issue" : "issues"}`;
const labelCount = (n: number) => `${n} ${n === 1 ? "label" : "labels"}`;

/** The catalog check waits for typing to pause. */
const CHECK_MS = 300;

/** A search result tapped **Add**: its label, and Metron's id when only Metron has it. */
type Chosen = { key: string; label: string; metronId: number | null };

/** What a chosen result waits for, by the name of the question still open. The others say only that there is one. */
const WAITS_FOR: Record<string, string> = { Series: "new series", "Volume year": "volume year" };

/**
 * Add issues (tasks 1.3b, 1.3c): *Search*, the default half, and *Type it*.
 * Search stages results (`IssueSearch`); Type it parses the paste as it is
 * typed (the parser is pure). Either way the lines go through the same review:
 * the catalog is asked about labels it hasn't answered once typing pauses (a
 * dry run that writes nothing), and nothing is written until the confirm,
 * which writes exactly what the header counts, in one transaction. Its undo
 * goes on the app's one stack (task 1.2).
 *
 * Opened from an inbox note's **Resolve** (task 1.4b), Search starts with the
 * note's text in it, and the first insert that goes through resolves the note
 * into the run it went to, in its own transaction; its undo reopens the note.
 *
 * *Undo* leaves you where you were before the add (6.111): the note comes back,
 * and so does what you sent, the lines or the chosen issues with their answers
 * and the place, if the same half is open and you haven't started on something
 * new. A hidden line says so, and focus stays where it was.
 */
export default function AddIssues({ initial, knownSeries, rules: initialRules = [], runs, query = "", note = null }: {
  initial: AddContext; knownSeries: KnownSeries[]; runs: { id: string; title: string }[];
  /** The approved volume rules: a bare series one covers takes its year (task 1.12). */
  rules?: VolumeRule[];
  /** Search's starting text. */
  query?: string;
  /** The inbox note this add resolves. */
  note?: number | null;
}) {
  const [ctx, setCtx] = useState(initial);
  const [rules, setRules] = useState(initialRules);
  const [noteId, setNoteId] = useState(note);
  const [mode, setMode] = useState<"search" | "type">("search");
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [metron, setMetron] = useState<Set<string>>(() => new Set());
  const [taken, setTaken] = useState<Set<string>>(() => new Set());
  const searchRef = useRef<IssueSearchHandle>(null);
  const [choices, setChoices] = useState<Choices>({});
  const [after, setAfter] = useState<After>(null);
  /** The rules that lines put back by *Undo* are read without (6.111): they were read so when sent. */
  const [held, setHeld] = useState<VolumeRule[]>([]);
  const asked = useMemo(() => rules.filter((r) => !held.includes(r)), [rules, held]);
  /** What came back by *Undo* (6.111), said once. */
  const [said, setSaid] = useState("");
  const [catalog, setCatalog] = useState<Catalog>(() => new Map());
  const [checkFailed, setCheckFailed] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const reasonRef = useRef<HTMLParagraphElement>(null);
  const { push, notify } = useUndo();
  const lastRunAdded = useLastRunAdded();

  const live = useMemo(() => ctx.placements.filter((p) => !p.removed), [ctx]);
  // What this run holds now: an insert, its undo and a change of run each move it, with no new search.
  const placed = useMemo(() => new Set(live.map((p) => labelKey(p.label))), [live]);
  // The review reads the half you are on: what Search selected, one line each, or what you typed.
  const source = mode === "search" ? chosen.map((s) => s.label).join("\n") : text;
  const lines = useMemo(
    () => parseBulk(source, { knownSeries, runLabels: live.map((p) => p.label), rules: asked, runId: ctx.run.id }),
    [source, knownSeries, live, asked, ctx.run.id]);
  const review = useMemo(
    () => buildReview(lines, {
      knownSeries, placements: ctx.placements, catalog, choices, metron, taken, rules: asked, runId: ctx.run.id,
      searched: mode === "search",
    }),
    [lines, knownSeries, ctx, catalog, choices, metron, taken, asked, mode]);
  const stagedKeys = useMemo(() => new Set(chosen.map((s) => s.key)), [chosen]);
  // The chosen issues the bar counts as unresolved, for their results to say so. A chosen issue is the review's line of
  // its place; on Type it the lines are the text's.
  const waiting = useMemo(() => new Map(mode === "search" ? review.rows.filter((r) => r.needsChoice).map((r) =>
    [chosen[r.line - 1].key, WAITS_FOR[r.groups.find((g) => g.choice === null)!.name] ?? ""]) : []), [mode, review, chosen]);

  /** The form as it is now, for an *Undo* that answers later (6.111). An add still out will clear it, so it isn't empty. */
  const formNow = useRef({ runId: initial.run.id, mode, empty: true });
  useEffect(() => {
    const empty = !saving && (mode === "search" ? chosen.length === 0 : text.trim() === "");
    formNow.current = { runId: ctx.run.id, mode, empty };
  }, [ctx.run.id, mode, chosen, text, saving]);

  // The catalog check: only labels it hasn't answered, once typing pauses.
  const lookupKey = review.lookups.join("\n");
  const checking = review.lookups.length > 0 && checkFailed !== lookupKey;
  useEffect(() => {
    if (!lookupKey) return;
    const labels = lookupKey.split("\n");
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await send<{
          matches: { key: string; issue_id: string; label: string; runs: number }[]; taken?: string[];
        }>(api(ctx.run.id), "POST", { labels, dryRun: true }, { signal: controller.signal });
        if (!res.ok) throw new Error(String(res.status));
        const { matches, taken: clash = [] } = res.body;
        if (clash.length) setTaken((prev) => new Set([...prev, ...clash]));
        setCatalog((prev) => {
          const next = new Map(prev);
          for (const label of labels) if (!next.has(labelKey(label))) next.set(labelKey(label), null);
          for (const m of matches) next.set(m.key, { issueId: m.issue_id, label: m.label, runs: m.runs });
          return next;
        });
      } catch {
        if (!controller.signal.aborted) setCheckFailed(lookupKey);
      }
    }, CHECK_MS);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [lookupKey, ctx.run.id, retry]);

  const count = review.writes.length;
  const reason = saving ? "Adding…"
    : review.unresolved > 0 ? `Resolve ${review.unresolved} ${review.unresolved === 1 ? "line" : "lines"} to add`
      : count === 0 ? (lines.length ? "Nothing new to add"
        : mode === "search" ? "Search, then tap Add on the issues you want" : "Type or paste issues to add") : null;

  /** A search answered: what it found is what the review knows about those labels. */
  function answered(answer: SearchAnswer) {
    setCatalog((prev) => {
      const next = new Map(prev);
      for (const r of answer.catalog) next.set(r.key, { issueId: r.issueId!, label: r.label, runs: r.runs });
      for (const r of answer.metron) if (!next.get(r.key)) next.set(r.key, null);
      return next;
    });
    if (answer.metron.length) setMetron((prev) => new Set([...prev, ...answer.metron.map((r) => r.key)]));
    const clash = answer.metron.filter((r) => r.idTaken).map((r) => r.key);
    if (clash.length) setTaken((prev) => new Set([...prev, ...clash]));
  }

  function toggle(r: SearchResult) {
    const at = chosen.findIndex((s) => s.key === r.key);
    if (at !== -1) takeOut(at + 1);
    else setChosen((list) => [...list, { key: r.key, label: r.label, metronId: r.issueId === null ? r.metronId : null }]);
  }

  /** A chosen issue, by its line in the review, and what was answered for it: added again, it asks again. */
  function takeOut(line: number) {
    const { key } = chosen[line - 1];
    setChosen((list) => list.filter((s) => s.key !== key));
    const row = review.rows.find((r) => r.line === line);
    if (row) setChoices((c) => forget(c, row.key));
  }

  function typeInstead(query: string) {
    setMode("type");
    setText((t) => (t.trim() ? `${t.replace(/\s+$/, "")}\n${query}` : query));
    // The textarea mounts with the switch; focus it once it is there.
    requestAnimationFrame(() => textarea.current?.focus());
  }

  function choose(group: string, option: string) {
    setChoices((c) => ({ ...c, [group]: option }));
  }

  async function confirm() {
    if (reason) {
      reasonRef.current?.focus();
      return;
    }
    const { id: runId, title } = ctx.run;
    // The form as this press sends it, for *Undo* to put back (6.111).
    const sent = { mode, text, chosen, choices, after, held };
    setSaving(true);
    setFailed(null);
    setSaid("");
    try {
      // A Metron result's id goes with its label: the server writes Metron's own answer for it (2.15).
      const fromMetron = new Map(mode === "search"
        ? chosen.filter((s) => s.metronId !== null).map((s) => [s.key, s.metronId]) : []);
      const metronIds = review.writes.map((w) => fromMetron.get(labelKey(w.label)) ?? null);
      const res = await send<Insert & {
        skipped: string[]; context: AddContext; note: number | null; rules: { series: string; year: number }[];
      }>(api(runId), "POST", {
        labels: review.writes.map((w) => w.label), after,
        ...(metronIds.some((m) => m !== null) && { metronIds }),
        ...(noteId !== null && { note: noteId }),
        ...(review.rules.length && { rules: review.rules }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const done = res.body;
      setCtx(done.context);
      // Comics Add in the nav lands on this run now (1.19); the answer set the cookie for the next load.
      lastRunAdded(runId);
      // What the insert wrote stands for the next paste without a reload. Undo leaves it (changing a rule is 3.9's).
      const wrote: VolumeRule[] = (done.rules ?? []).map((w) => ({ ...w, runId: null, issueFrom: null, issueTo: null }));
      if (wrote.length) setRules((r) => [...r, ...wrote]);
      setHeld([]);
      // A note is resolved once: later adds here are plain adds, until its *Undo* gives it back. Only the add that
      // resolved it forgets it, so one still out when that *Undo* is pressed can't drop it.
      if (done.note != null) setNoteId(null);
      const fromNote = done.note == null ? "" : " · inbox note resolved";
      if (mode === "search") {
        setChosen([]);
        searchRef.current?.rerun();
      } else {
        setText("");
      }
      setChoices({});
      setAfter(null);
      const n = done.created.length + done.restored.length;
      if (n === 0) {
        notify("Nothing added: they were already in this run", `${title}${fromNote}`);
        return;
      }
      const insert: Insert = { after: done.after, created: done.created, restored: done.restored, revived: done.revived };
      // A stale tab (D-9): what another tab had already placed is left alone, and said so.
      const skipped = done.skipped.length ? ` · ${done.skipped.length} already there` : "";
      push({
        label: `${issues(n)} added`,
        detail: `to ${title}${skipped}${fromNote}`,
        undo: async () => {
          const r = await send<{ context: AddContext }>(api(runId), "DELETE",
            { ...insert, ...(done.note != null && { note: done.note }) });
          if (!r.ok) throw refusedUndo(r);
          const { context } = r.body;
          setCtx((c) => (c.run.id === runId ? context : c));
          if (done.note != null) setNoteId(done.note);
          const now = formNow.current;
          const back = now.mode === sent.mode && now.empty;
          if (back) {
            if (sent.mode === "search") setChosen(sent.chosen);
            else setText(sent.text);
            // The lines are the same, so each answer's key fits again.
            setChoices((c) => ({ ...c, ...sent.choices }));
            setHeld([...sent.held, ...wrote]);
            const n = sent.chosen.length;
            setSaid(sent.mode === "type" ? "Your lines are back."
              : n === 1 ? "Your selected issue is back." : `Your ${n} selected issues are back.`);
          }
          // *Insert after*: one picked since stays, else the sent one comes back with the form. Never an issue the run
          // no longer holds, as one this *Undo* took out: the server refuses that.
          if (now.runId === runId) {
            setAfter((a) => {
              const want = a ?? (back ? sent.after : null);
              return want === 0 || context.placements.some((p) => p.id === want && !p.removed) ? want : null;
            });
          }
          // The results' run counts included it.
          searchRef.current?.rerun();
        },
      });
    } catch {
      setFailed("Couldn't add them. Your lines are still here.");
    } finally {
      setSaving(false);
    }
  }

  async function pickRun(runId: string) {
    setSwitching(true);
    setFailed(null);
    try {
      const res = await fetch(api(runId));
      if (!res.ok) throw new Error(String(res.status));
      const next = await res.json() as AddContext;
      setCtx(next);
      setAfter(null);
      // The URL follows the run, so a reload or Back lands where you are (Next 16 keeps it in step).
      window.history.replaceState(null, "", `/comics/${encodeURIComponent(next.run.id)}/add`);
    } catch {
      setFailed(`Couldn't open that run. Still adding to ${ctx.run.title}.`);
    } finally {
      setSwitching(false);
    }
  }

  async function paste() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip.trim()) setText(clip);
    } catch {
      // No clipboard permission: the textarea is the way in.
    }
    textarea.current?.focus();
  }

  return (
    <>
      <div className="add-2up">
        <div>
          <h1 className="t">Add issues</h1>
          <RunChip title={ctx.run.title} runs={runs} current={ctx.run.id} busy={switching} onPick={pickRun} />
          <div className="seg" role="group" aria-label="Add by">
            <button type="button" aria-pressed={mode === "search"} onClick={() => setMode("search")}>Search</button>
            <button type="button" aria-pressed={mode === "type"} onClick={() => setMode("type")}>Type it</button>
          </div>
          <p className="sr-only" role="status">{said}</p>
          {/* Search stays mounted on Type it, so its results are still there when you come back. */}
          <div hidden={mode !== "search"}>
            <IssueSearch ref={searchRef} runId={ctx.run.id} staged={stagedKeys} waiting={waiting} placed={placed} initialQuery={query}
              onToggle={toggle} onAnswer={answered} onTypeInstead={typeInstead} />
          </div>
          {mode === "type" && (
            <>
              <label htmlFor="bulk-text" className="add-label">One per line, ranges allowed</label>
              <textarea id="bulk-text" ref={textarea} className="txt" rows={8} spellCheck={false}
                autoCapitalize="off" autoComplete="off" placeholder={"Thor #337-340\nBalder the Brave #1-4"}
                value={text} onChange={(e) => setText(e.target.value)} />
            </>
          )}
        </div>
        <div>
          {/* Focus lands here when the last selected issue is dropped with the keyboard (ReviewTable). */}
          <h2 className="s" id="review-head" tabIndex={-1}>{mode === "search" ? "Selected" : "Review"}<span className="more">{`${count} will be added`}</span></h2>
          {lines.length === 0 ? (
            mode === "search" ? (
              <div className="slate"><p>No issues selected. Search, then tap <b>Add</b> on the issues you want.</p></div>
            ) : (
              <div className="slate">
                <p>Type or paste issues, one per line: <span className="mono">Thor #337-340</span>.</p>
                <button type="button" className="btn" onClick={paste}>Paste from clipboard</button>
              </div>
            )
          ) : (
            <>
              <p className="small muted review-status" role="status">
                {checking ? `Checking ${labelCount(review.lookups.length)} against your catalog…` : ""}
              </p>
              {checkFailed === lookupKey && lookupKey && (
                <p className="neutral-error">
                  <span aria-hidden="true">×</span> Couldn&apos;t check your catalog. Your lines are still here.{" "}
                  <button type="button" className="linkbtn" onClick={() => { setCheckFailed(null); setRetry((n) => n + 1); }}>
                    Try again
                  </button>
                </p>
              )}
              <ReviewTable rows={review.rows} checking={checking} onChoose={choose}
                onDrop={mode === "search" ? (row) => takeOut(row.line) : undefined} />
            </>
          )}
          <InsertPreview placements={live} after={after} adding={review.writes.map((w) => w.label)} onAfter={setAfter} />
        </div>
      </div>
      <div className="actionbar add-bar">
        {failed && <p className="neutral-error add-failed" role="alert"><span aria-hidden="true">×</span> {failed}</p>}
        {reason && <p ref={reasonRef} id="add-reason" className="small muted add-reason" tabIndex={-1}>{reason}</p>}
        <div className="add-buttons">
          <Link prefetch={false} href={`/comics/${encodeURIComponent(ctx.run.id)}`} className="btn sec">Cancel</Link>
          <button type="button" className="btn" aria-disabled={reason ? true : undefined}
            aria-describedby={reason ? "add-reason" : undefined} onClick={confirm}>
            {`Add ${issues(count)}`}
          </button>
        </div>
      </div>
    </>
  );
}
