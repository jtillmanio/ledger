"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { useUndo } from "@/components/Undo";
import type { QuarterRebalance, Rebalance } from "@/app/api/plan/rebalance/route";
import { quarterName } from "@/lib/format";
import { opensLabel, refusal } from "@/lib/plan-open";

/** What a peer posts: `next`, `on_deck`, `even` or `accept` (`POST /api/plan/rebalance`, TASK-066). */
type Action = "next" | "on_deck" | "even" | "accept";

/** Words as the sheet prints them, `2,279k` (the mockup's, and the plan picker's). */
const k = (words: number) => `${Math.round(words / 1000).toLocaleString("en-US")}k`;
/** A quarter's words in the even-out line, `892`: the line says `k` once, at its end. */
const n = (words: number) => Math.round(words / 1000).toLocaleString("en-US");
const books = (count: number) => `${count} ${count === 1 ? "book" : "books"}`;

const JSON_HEADERS = { "content-type": "application/json" };

/**
 * *Accept it as a stretch year* (task 2.7, F-23): one `plan_acceptance` row with today's date and the year's
 * planned words. The answer is an error line to show, or null when it worked.
 */
export async function acceptYear(year: number): Promise<string | null> {
  try {
    const res = await fetch("/api/plan/rebalance", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ action: "accept", year }) });
    if (res.ok) return null;
    return res.status === 409 ? `${year} fits now. No action is needed.` : "Couldn't accept it.";
  } catch {
    return "Couldn't accept it.";
  }
}

/** *Undo* on a settled year (task 2.7): its row goes and the year reads over again. An error line, or null. */
export async function undoAccept(year: number): Promise<string | null> {
  try {
    const res = await fetch("/api/plan/rebalance", {
      method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo: { kind: "accept", year } }),
    });
    return res.ok ? null : "Couldn't undo it.";
  } catch {
    return "Couldn't undo it.";
  }
}

/**
 * *Keep it* on the quarter you're in (task 5.27, D-204): its `quarter_keep` row, so its line is grey for the rest of
 * the quarter. The answer is an error line to show, or null when it worked.
 */
export async function keepQuarterNow(period: string): Promise<string | null> {
  try {
    const res = await fetch("/api/plan/rebalance", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ action: "keep", period }) });
    return res.ok ? null : "Couldn't keep it.";
  } catch {
    return "Couldn't keep it.";
  }
}

/** *Undo* on a kept quarter (task 5.27): its row goes, and the line is amber again while it still won't fit. */
export async function undoKeepQuarterNow(period: string): Promise<string | null> {
  try {
    const res = await fetch("/api/plan/rebalance", {
      method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo: { kind: "keep", period } }),
    });
    return res.ok ? null : "Couldn't undo it.";
  } catch {
    return "Couldn't undo it.";
  }
}

/** What a quarter peer posts (task 5.27): `next`, `on_deck` or `keep`. */
type QuarterAction = "next" | "on_deck" | "keep";

/**
 * The same sheet on the quarter you're in (task 5.27, D-204; mockup `rebalance-quarter`), inside a `Sheet` headed
 * *Rebalance Q4 2026*: three peers, each a row with what it does in numbers and one button of one class and one
 * size. The books that move are the quarter's past what its days left hold, its last-ranked (D-37). A move pushes
 * its Undo; any of the three refreshes the page and closes the sheet. Nothing here is red, and nothing says *behind*.
 * While the next quarter isn't open yet (task 5.34b, D-210) its peer is off and says the day it opens.
 */
