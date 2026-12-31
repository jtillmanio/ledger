"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { useUndo } from "@/components/Undo";
import type { QuarterRebalance, Rebalance } from "@/app/api/plan/rebalance/route";
import { formatWords, quarterName } from "@/lib/format";
import { opensLabel, refusal } from "@/lib/plan-open";
import { undoError } from "@/lib/undo-refusal";

/** What a peer posts: `next`, `on_deck`, `even` or `accept` (`POST /api/plan/rebalance`, TASK-066). */
type Action = "next" | "on_deck" | "even" | "accept";

/** Words as the sheet prints them, `2,279k` (the mockup's): thousands, so a before and an after differ. */
const k = (words: number) => formatWords(words, "thousands");
/** A quarter's words in the even-out line, `892`: the line says `k` once, at its end. */
const n = (words: number) => k(words).slice(0, -1);
const books = (count: number) => `${count} ${count === 1 ? "book" : "books"}`;

/** One write to the route: a decision (`POST`) or its undo (`DELETE`). */
const send = (method: "POST" | "DELETE", body: unknown) =>
  fetch("/api/plan/rebalance", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

/** A decision that moves no book: null when it saved, else the line to show, `fits` for a 409 when it has its own. */
async function decide(method: "POST" | "DELETE", body: unknown, failed: string, fits = failed): Promise<string | null> {
  try {
    const res = await send(method, body);
    return res.ok ? null : res.status === 409 ? fits : failed;
  } catch {
    return failed;
  }
}

/**
 * *Accept it as a stretch year* (task 2.7, F-23): one `plan_acceptance` row with today's date and the year's
 * planned words. The answer is an error line to show, or null when it worked.
 */
export const acceptYear = (year: number) =>
  decide("POST", { action: "accept", year }, "Couldn't accept it.", `${year} fits now. No action is needed.`);

/** *Undo* on a settled year (task 2.7): its row goes and the year reads over again. An error line, or null. */
export const undoAccept = (year: number) => decide("DELETE", { undo: { kind: "accept", year } }, "Couldn't undo it.");

/** The same from the toast's Undo: throws, a refusal carrying the route's reason (task 6.70). */
export async function takeBackAccept(year: number): Promise<void> {
  const res = await send("DELETE", { undo: { kind: "accept", year } });
  if (!res.ok) throw await undoError(res);
}

/**
 * *Keep it* on the quarter you're in (task 5.27, D-204): its `quarter_keep` row, so its line is grey for the rest of
 * the quarter. The answer is an error line to show, or null when it worked.
 */
export const keepQuarterNow = (period: string) => decide("POST", { action: "keep", period }, "Couldn't keep it.");

/** *Undo* on a kept quarter (task 5.27): its row goes, and the line is amber again while it still won't fit. */
export const undoKeepQuarterNow = (period: string) => decide("DELETE", { undo: { kind: "keep", period } }, "Couldn't undo it.");

/** One peer: what it does in words, its button, and why the button is off (`reason`). */
type Peer<A extends string> = { action: A; title: string; delta: string; go: string; reason?: string; closed?: boolean };

const FAILED = "Couldn't do that.";

/** What both sheets do (task 6.59): read their figures once (`query`), and press one peer at a time. */
function useRebalance<T, A extends string>(query: string) {
  const close = useSheetClose();
  const router = useRouter();
  const { push } = useUndo();
  const [data, setData] = useState<T | "failed" | null>(null);
  const [busy, setBusy] = useState<A | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch(`/api/plan/rebalance?${query}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("rebalance failed"))))
      .then((body: T) => { if (live) setData(body); })
      .catch(() => { if (live) setData("failed"); });
    return () => { live = false; };
  }, [query]);

  /** One peer pressed: `save` answers the line that says why it didn't, or null, and then the page refreshes and the sheet closes. */
  async function press(action: A, save: () => Promise<string | null>) {
    if (busy) return;
    setBusy(action);
    setError(null);
    try {
      const problem = await save();
      if (problem) { setError(problem); return; }
      router.refresh();
      close();
    } catch {
      setError(FAILED);
    } finally {
      setBusy(null);
    }
  }

  /** A peer that moves books: it pushes its Undo as `label`, and `refused` words a refusal. */
  async function move(body: unknown, label: string, refused: (res: Response) => Promise<string>): Promise<string | null> {
    const res = await send("POST", body);
    if (!res.ok) return refused(res);
    const { undo } = await res.json() as { undo: unknown };
    push({
      label,
      undo: async () => {
        const back = await send("DELETE", { undo });
        if (!back.ok) throw await undoError(back);
        router.refresh();
      },
    });
    return null;
  }

  return { data, busy, error, close, press, move };
}

/** Nothing to choose: the figures couldn't be read (`of`), or the plan fits. */
function NoPeers({ failed, of, close, children }: { failed: boolean; of: string; close: () => void; children: React.ReactNode }) {
  return (
    <>
      <p className={failed ? "neutral-error small" : "lede"} role={failed ? "alert" : "status"}>
        {failed ? <><span aria-hidden="true">×</span> Couldn&apos;t work out {of}&apos;s figures. Close and try again.</> : children}
      </p>
      <div className="btnrow"><button type="button" className="btn sec" onClick={close}>Close</button></div>
    </>
  );
}

/** The sheet's list: every peer's button of one class and one size, so none reads as the recommended one. */
function Peers<A extends string>({ period, lede, peers, busy, error, act, close }: {
  period?: string; lede: React.ReactNode; peers: Peer<A>[]; busy: A | null; error: string | null;
  act: (action: A) => void; close: () => void;
}) {
  const id = useId();
  return (
    <div className="rb" data-period={period}>
      <p className="lede">{lede}</p>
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
              onClick={() => { if (!p.reason) act(p.action); }}>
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

/** `Move it to On deck`'s line, the same in both sheets: the longest book by name, how many more, and what is left. */
const onDeckDelta = (longest: { title: string; words: number | null }[], count: number, left: string) =>
  `Longest first: ${longest[0].title}${longest[0].words === null ? "" : ` (${k(longest[0].words)})`}${count > 1 ? ` and ${count - 1} more` : ""}. ${left}. Nothing is deleted.`;

/** The books past what fits: how many, their words, and the longest first. */
function overBy(overage: { books: { id: string; title: string; words: number | null }[]; longestFirst: string[] }) {
  const byId = new Map(overage.books.map((b) => [b.id, b]));
  return {
    count: overage.books.length,
    moving: overage.books.reduce((s, b) => s + (b.words ?? 0), 0),
    longest: overage.longestFirst.map((bookId) => byId.get(bookId)!).filter(Boolean),
  };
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
  const { data, busy, error, close, press, move } = useRebalance<QuarterRebalance, QuarterAction>(`period=${period}`);

  const name = quarterName(period);
  if (data === null) return <p className="small muted" role="status">Loading…</p>;
  if (data === "failed" || !data.pace || data.pace.period !== period || !data.pace.warn) {
    return <NoPeers failed={data === "failed"} of={name} close={close}>{name} fits the time left. Nothing needs moving.</NoPeers>;
  }

  const { pace, overage, next } = data;
  const { count, moving, longest } = overBy(overage);
  const nextName = quarterName(next.period);
  const none = "Every book past what fits is already started. Started books aren’t moved.";
  // With nothing to move, the day it opens would change nothing: `none` is the reason then.
  const opens = count && next.opensOn ? `Opens ${opensLabel(next.opensOn)}. ${nextName} takes no books until then.` : undefined;

  const act = (action: QuarterAction) => press(action, () => (action === "keep" ? keepQuarterNow(period)
    : move({ action, period }, `Moved ${books(count)} to ${action === "next" ? nextName : "On deck"}`,
      async (res) => refusal({ status: res.status, body: await res.json().catch(() => ({})) }, FAILED))));

  const peers: Peer<QuarterAction>[] = [
    {
      action: "next", title: `Move the rest into ${nextName}`,
      delta: opens ?? (count ? `${name} ${k(pace.left)} left → ${k(pace.left - moving)}. ${nextName} then holds ${books(next.books + count)}.` : none),
      go: `Move ${k(moving)}`, reason: opens ?? (count ? undefined : none), closed: opens !== undefined,
    },
    {
      action: "on_deck", title: "Move it to On deck",
      delta: count ? onDeckDelta(longest, count, `${name} → ${k(pace.left - moving)} left`) : none,
      go: `Drop ${books(count)}`, reason: count ? undefined : none,
    },
    {
      action: "keep", title: `Keep ${name} as it is`,
      delta: "Nothing moves. The line goes grey for the rest of the quarter.",
      go: "Keep it",
    },
  ];

  return (
    <Peers period={period} peers={peers} busy={busy} error={error} act={(a) => void act(a)} close={close}
      lede={<>{name} has {k(pace.left)} left to read; about {k(pace.fits)} fits in the days left.</>} />
  );
}

/**
 * *Rebalance 2027* (task 2.7, F-23; mockup `rebalance`; docs/04-design.md § 12 → Over-commitment is a decision,
 * not an error): a button that opens the Rebalance sheet over the shared `Sheet`. The plan page's capacity card
 * carries it; *Place them*'s closing card swaps its own sheet to `RebalanceBody` instead (D-34).
 */
export default function RebalanceButton({ year }: { year: number }) {
  const [opener, setOpener] = useState<HTMLElement | null>(null);
  return (
    <>
      <button type="button" className="btn sm" data-rebalance={year} onClick={(e) => setOpener(e.currentTarget)}>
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
  const { data, busy, error, close, press, move } = useRebalance<Rebalance, Action>(`year=${year}`);

  if (data === null) return <p className="small muted" role="status">Loading…</p>;
  if (data === "failed" || data.decision.state === "fits") {
    return <NoPeers failed={data === "failed"} of={String(year)} close={close}>{year} fits. Nothing needs rebalancing.</NoPeers>;
  }

  const { decision, overage, quarters, next, even, twice } = data;
  const { count, moving, longest } = overBy(overage);
  const after = decision.plannedWords - moving;
  const quarterTotal = quarters.reduce((s, q) => s + q.plannedWords, 0);
  const none = "All books over the quarter’s limit are already started. Started books aren’t moved.";
  // The last to open is the day all four are.
  const last = quarters.findLast((q) => q.opensOn);
  const opens = last?.opensOn ? `Not until every quarter is open: Q${last.quarter} opens ${opensLabel(last.opensOn)}.` : undefined;
  const evenOff = opens
    ?? (twice ? `A book is in two of ${year}’s quarters, so they can’t be evened out.`
      : quarters.every((q, i) => q.plannedWords === even[i]) ? "Nothing to move: the books left to read are as even as they go." : undefined);

  /** A year's 409 says why in its own words, whatever the reason. */
  const refused = async (res: Response) =>
    (res.status === 409 ? ((await res.json().catch(() => ({}))) as { error?: string }).error : undefined) ?? FAILED;
  const act = (action: Action) => press(action, () => (action === "accept" ? acceptYear(year)
    : move({ action, year }, action === "even" ? `Evened out ${year}’s quarters` : `Moved ${books(count)} to ${action === "next" ? next.year : "On deck"}`, refused)));

  const peers: Peer<Action>[] = [
    {
      action: "next", title: `Move the overage into ${next.year}`,
      delta: count ? `${year} ${k(decision.plannedWords)} → ${k(after)}. ${next.year} then holds ${books(next.books + count)}.` : none,
      go: `Move ${k(moving)}`, reason: count ? undefined : none,
    },
    {
      action: "on_deck", title: "Move it to On deck",
      delta: count ? onDeckDelta(longest, count, `${year} → ${k(after)}`) : none,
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
    <Peers peers={peers} busy={busy} error={error} act={(a) => void act(a)} close={close}
      lede={<>{year} is {k(decision.plannedWords)} against {k(decision.capacity)} a year: over by {k(decision.plannedWords - decision.capacity)}.</>} />
  );
}
