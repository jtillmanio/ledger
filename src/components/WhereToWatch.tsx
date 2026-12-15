"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { titleHref } from "@/lib/watch-filters";
import { listed, whereToWatch, type WhereSnapshot, type WhereView } from "@/lib/where-to-watch";

/**
 * Where to watch on screen (task 8.9, TASK-205; F-54; D-74, MR-Q22; frames B1, B20 and B22). Everything drawn
 * here is the stored US snapshot (`src/lib/where-to-watch.ts`); TMDB is asked only when the owner taps
 * *Check where to watch*, *Check now* or *Refresh where to watch · N titles* (`POST /api/watch/providers`,
 * TASK-204), never when a page renders (ui.md).
 *
 * A check more than 30 days old is out of date: greyed (`--faint`, text-safe) and struck through
 * (`--faint-deco`), and it says *out of date* in words, never by grey alone (B22).
 */

/** What the route answers a title's refresh with (TASK-204). */
type TitleAnswer = { ok: true; fetchedAt: string; providers: { provider: string; kind: string }[] };
type Failure = { status?: string; reason?: string; retryIn?: number; error?: string };

/** A refresh that failed, in words: TMDB's rate with its wait, no key, no such title, or TMDB down. */
function failureWords(status: number, body: Failure | null): string {
  if (status === 429) return `TMDB asked us to slow down. Try again in ${body?.retryIn ?? 1} s.`;
  if (status === 503) return "Where to watch can't be checked: no TMDB key is set.";
  if (status === 404) return "TMDB doesn't know this title.";
  return "TMDB didn't answer. Try again.";
}

/**
 * The services and the date, as B22's row and B1's line draw them; struck through when out of date. A title it
 * only rents or sells reads *Rent or buy*, naming them where there is room (`full`, the sheet).
 */
function Names({ v, full = false }: { v: WhereView; full?: boolean }) {
  if (!v.checked) return <>Not checked yet</>;
  const date = <span className="mono">{listed(v) ? "as of " : "checked "}{v.asOf}</span>;
  const names = v.streams.length ? v.streams.join(", ")
    : v.paid.length ? (full ? `Rent or buy: ${v.paid.join(", ")}` : "Rent or buy")
      : "Not streaming";
  return (
    <>
      {v.stale && listed(v) ? <s className="where-old">{names}</s> : names}
      {" · "}{date}
      {v.stale && " · out of date"}
    </>
  );
}

/**
 * The sheet's *Where to watch* row (B22), in *Your record*: the streaming services with their date, *Rent or
 * buy: …* under them, and *Check now* (*Check where to watch* when it was never checked), which asks TMDB for
 * this title and redraws the row with the new snapshot, no reload. While it asks the button is busy; a refusal
 * says why under it and the old snapshot stays, with its old date.
 */
export default function WhereToWatch({ titleId, name, snapshot, now }: {
  titleId: string; name: string; snapshot: WhereSnapshot; now: string;
}) {
  const router = useRouter();
  const [fresh, setFresh] = useState<{ snapshot: WhereSnapshot; at: Date } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const held = useRef(false);

  // The newer of what the page read and what this row last fetched.
  const newer = fresh && (!snapshot.checked_at || Date.parse(fresh.snapshot.checked_at!) >= Date.parse(snapshot.checked_at));
  const shown = newer ? fresh.snapshot : snapshot;
  const v = whereToWatch(shown, newer ? fresh.at : new Date(now));
  const label = v.checked ? "Check now" : "Check where to watch";

  async function check() {
    if (held.current) return;
    held.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const res = await fetch("/api/watch/providers", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ titleId }),
      });
      const body = (await res.json().catch(() => null)) as (TitleAnswer & Failure) | null;
      if (!res.ok || !body?.ok) {
        setProblem(failureWords(res.status, body));
        return;
      }
      setFresh({ snapshot: { checked_at: body.fetchedAt, providers: body.providers }, at: new Date() });
      router.refresh();
    } catch {
      setProblem("Couldn't reach the Ledger. Try again.");
    } finally {
      held.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="frow detail-where" data-stale={v.stale || undefined}>
      <span className="k">Where to watch</span>
      <div className="where-body">
        <p className="where-line"><Names v={v} full /></p>
        {v.paid.length > 0 && v.streams.length > 0 && (
          <p className="where-paid">
            Rent or buy: {v.stale ? <s className="where-old">{v.paid.join(", ")}</s> : v.paid.join(", ")}
          </p>
        )}
        <button type="button" className="btn sec sm where-check" aria-label={`${label}, ${name}`}
          aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={() => void check()}>
          {label}
        </button>
        <p className="small where-msg" role="status">{busy ? "Checking TMDB…" : problem}</p>
      </div>
    </div>
  );
}