export function QuarterRebalanceBody({ period }: { period: string }) {
  const close = useSheetClose();
  const router = useRouter();
  const { push } = useUndo();
  const id = useId();
  const [data, setData] = useState<QuarterRebalance | "failed" | null>(null);
  const [busy, setBusy] = useState<QuarterAction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/plan/rebalance?period=${period}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("rebalance failed"))))
      .then((body: QuarterRebalance) => { if (live) setData(body); })
      .catch(() => { if (live) setData("failed"); });
    return () => { live = false; };
  }, [period]);

  const name = quarterName(period);
  if (data === null) return <p className="small muted" role="status">Loading…</p>;
  if (data === "failed" || !data.pace || data.pace.period !== period || !data.pace.warn) {
    return (
      <>
        <p className={data === "failed" ? "neutral-error small" : "lede"} role={data === "failed" ? "alert" : "status"}>
          {data === "failed"
            ? <><span aria-hidden="true">×</span> Couldn&apos;t work out {name}&apos;s figures. Close and try again.</>
            : `${name} fits the time left. Nothing needs moving.`}
        </p>
        <div className="btnrow"><button type="button" className="btn sec" onClick={close}>Close</button></div>
      </>
    );
  }

  const { pace, overage, next } = data;
  const byId = new Map(overage.books.map((b) => [b.id, b]));
  const count = overage.books.length;
  const moving = overage.books.reduce((s, b) => s + (b.words ?? 0), 0);
  const nextName = quarterName(next.period);
  const longest = overage.longestFirst.map((bookId) => byId.get(bookId)!).filter(Boolean);
  const none = "Every book past what fits is already started. Started books aren’t moved.";
  // With nothing to move, the day it opens would change nothing: `none` is the reason then.
  const opens = count && next.opensOn ? `Opens ${opensLabel(next.opensOn)}. ${nextName} takes no books until then.` : undefined;

  async function act(action: QuarterAction) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      if (action === "keep") {
        const problem = await keepQuarterNow(period);
        if (problem) { setError(problem); return; }
      } else {
        const res = await fetch("/api/plan/rebalance", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ action, period }) });
        if (!res.ok) { setError(await refusal(res, "Couldn't do that.")); return; }
        const { undo } = await res.json() as { undo: unknown };
        push({
          label: `Moved ${books(count)} to ${action === "next" ? nextName : "On deck"}`,
          undo: async () => {
            const back = await fetch("/api/plan/rebalance", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo }) });
            if (!back.ok) throw new Error(String(back.status));
            router.refresh();
          },
        });
      }
      router.refresh();
      close();
    } catch {
      setError("Couldn't do that.");
    } finally {
      setBusy(null);
    }
  }

  const peers: { action: QuarterAction; title: string; delta: string; go: string; reason?: string; closed?: boolean }[] = [
    {
      action: "next", title: `Move the rest into ${nextName}`,
      delta: opens ?? (count ? `${name} ${k(pace.left)} left → ${k(pace.left - moving)}. ${nextName} then holds ${books(next.books + count)}.` : none),
      go: `Move ${k(moving)}`, reason: opens ?? (count ? undefined : none), closed: opens !== undefined,
    },
    {
      action: "on_deck", title: "Move it to On deck",
      delta: count
        ? `Longest first: ${longest[0].title}${longest[0].words === null ? "" : ` (${k(longest[0].words)})`}${count > 1 ? ` and ${count - 1} more` : ""}. ${name} → ${k(pace.left - moving)} left. Nothing is deleted.`
        : none,
      go: `Drop ${books(count)}`, reason: count ? undefined : none,
    },
    {
      action: "keep", title: `Keep ${name} as it is`,
      delta: "Nothing moves. The line goes grey for the rest of the quarter.",
      go: "Keep it",
    },
  ];

  return (
    <div className="rb" data-period={period}>
      <p className="lede">{name} has {k(pace.left)} left to read; about {k(pace.fits)} fits in the days left.</p>
      <ul className="rb-opts">
        {peers.map((p) => (
          <li key={p.action} className="rb-opt" data-action={p.action} data-closed={p.closed || undefined}>
            <div className="rb-text">
              <p className="rb-title" id={`${id}-${p.action}-t`}>{p.title}</p>
              <p className="rb-delta" id={`${id}-${p.action}-d`}>{p.delta}</p>
            </div>
            <button type="button" className="btn sec sm rb-go" data-action={p.action}
              aria-describedby={`${id}-${p.action}-t ${id}-${p.action}-d`}
              aria-disabled={p.reason || busy ? true : undefined}
              onClick={() => { if (!p.reason) void act(p.action); }}>
              {busy === p.action ? "Saving…" : p.go}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      <div className="btnrow"><button type="button" className="btn sec sheet-cancel" onClick={close}>Cancel</button></div>
    </div>
  );
}

/**
 * *Rebalance 2027* (task 2.7, F-23; mockup `rebalance`; docs/04-design.md § 12 → Over-commitment is a decision,
 * not an error): a button that opens the Rebalance sheet over the shared `Sheet`. The plan page's capacity card
 * carries it; *Place them*'s closing card swaps its own sheet to `RebalanceBody` instead (D-34).
 */
export default function RebalanceButton({ year, className = "btn sm" }: { year: number; className?: string }) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" className={className} data-rebalance={year} onClick={(e) => setOpener(e.currentTarget)}>
        Rebalance {year}
      </button>
      {opener && (
        <Sheet heading={`Rebalance ${year}`} opener={opener} onClose={() => setOpener(null)}>
          <RebalanceBody year={year} />
        </Sheet>
      )}
    </>
  );
}

