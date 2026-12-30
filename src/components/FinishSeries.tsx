"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Sheet, { useSheetClose } from "@/components/Sheet";
import { useUndo } from "@/components/Undo";
import type { SeriesFinish } from "@/db/plan-recipe-queries";
import { type FinishBook, type FinishTotal, finishTotal, moveLine, outOfOrder, type Split } from "@/lib/finish-series";
import { positionText, quarterName } from "@/lib/format";
import { kWords } from "@/lib/plan-rail";
import { UndoRefused } from "@/lib/undo-refusal";

type Series = { id: string; name: string };
/** The books are in the plan: how many, and what takes them all back. */
type OnPlanned = (count: number, undo: () => Promise<void>) => void;

const JSON_HEADERS = { "content-type": "application/json" };

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;
/** *Beta*, *Beta and Delta*, *Beta, Delta and Zeta*. */
const named = (list: readonly FinishBook[]) => {
  const titles = list.map((b) => b.title);
  return titles.length < 2 ? titles.join("") : `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
};
/** *5 books, 946k words and one with no count*. */
function inWords({ books: n, words, unknown }: FinishTotal): string {
  if (n === 0) return books(0);
  if (unknown === n) return `${books(n)}, ${n === 1 ? "with no count" : "none with a count"}`;
  return `${books(n)}, ${kWords(words)} words${unknown > 0 ? ` and ${unknown === 1 ? "one" : unknown} with no count` : ""}`;
}
/** Where a book is planned, for its row: *Q2 2027*, *2027*. */
const short = (period: string) => (period.includes("-Q") ? period.slice(5) : period);

/** *Put 2 in Q1 and 3 in 2027*: a half with no book isn't named. */
export function putWords(split: Split, period: string, year: string): string {
  const halves = [
    split.quarter.length > 0 && `${split.quarter.length} in ${short(period)}`,
    split.year.length > 0 && `${split.year.length} in ${year}`,
  ].filter(Boolean);
  return `Put ${halves.join(" and ")}`;
}

/** A refusal's own line, from a 409. */
class Refused extends UndoRefused {}
async function answer<T>(res: Response): Promise<T> {
  if (res.ok) return res.json() as Promise<T>;
  const body = res.status === 409 ? await res.json().catch(() => null) as { error?: string } | null : null;
  if (body?.error) throw new Refused(body.error);
  throw new Error(String(res.status));
}

/**
 * *Finish this series* (task 5.63, TASK-305, F-65, D-253; mockup `plan`, frame `series`): what is left of a series, how
 * long it takes at your budget, and one tap that plans it. The body alone: the series page draws it in a sheet
 * (`FinishSeriesSheet`) and the planning sheet in place of its own body.
 *
 * `GET /api/plan/series` answers the books and the split that fits the quarter's room. *Read more* and *Read fewer* move
 * the line one book, in series order, and both halves, the button and the live line follow (src/lib/finish-series.ts,
 * the server's own functions). A book already planned stays where it is, and says so, and says when it would then come
 * before an earlier one. Nothing is written until the button (`POST`), all or none, with one Undo.
 */
export default function FinishSeries({ series, period, onPlanned }: { series: Series; period: string; onPlanned: OnPlanned }) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<SeriesFinish | null>(null);
  const [split, setSplit] = useState<Split>({ quarter: [], year: [] });
  const [failed, setFailed] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ line: string; stale: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState("");

  useEffect(() => {
    let live = true;
    fetch(`/api/plan/series?${new URLSearchParams({ series: series.id, period })}`, { cache: "no-store" })
      .then((res) => answer<SeriesFinish>(res))
      .then((got) => {
        if (!live) return;
        setFinish(got);
        setSplit(got.split);
      })
      .catch((e) => { if (live) setFailed(e instanceof Refused ? e.message : "Couldn’t load what’s left of the series."); });
    return () => { live = false; };
  }, [series.id, period, attempt]);

  /** Asked again: the pressed button goes with what it was in, so focus goes to the heading. */
  function again() {
    setFinish(null);
    setFailed(null);
    setRefused(null);
    setSaid("");
    setAttempt((n) => n + 1);
    root.current?.closest(".sheet, .plan-side")?.querySelector<HTMLElement>("h2")?.focus();
  }

  if (failed) {
    return (
      <div ref={root} className="ps-error">
        <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {failed}</p>
        <button type="button" className="btn sec sm" onClick={again}>Try again</button>
      </div>
    );
  }
  if (!finish) {
    return (
      <div ref={root} className="ps-loading">
        <span className="sr-only" role="status">Loading what’s left of {series.name}</span>
        {[0, 1, 2].map((n) => <span key={n} className="sk ps-sk" aria-hidden="true" />)}
      </div>
    );
  }

  const { left, toPlan, year } = finish;
  const quarter = short(period);
  const totals = (s: Split) => ({
    quarter: finishTotal(finish.books.filter((b) => s.quarter.includes(b.id))),
    year: finishTotal(finish.books.filter((b) => s.year.includes(b.id))),
  });
  const now = totals(split);
  const early = new Map(outOfOrder(finish.books, split, period).map((o) => [o.id, finish.books.find((b) => b.id === o.earlier)!.title]));
  const inQuarter = (b: FinishBook) => split.quarter.includes(b.id) || (b.state === "planned" && b.period === period);
  const rows = finish.books.filter((b) => b.state === "plan" || b.state === "planned");
  const of = (state: FinishBook["state"]) => finish.books.filter((b) => b.state === state);
  const [inHand, parked, notOut] = [of("in_hand"), of("parked"), of("not_out")];
  const wordsIn = finish.capacity - finish.room + now.quarter.words;
  const over = wordsIn - finish.capacity;

  function move(by: 1 | -1) {
    const next = moveLine(split, by);
    const t = totals(next);
    setSplit(next);
    setRefused(null);
    setSaid(`${quarterName(period)}: ${inWords(t.quarter)}. ${year}: ${inWords(t.year)}.`);
  }

  async function plan() {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    try {
      const { undo } = await fetch("/api/plan/series", {
        method: "POST", headers: JSON_HEADERS, body: JSON.stringify({ series: series.id, period, ...split }),
      }).then((res) => answer<{ undo: unknown }>(res));
      onPlanned(split.quarter.length + split.year.length, async () => {
        await fetch("/api/plan/draft", { method: "DELETE", headers: JSON_HEADERS, body: JSON.stringify({ undo }) }).then((res) => answer(res));
      });
    } catch (e) {
      setRefused(e instanceof Refused ? { line: e.message, stale: true } : { line: "Couldn’t plan them. Nothing was saved.", stale: false });
      setBusy(false);
    }
  }

  const list = (some: FinishBook[], labelledBy: string) => some.length > 0 && (
    <ol className="ps-rows" aria-labelledby={labelledBy}>
      {some.map((b) => <Row key={b.id} b={b} earlier={early.get(b.id)} rest={split.year.includes(b.id)} />)}
    </ol>
  );
  /** A line button at its end is held, not gone, so focus stays on it. */
  const lineButton = (by: 1 | -1, words: string, none: boolean) => (
    <button type="button" className="btn sec sm" aria-disabled={none || busy || undefined} onClick={() => { if (!none && !busy) move(by); }}>
      {words} in {quarter}
    </button>
  );

  return (
    <div ref={root} className="fs">
      <p className="lede fs-lede">
        {finish.read <= finish.total && <>You’ve read {finish.read} of {finish.total}. </>}
        {toPlan.books > 0 ? <>Left to plan: {inWords(toPlan)}. </> : <>Nothing is left to plan. </>}
        {finish.quarters > 0 && (
          <>{left.books === toPlan.books ? "That is" : `All that’s left to read is ${inWords(left)}:`} about{" "}
            {finish.quarters} {finish.quarters === 1 ? "quarter" : "quarters"} at your budget, if you read nothing else.</>
        )}
      </p>
      {toPlan.books > 0 ? (
        <>
          <h3 id={`${id}q`} className="ps-k fs-k">
            {quarterName(period)}
            <span className="n">{books(now.quarter.books)} · {kWords(wordsIn)} of {kWords(finish.capacity)}{over > 0 && <>, over by {kWords(over)}</>}</span>
          </h3>
          {list(rows.filter(inQuarter), `${id}q`)}
          <div className="fs-line" role="group" aria-label={`Move the line between ${quarter} and ${year}`}>
            {lineButton(-1, "Read fewer", split.quarter.length === 0)}
            {lineButton(1, "Read more", split.year.length === 0)}
          </div>
          <h3 id={`${id}y`} className="ps-k fs-k">
            {year}, no quarter yet
            <span className="n">{books(now.year.books)}{now.year.words > 0 && <> · {kWords(now.year.words)}</>}</span>
          </h3>
          {list(rows.filter((b) => !inQuarter(b)), `${id}y`)}
        </>
      ) : rows.length > 0 && (
        <>
          <h3 id={`${id}p`} className="ps-k fs-k">Already planned</h3>
          {list(rows, `${id}p`)}
        </>
      )}
      <div className="fs-notes">
        {inHand.length > 0 && <p>You’re in the middle of {named(inHand)}, so {inHand.length === 1 ? "it isn’t" : "they aren’t"} in this plan.</p>}
        {parked.length > 0 && <p>{named(parked)} {parked.length === 1 ? "is Parked, so it’s" : "are Parked, so they’re"} left out.</p>}
        {notOut.length > 0 && <p>{named(notOut)} {notOut.length === 1 ? "isn’t" : "aren’t"} out yet.{toPlan.books > 0 && <> This plans the ones that are.</>}</p>}
        {finish.waiting && !finish.books.some((b) => b.notOut) && <p>There may be more books to come.</p>}
      </div>
      <p className="sr-only fs-said" role="status" aria-live="polite">{said}</p>
      {refused && (
        <div className="ps-error">
          <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {refused.line}</p>
          {refused.stale && <button type="button" className="btn sec sm" onClick={again}>Look again</button>}
        </div>
      )}
      {toPlan.books > 0 && (
        <div className="fs-foot">
          <button type="button" className="btn" aria-disabled={busy || undefined} onClick={() => void plan()}>{putWords(split, period, year)}</button>
        </div>
      )}
    </div>
  );
}

/** One book: its words, its number, and where it stands when it isn't simply part of the split. */
function Row({ b, earlier, rest }: { b: FinishBook; earlier: string | undefined; rest: boolean }) {
  const parts = [
    positionText(b.position),
    b.state === "planned" && b.period && `Already in ${quarterName(b.period)}, and stays there`,
    b.state === "plan" && b.period === "on_deck" && "On deck now",
    b.words === null && rest && "goes with the rest",
    b.notOut && "isn’t out yet",
  ].filter(Boolean);
  return (
    <li className="ps-row" data-book={b.id} data-planned={b.state === "planned" ? "true" : undefined}>
      <div className="ps-head">
        <span className="ps-title">{b.title}</span>
        <span className="mono ps-words" data-wc={b.estimated ? "estimated" : undefined}>
          {b.words === null ? "no count" : `${b.estimated ? "~" : ""}${kWords(b.words)}`}
        </span>
      </div>
      {parts.length > 0 && <p className="ps-sub">{parts.join(" · ")}</p>}
      {earlier && <p className="ps-why">It would come before {earlier}, which is earlier in the series.</p>}
    </li>
  );
}

/** The series page's sheet: planning closes it, and the page's rows and their Undo follow without a reload. */
export function FinishSeriesSheet({ series, period, opener, onClose }: {
  series: Series; period: string; opener: HTMLElement; onClose: () => void;
}) {
  return (
    <Sheet heading={`Finish ${series.name}`} opener={opener} onClose={onClose}>
      <InSheet series={series} period={period} />
    </Sheet>
  );
}

function InSheet({ series, period }: { series: Series; period: string }) {
  const router = useRouter();
  const close = useSheetClose();
  const { push } = useUndo();
  return (
    <FinishSeries series={series} period={period} onPlanned={(count, undo) => {
      push({
        label: `Planned ${books(count)}`, detail: series.name,
        undo: async () => {
          await undo();
          router.refresh();
        },
      });
      router.refresh();
      close();
    }} />
  );
}