/**
 * The watch dashboard hero's line (B1): *Where to watch: Disney+ · as of 3 Nov*, a grey link to the title's
 * sheet, where *Check now* is. The same states as the sheet's row: not checked yet, nothing listed, out of date.
 */
export function WhereLine({ titleId, snapshot, now }: { titleId: string; snapshot: WhereSnapshot; now: string }) {
  const v = whereToWatch(snapshot, new Date(now));
  return (
    <Link href={titleHref(titleId)} scroll={false} prefetch={false} className="where-hero" data-stale={v.stale || undefined}>
      Where to watch: <Names v={v} />
    </Link>
  );
}

/** Titles one request asks for at most (the route's `BULK_LIMIT`). */
const BULK = 50;

type BulkAnswer = { ok: true; total: number; refreshed: string[]; failed: unknown[]; remaining: string[]; retryIn?: number };

/**
 * The list's *Refresh where to watch · 40 titles* (task 8.9): every title the list shows, 50 to a request. TMDB's
 * rate stops a request part way (`remaining`, `retryIn`): the rest are sent again after the wait, which the line
 * says. When it is done it says how many it refreshed, and how many couldn't be checked, and the list reads the
 * new snapshots (the filter reads the latest).
 */
export function RefreshWhereToWatch({ titleIds }: { titleIds: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<string | null>(null);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);
  const n = titleIds.length;
  const noun = (k: number) => (k === 1 ? "title" : "titles");

  async function run() {
    if (busy) return;
    setBusy(true);
    let queue = [...titleIds];
    let refreshed = 0;
    let failed = 0;
    try {
      while (queue.length && !gone.current) {
        setWords(`Refreshing… ${refreshed} of ${n} done.`);
        const batch = queue.slice(0, BULK);
        queue = queue.slice(BULK);
        const res = await fetch("/api/watch/providers", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ titleIds: batch }),
        });
        const body = (await res.json().catch(() => null)) as (BulkAnswer & Failure) | null;
        if (!res.ok || !body?.ok) {
          setWords(`${refreshed > 0 ? `Refreshed ${refreshed} ${noun(refreshed)}, then stopped. ` : ""}${failureWords(res.status, body)}`);
          return;
        }
        refreshed += body.refreshed.length;
        failed += body.failed.length;
        if (body.remaining.length) {
          queue = [...body.remaining, ...queue];
          const wait = Math.max(1, body.retryIn ?? 1);
          setWords(`Refreshed ${refreshed} of ${n}. TMDB asked us to wait; going on in ${wait} s.`);
          await new Promise((r) => setTimeout(r, wait * 1000));
        }
      }
      setWords(`Refreshed ${refreshed} ${noun(refreshed)}${failed > 0 ? ` · ${failed} couldn't be checked` : ""}.`);
      router.refresh();
    } catch {
      setWords(`${refreshed > 0 ? `Refreshed ${refreshed} ${noun(refreshed)}, then stopped. ` : ""}Couldn't reach the Ledger. Try again.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="where-refresh">
      <button type="button" className="btn sec" aria-busy={busy || undefined} aria-disabled={busy || undefined}
        onClick={() => void run()}>
        Refresh where to watch · <span className="mono">{n}</span>{n === 1 ? " title" : " titles"}
      </button>
      <p className="small where-msg" role="status">{words}</p>
    </div>
  );
}