/**
 * The sheet's body, inside a `Sheet` the caller owns (headed *Rebalance 2027*): four peers, never three ways to
 * shrink the plan. Each is a row with what it does in numbers (the before/after delta, from
 * `GET /api/plan/rebalance`) and one button, all four of one class and one size, so none reads as the
 * recommended one. A move or an even-out pushes its Undo; any of the four refreshes the page and closes the
 * sheet. Amber is the page's; nothing here is red, and nothing says *behind*. *Even out the quarters* is off, and says
 * why, while any of the year's quarters isn't open yet (task 5.34b: books planned there before stay where they are),
 * while a book is in two of them, and when it would move nothing (task 5.68).
 */
export function RebalanceBody({ year }: { year: number }) {
  const close = useSheetClose();
  const router = useRouter();
  const { push } = useUndo();
  const id = useId();
  const [data, setData] = useState<Rebalance | "failed" | null>(null);
  const [busy, setBusy] = useState<Action | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/plan/rebalance?year=${year}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("rebalance failed"))))
      .then((body: Rebalance) => { if (live) setData(body); })
      .catch(() => { if (live) setData("failed"); });
    return () => { live = false; };
  }, [year]);

  if (data === null) return <p className="small muted" role="status">Loading…</p>;
  if (data === "failed" || data.decision.state === "fits") {
    return (
      <>
        <p className={data === "failed" ? "neutral-error small" : "lede"} role={data === "failed" ? "alert" : "status"}>
          {data === "failed"
            ? <><span aria-hidden="true">×</span> Couldn&apos;t work out {year}&apos;s figures. Close and try again.</>
            : `${year} fits. Nothing needs rebalancing.`}
        </p>
        <div className="btnrow"><button type="button" className="btn sec" onClick={close}>Close</button></div>
      </>
    );
  }

  const { decision, overage, quarters, next, even, twice } = data;
  const byId = new Map(overage.books.map((b) => [b.id, b]));
  const count = overage.books.length;
  const moving = overage.books.reduce((s, b) => s + (b.words ?? 0), 0);
  const after = decision.plannedWords - moving;
  const longest = overage.longestFirst.map((bookId) => byId.get(bookId)!).filter(Boolean);
  const quarterTotal = quarters.reduce((s, q) => s + q.plannedWords, 0);
  const none = "All books over the quarter’s limit are already started. Started books aren’t moved.";
  // The last to open is the day all four are.
  const last = quarters.findLast((q) => q.opensOn);
  const opens = last?.opensOn ? `Not until every quarter is open: Q${last.quarter} opens ${opensLabel(last.opensOn)}.` : undefined;
  const evenOff = opens
    ?? (twice ? `A book is in two of ${year}’s quarters, so they can’t be evened out.`
      : quarters.every((q, i) => q.plannedWords === even[i]) ? "Nothing to move: the books left to read are as even as they go." : undefined);

  async function act(action: Action) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      if (action === "accept") {
        const problem = await acceptYear(year);
        if (problem) { setError(problem); return; }
      } else {
        const res = await fetch("/api/plan/rebalance", { method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ action, year }) });
        if (!res.ok) {
          const said = res.status === 409 ? ((await res.json().catch(() => ({}))) as { error?: string }).error : undefined;
          setError(said ?? "Couldn't do that.");
          return;
        }
        const { undo } = await res.json() as { undo: unknown };
        push({
          label: action === "even" ? `Evened out ${year}’s quarters` : `Moved ${books(count)} to ${action === "next" ? next.year : "On deck"}`,
          undo: async () => {
            const back = await fetch("/api/plan/rebalance", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo }) });
            if (!back.ok) throw new Error(String(back.status));
            router.refresh();
          },
        });
      }
      router.refresh();
      close();
    } catch {
      setError("Couldn't do that.");
    } finally {
      setBusy(null);
    }
  }

  const peers: { action: Action; title: string; delta: string; go: string; reason?: string; closed?: boolean }[] = [
    {
      action: "next", title: `Move the overage into ${next.year}`,
      delta: count ? `${year} ${k(decision.plannedWords)} → ${k(after)}. ${next.year} then holds ${books(next.books + count)}.` : none,
      go: `Move ${k(moving)}`, reason: count ? undefined : none,
    },
    {
      action: "on_deck", title: "Move it to On deck",
      delta: count
        ? `Longest first: ${longest[0].title}${longest[0].words === null ? "" : ` (${k(longest[0].words)})`}${count > 1 ? ` and ${count - 1} more` : ""}. ${year} → ${k(after)}. Nothing is deleted.`
        : none,
      go: `Drop ${books(count)}`, reason: count ? undefined : none,
    },
    {
      action: "even", title: "Even out the quarters",
      delta: evenOff ?? `Q1–Q4: ${quarters.map((q) => n(q.plannedWords)).join(" · ")} → ${even.map(n).join(" · ")}. Same books, same ${k(quarterTotal)}.`,
      go: "Even out", reason: evenOff, closed: opens !== undefined,
    },
    {
      action: "accept", title: `Accept ${year} as a stretch year`,
      delta: `Nothing moves. The flag clears until the plan grows past ${k(decision.plannedWords)}.`,
      go: "Accept",
    },
  ];

  return (
    <div className="rb">
      <p className="lede">{year} is {k(decision.plannedWords)} against {k(decision.capacity)} a year: over by {k(decision.plannedWords - decision.capacity)}.</p>
      <ul className="rb-opts">
        {peers.map((p) => (
          <li key={p.action} className="rb-opt" data-action={p.action} data-closed={p.closed || undefined}>
            <div className="rb-text">
              <p className="rb-title" id={`${id}-${p.action}-t`}>{p.title}</p>
              <p className="rb-delta" id={`${id}-${p.action}-d`}>{p.delta}</p>
            </div>
            <button type="button" className="btn sec sm rb-go" data-action={p.action}
              aria-describedby={`${id}-${p.action}-t ${id}-${p.action}-d`}
              aria-disabled={p.reason || busy ? true : undefined}
              onClick={() => { if (!p.reason) void act(p.action); }}>
              {busy === p.action ? "Saving…" : p.go}
            </button>
          </li>
        ))}
      </ul>
      {error && <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {error}</p>}
      <div className="btnrow"><button type="button" className="btn sec sheet-cancel" onClick={close}>Cancel</button></div>
    </div>
  );
}
