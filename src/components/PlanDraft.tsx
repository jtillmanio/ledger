"use client";

import { useEffect, useId, useRef, useState } from "react";
import BookPlace from "@/components/BookPlace";
import type { DraftPickRow, QuarterDraft, QuarterSwap } from "@/db/plan-recipe-queries";
import { subParts } from "@/lib/format";
import { fillPlaces, settle } from "@/lib/plan-draft";
import { kWords } from "@/lib/plan-rail";
import { PLAN_LENGTH_WORDS, type PlanLength } from "@/lib/plan-filters";
import { slotWord } from "@/lib/plan-recipe";
import { send } from "@/lib/send";
import { refusedUndo, UndoRefused } from "@/lib/undo-refusal";

/** How many further seeds *Reshuffle* tries before it swaps a pick instead: two seeds can give the same draft. */
const SEED_TRIES = 4;

type Verb = "keep" | "swap" | "drop";
/** Where focus goes once the draft has redrawn: a row's place and its verb, or the draft's heading. A new object each time. */
type FocusTo = { at: number; verb: Verb } | { heading: true };

/** What the draft shows. `null` picks: the first answer is on its way. */
type Shown = {
  picks: DraftPickRow[] | null;
  slots: QuarterDraft["slots"];
  /** Each genre slot's name, by its path. */
  names: QuarterDraft["names"];
  kept: ReadonlySet<string>;
  /** The book each swapped-in one took the place of. */
  instead: Readonly<Record<string, { id: string; title: string }>>;
  /** Why an open slot's reason no longer holds, or null while it does: a pick was swapped or dropped since the last
   * answer (`changed`), or *Reshuffle* found nothing new and swapped one (`looked`). */
  touched: "changed" | "looked" | null;
  /** Books were dropped, so *no short book* means no other one. */
  passed: boolean;
  /** What a redraw let go, or went with a pick: a line under the total. */
  notice: string | null;
  /** The row whose *Swap* came to nothing, and why. */
  note: { id: string; line: string; failed: boolean } | null;
  /** What went wrong with the whole draft; `changed`: the books placed elsewhere since, so it offers a new one. */
  error: { line: string; retry: boolean; changed: string[] | null } | null;
  focus: FocusTo | null;
};
const NOTHING: Shown = {
  picks: null, slots: [], names: {}, kept: new Set(), instead: {}, touched: null, passed: false, notice: null, note: null, error: null, focus: null,
};

/** A refusal's own line, from a 409. */
class Refused extends UndoRefused {
  constructor(line: string, readonly books: string[] | null) {
    super(line);
  }
}
async function answer<T>(res: Response): Promise<T> {
  if (res.ok) return res.json() as Promise<T>;
  const body = res.status === 409 ? await res.json().catch(() => null) as { error?: string; books?: { id: string }[] } | null : null;
  if (body?.error) throw new Refused(body.error, body.books?.map((b) => b.id) ?? null);
  throw new Error(String(res.status));
}

const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;
const wordsOf = (picks: readonly DraftPickRow[]) => picks.reduce((n, p) => n + (p.words ?? 0), 0);
/** *Beta*, *Beta and Delta*, *Beta, Delta and Zeta*. */
const named = (titles: readonly string[]) =>
  titles.length < 2 ? titles.join("") : `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
const tally = (picks: readonly DraftPickRow[]) => `${books(picks.length)}, ${kWords(wordsOf(picks))}.`;

/** The picks that wait for `id`, and those that wait for them. */
function needing(picks: readonly DraftPickRow[], id: string): string[] {
  const out = new Set([id]);
  for (const p of picks) if (p.after.some((a) => out.has(a))) out.add(p.id);
  out.delete(id);
  return [...out];
}
/** The picks `id` waits for, and those they wait for. */
function neededBy(picks: readonly DraftPickRow[], id: string): string[] {
  const out = new Set([id]);
  for (const p of [...picks].reverse()) if (out.has(p.id)) p.after.forEach((a) => out.add(a));
  out.delete(id);
  return picks.filter((p) => out.has(p.id)).map((p) => p.id);
}

const sameBooks = (a: readonly DraftPickRow[], b: readonly DraftPickRow[]) =>
  a.length === b.length && a.every((p) => b.some((x) => x.id === p.id));

/**
 * *Draft my quarter*'s state on the open sheet (task 5.61, TASK-301, F-65, D-253): the draft `GET /api/plan/draft`
 * answers, what was kept and passed over, and the verbs. Nothing is stored and nothing is written until `add`; closing
 * the sheet drops it all. A newer ask makes an older answer stale (`turn`), so a filter changed mid-swap wins.
 *
 * - `redraw` asks again with the same seed; `changed` does so if a draft is open now, whichever render it is called
 *   from: the filters, the recipe or the quarter's books changed.
 * - `reshuffle` tries further seeds until a pick changes, then a swap, so it changes one whenever another fits.
 * - `leave` hides the draft and remembers what was kept, for an open slot's list; `close` forgets it all.
 */
export function useQuarterDraft({ period, filterQuery, onAdded }: {
  period: string;
  /** The filters in force, as a query (`&length=short`), read when a request goes out. */
  filterQuery: () => string;
  /** The books are in the plan: how many, and what takes them back. */
  onAdded: (count: number, undo: () => Promise<void>) => void;
}) {
  const [on, setOn] = useState(false);
  const [shown, setShown] = useState<Shown>(NOTHING);
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState("");
  /** How many of each slot the quarter's own books fill, by position. */
  const [planned, setPlanned] = useState<Readonly<Record<number, number>>>({});
  // As last set, for an answer that lands after the render that asked.
  const now = useRef<Shown>(NOTHING);
  const isOn = useRef(false);
  const turn = useRef(0);
  const working = useRef(false);
  const writing = useRef(false);
  const memory = useRef({ seed: 1, dropped: [] as string[], titles: new Map<string, string>() });

  const show = (next: Partial<Shown>) => {
    now.current = { ...now.current, ...next };
    setShown(now.current);
  };
  const titleOf = (id: string) => memory.current.titles.get(id) ?? "an earlier book";
  const learn = (picks: readonly DraftPickRow[]) => picks.forEach((p) => memory.current.titles.set(p.id, p.title));

  function url(seed: number, more: [string, string][]) {
    const q = new URLSearchParams([["period", period], ["seed", String(seed)], ...more,
      ...memory.current.dropped.map((id): [string, string] => ["drop", id])]);
    return `/api/plan/draft?${q}${filterQuery()}`;
  }
  const read = <T,>(seed: number, more: [string, string][]) =>
    fetch(url(seed, more), { cache: "no-store" }).then((res) => answer<T>(res));
  function readDraft(seed: number) {
    const { picks, kept } = now.current;
    // In the draft's order, then any kept that a filter holds out of it for now.
    const inOrder = (picks ?? []).map((p) => p.id).filter((id) => kept.has(id));
    const keep = [...inOrder, ...[...kept].filter((id) => !inOrder.includes(id))];
    return read<QuarterDraft>(seed, keep.map((id): [string, string] => ["keep", id]));
  }

  /** One request's work, alone: `work` is told whether it is still wanted after each wait. */
  async function run(work: (live: () => boolean) => Promise<void>, failed: (e: unknown) => void) {
    const mine = ++turn.current;
    const live = () => turn.current === mine;
    working.current = true;
    setBusy(true);
    setSaid("");
    try {
      await work(live);
    } catch (e) {
      if (live()) failed(e);
    } finally {
      if (live()) {
        working.current = false;
        setBusy(false);
      }
    }
  }

  /** An answer's slots and why each is open, which hold until a pick is swapped or dropped. */
  function takeSlots(d: QuarterDraft) {
    const ids = new Set(d.picks.map((p) => p.id));
    setPlanned(Object.fromEntries(d.slots.map((s) => [s.position, s.books.filter((b) => !ids.has(b.id)).length])));
    show({ slots: d.slots, names: d.names, touched: null, passed: memory.current.dropped.length > 0 });
  }
  /** Lay an answer over the draft: kept picks in their places, and what was let go said. */
  function lay(d: QuarterDraft, lead: string, focus: FocusTo | null = null) {
    learn(d.picks);
    const { picks: old, kept: was } = now.current;
    const picks = settle((old ?? []).map((p) => p.id), was, d.picks);
    const gone = new Set(d.unkept.filter((u) => u.why !== "filter").map((u) => u.id));
    const kept = new Set([...[...was].filter((id) => !gone.has(id)), ...picks.filter((p) => p.kept).map((p) => p.id)]);
    const notice = d.unkept.map((u) => {
      const title = titleOf(u.id);
      if (u.why === "waits") return `${title} was let go: it comes after ${titleOf(u.for)}, which isn’t in the draft.`;
      return u.why === "filter" ? `${title} is out while these filters are on.` : `${title} was let go: it can’t be drafted any more.`;
    }).join(" ");
    // *Swapped in for Beta* stays only with a book that stayed, while this answer doesn't hold Beta again.
    const instead = Object.fromEntries(Object.entries(now.current.instead)
      .filter(([id, out]) => was.has(id) && kept.has(id) && !picks.some((p) => p.id === out.id)));
    show({ picks, kept, instead, notice: notice || null, note: null, error: null, focus });
    takeSlots(d);
    setSaid([lead, notice, picks.length > 0 ? tally(picks) : ""].filter(Boolean).join(" "));
  }

  const redraw = (lead = "A new draft.", focus: FocusTo | null = null) => run(async (live) => {
    show({ error: null });
    const d = await readDraft(memory.current.seed);
    if (live()) lay(d, lead, focus);
  }, (e) => show({ focus, error: { line: e instanceof Refused ? e.message : "Couldn’t draft the quarter.", retry: true, changed: null } }));
  const changed = () => { if (isOn.current) void redraw(); };

  function forget() {
    turn.current++;
    working.current = false;
    setBusy(false);
    isOn.current = false;
    setOn(false);
    setSaid("");
  }
  function start() {
    isOn.current = true;
    setOn(true);
    show({ ...NOTHING, kept: now.current.kept });
    void redraw("A draft.");
  }
  function close() {
    forget();
    memory.current = { seed: 1, dropped: [], titles: new Map() };
    show(NOTHING);
  }
  const leave = forget;

  /** Put a swap's answer in `out`'s place. */
  function putIn(out: string, { pick, takenOut }: QuarterSwap, touched: "changed" | "looked", focus: boolean) {
    const { picks, kept, instead } = now.current;
    if (!pick || !picks) return null;
    learn([pick]);
    const went = takenOut.map(titleOf);
    const next = picks.filter((p) => !takenOut.includes(p.id)).map((p) => (p.id === out ? pick : p));
    const notice = went.length > 0
      ? `${named(went)} went too: ${went.length > 1 ? "they come" : "it comes"} after ${titleOf(out)}.` : null;
    show({
      picks: next, touched, notice, note: null, error: null,
      kept: new Set([...kept].filter((id) => id !== out && !takenOut.includes(id))),
      instead: { ...instead, [pick.id]: { id: out, title: titleOf(out) } },
      focus: focus ? { at: next.findIndex((p) => p.id === pick.id), verb: "swap" } : null,
    });
    return { next, notice };
  }
  const readSwap = (id: string) => read<QuarterSwap>(memory.current.seed,
    [...now.current.picks!.map((p): [string, string] => ["draft", p.id]), ["swap", id]]);

  const idle = () => !working.current && !writing.current && now.current.picks !== null;

  function reshuffle() {
    if (!idle()) return;
    const before = now.current.picks!;
    const had = new Set(before.map((p) => p.id));
    const from = memory.current.seed;
    void run(async (live) => {
      show({ note: null, notice: null, error: null });
      const tries: QuarterDraft[] = [];
      for (let i = 1; i <= SEED_TRIES; i++) {
        const d = await readDraft(from + i);
        if (!live()) return;
        const fresh = d.picks.filter((p) => !had.has(p.id));
        if (fresh.length > 0) {
          memory.current.seed = from + i;
          lay(d, `Reshuffled. New: ${named(fresh.map((p) => p.title))}.`);
          return;
        }
        tries.push(d);
      }
      // A book no answer holds has been planned or read elsewhere since: the draft without it.
      const lost = tries.length > 0 && before.some((p) => tries.every((d) => !d.picks.some((x) => x.id === p.id)));
      // The books are the same, so what it says of the open slots holds; else the fullest answer is the draft now.
      const same = tries.find((d) => sameBooks(d.picks, before));
      const relaid = lost || (now.current.touched !== null && !same);
      if (relaid) lay(tries.reduce((a, b) => (b.picks.length > a.picks.length ? b : a)), "Reshuffled.");
      else if (same) takeSlots(same);
      for (const p of now.current.picks!.filter((x) => !now.current.kept.has(x.id))) {
        const swap = await readSwap(p.id).catch((e) => { if (e instanceof Refused) return null; throw e; });
        if (!live()) return;
        const done = swap && putIn(p.id, swap, "looked", false);
        if (done) {
          setSaid([`Reshuffled. New: ${swap.pick!.title}.`, done.notice, tally(done.next)].filter(Boolean).join(" "));
          return;
        }
      }
      if (relaid) return;
      const line = "Nothing else fits, so the draft stays as it was.";
      show({ notice: line });
      setSaid(line);
    }, (e) => show({ error: { line: e instanceof Refused ? e.message : "Couldn’t reshuffle it.", retry: false, changed: null } }));
  }

  function swap(id: string) {
    if (!idle()) return;
    void run(async (live) => {
      show({ note: null, notice: null, error: null });
      const got = await readSwap(id);
      if (!live()) return;
      const done = putIn(id, got, "changed", true);
      if (done) {
        setSaid([`${got.pick!.title} swapped in for ${titleOf(id)}.`, done.notice, tally(done.next)].filter(Boolean).join(" "));
        return;
      }
      show({ note: { id, line: "Nothing else fits here, so it stays.", failed: false } });
      setSaid(`Nothing else fits in place of ${titleOf(id)}, so it stays.`);
    }, (e) => show({ note: { id, line: e instanceof Refused ? e.message : "Couldn’t swap it.", failed: true } }));
  }

  function drop(id: string) {
    if (!idle()) return;
    const { picks, kept } = now.current;
    const went = needing(picks!, id);
    const out = new Set([id, ...went]);
    const at = picks!.findIndex((p) => p.id === id);
    const next = picks!.filter((p) => !out.has(p.id));
    memory.current.dropped = [...memory.current.dropped, id];
    const wentToo = went.length > 0 && `${named(went.map(titleOf))} went too: ${went.length > 1 ? "they come" : "it comes"} after`;
    show({
      picks: next, kept: new Set([...kept].filter((k) => !out.has(k))), touched: "changed",
      notice: wentToo ? `${wentToo} ${titleOf(id)}.` : null, note: null, error: null,
      focus: { at: Math.min(at, next.length - 1), verb: "drop" },
    });
    setSaid([`${titleOf(id)} dropped.`, wentToo && `${wentToo} it.`, next.length > 0 ? tally(next) : "The draft is empty."]
      .filter(Boolean).join(" "));
  }

  /** *Keep* is a toggle. Keeping a book keeps the earlier ones it needs; letting one go lets go of those that need it. */
  function keep(id: string) {
    if (!idle()) return;
    const { picks, kept } = now.current;
    const next = new Set(kept);
    if (kept.has(id)) {
      const went = needing(picks!, id).filter((k) => kept.has(k));
      [id, ...went].forEach((k) => next.delete(k));
      setSaid(went.length > 0 ? `${named(went.map(titleOf))} ${went.length > 1 ? "aren’t" : "isn’t"} kept now either.` : "");
    } else {
      const too = neededBy(picks!, id).filter((k) => !kept.has(k));
      [id, ...too].forEach((k) => next.add(k));
      setSaid(too.length > 0 ? `${named(too.map(titleOf))} ${too.length > 1 ? "are" : "is"} kept too: ${titleOf(id)} comes after ${too.length > 1 ? "them" : "it"}.` : "");
    }
    show({ kept: next });
  }

  /** *Add these*: every book at the quarter's end, in the draft's order, all or none (`placeMany`). */
  async function add() {
    const { picks } = now.current;
    if (!idle() || picks!.length === 0) return;
    writing.current = true;
    setAdding(true);
    show({ error: null, note: null });
    try {
      const res = await send<{ undo: unknown }>("/api/plan/draft", "POST", {
        period, books: picks!.map((p) => ({ id: p.id, reread: p.reread })),
      });
      if (!res.ok) {
        // A 409 says why, and names the books that moved.
        const moved = res.body.books as { id: string }[] | undefined;
        throw res.status === 409 && res.error ? new Refused(res.error, moved?.map((b) => b.id) ?? null) : new Error(`draft ${res.status}`);
      }
      const { undo } = res.body;
      close();
      onAdded(picks!.length, async () => {
        const back = await send("/api/plan/draft", "DELETE", { undo });
        if (!back.ok) throw refusedUndo(back);
      });
    } catch (e) {
      show({ error: e instanceof Refused ? { line: e.message, retry: false, changed: e.books }
        : { line: "Couldn’t add them. Nothing was saved.", retry: false, changed: null } });
    } finally {
      writing.current = false;
      setAdding(false);
    }
  }

  /** After a 409: a new draft without the books placed elsewhere, the rest of what was kept still in it. */
  function again() {
    const { error, kept } = now.current;
    const changed = new Set(error?.changed ?? []);
    show({ kept: new Set([...kept].filter((id) => !changed.has(id))) });
    void redraw("A new draft.", { heading: true });
  }

  const { fills, open } = fillPlaces(shown.slots, planned, shown.picks ?? []);
  return {
    on, ...shown, busy: busy || adding, said,
    /** The places open in each slot, by its position, once there is a draft: what the recipe draws while one is open. */
    open: on && shown.picks ? open : null,
    /** The slot each pick fills, by its id. */
    fills,
    start, close, leave, redraw, changed, reshuffle, swap, drop, keep, add, again,
  };
}
export type QuarterDraftState = ReturnType<typeof useQuarterDraft>;

/** Why a slot stays open: *No short book fits the 40k left.* */
function slotReason(s: QuarterDraft["slots"][number], word: string, left: number, filtering: boolean, passed: boolean): string {
  // The answer had it filled, by a book that comes first in an earlier slot (`fillPlaces`).
  if (s.open === 0) return "What fits it in this draft fills an earlier slot.";
  if (s.early) return `${s.early} fits, but it comes before a book in this draft.`;
  if (left <= 0) return "No room is left for it.";
  const kind = passed ? "No other" : "No";
  const what = {
    length: () => `${kind} ${PLAN_LENGTH_WORDS[s.value as PlanLength]?.toLowerCase()} book`,
    genre: () => `${kind} ${word} book`,
    reread: () => `${kind} book you’ve read`,
    new_author: () => `${kind} book by a new author`,
    owned_paper: () => `${kind} book you own on paper`,
    owned_audio: () => `${kind} audiobook you own`,
  }[s.kind]();
  return `${what} fits the ${kWords(left)} left${filtering ? " with these filters" : ""}.`;
}

/**
 * The draft itself (task 5.61; mockup `plan`, frames `draft` and `draft-slot`), in place of *View* and the groups: what it
 * adds up to against the budget, a row a pick with the slot it fills or why it is there and *Keep*, *Swap* and *Drop*,
 * a line for each slot it left open, and its own foot, whose *Add these 6* is the sheet's one primary button.
 * Focus stays at the row's place after *Swap* and *Drop*.
 */
export default function PlanDraft({ draft: d, name, fullName, planned, capacity, filtering, matches, onClose }: {
  draft: QuarterDraftState;
  /** *Q1*, and *Q1 2027*. */
  name: string; fullName: string;
  planned: number; capacity: number;
  filtering: boolean;
  /** The books the filters in force leave, when the sheet knows. */
  matches: number | null;
  onClose: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const headingId = useId();
  const { focus, picks } = d;
  useEffect(() => {
    if (!focus) return;
    const box = root.current;
    const active = document.activeElement;
    // Focus that has moved on elsewhere meanwhile stays there.
    if (!box || (active && active !== document.body && !box.contains(active))) return;
    const to = "heading" in focus ? box.querySelector<HTMLElement>("h3")
      : box.querySelectorAll(".pd-row")[focus.at]?.querySelector<HTMLElement>(`[data-verb="${focus.verb}"]`)
        ?? box.querySelector<HTMLElement>(".pd-reshuffle");
    to?.focus();
  }, [focus]);

  const wait = d.busy || undefined;
  const words = wordsOf(picks ?? []);
  const left = Math.floor(capacity - planned) - words;
  const wordAt = (position: number | undefined) => {
    const slot = d.slots.find((s) => s.position === position);
    return slot && slotWord(slot, d.names);
  };
  const openSlots = picks ? d.slots.filter((s) => (d.open?.get(s.position) ?? 0) > 0) : [];
  const n = picks?.length ?? 0;

  return (
    <div ref={root} className="pd" role="region" aria-label={`Draft for ${fullName}`} aria-busy={wait}>
      <h3 id={headingId} className="ps-k" tabIndex={-1}>A draft for {name}</h3>
      {picks && (
        <p className="pd-sum">
          {n > 0
            ? <>{books(n)} · {kWords(words)}. It would bring {name} to {kWords(planned + words)} of {kWords(capacity)}{left < 0 && <>, over by {kWords(-left)}</>}. Nothing is saved until you add them.</>
            : d.touched ? <>The draft is empty. Reshuffle looks for other books.</>
            : <>No {d.passed ? "other " : ""}book fits the {kWords(Math.max(0, left))} left in {name}.</>}
        </p>
      )}
      {d.error && (
        <div className="ps-error">
          <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {d.error.line}</p>
          {d.error.retry && <button type="button" className="btn sec sm" aria-disabled={wait} onClick={() => void d.redraw("A draft.", { heading: true })}>Try again</button>}
          {d.error.changed && <button type="button" className="btn sec sm" aria-disabled={wait} onClick={d.again}>Draft again</button>}
        </div>
      )}
      {d.notice && <p className="pd-notice">{d.notice}</p>}
      {!picks && !d.error && (
        <div className="ps-loading">
          <span className="sr-only" role="status">Drafting {fullName}</span>
          {[0, 1, 2].map((i) => <span key={i} className="sk ps-sk" aria-hidden="true" />)}
        </div>
      )}
      {picks && n > 0 && (
        <ul className="ps-rows" aria-labelledby={headingId}>
          {picks.map((p, i) => (
            <Pick key={p.id} p={p} above={picks.slice(0, i)} fills={wordAt(d.fills.get(p.id))} kept={d.kept.has(p.id)}
              instead={d.instead[p.id]?.title} note={d.note?.id === p.id ? d.note : null} wait={wait}
              onKeep={() => d.keep(p.id)} onSwap={() => d.swap(p.id)} onDrop={() => d.drop(p.id)} />
          ))}
        </ul>
      )}
      {picks && (openSlots.length > 0 || (filtering && n === 0)) && (
        <div className="pd-open">
          {openSlots.map((s) => (
            <p key={s.position}>
              {/* What was answered before a swap or a drop no longer says why. */}
              {d.touched === "looked" ? <><b>{slotWord(s, d.names)} stays open.</b> Reshuffle found no book for it.</>
                : d.touched ? <><b>{slotWord(s, d.names)} is open.</b> Reshuffle looks for a book to fill it.</>
                : <><b>{slotWord(s, d.names)} stays open.</b> {slotReason(s, slotWord(s, d.names), left, filtering, d.passed)}</>}
            </p>
          ))}
          {filtering && matches !== null && (
            <p>{books(matches)} {matches === 1 ? "fits" : "fit"} these filters. Take one off for a fuller draft.</p>
          )}
        </div>
      )}
      <div className="pd-foot">
        <button type="button" className="btn sec" onClick={onClose}>Not now</button>
        {picks && <button type="button" className="btn sec pd-reshuffle" aria-disabled={wait} onClick={d.reshuffle}>Reshuffle</button>}
        {n > 0 && (
          <button type="button" className="btn" aria-disabled={wait} onClick={() => void d.add()}>
            {n === 1 ? "Add this one" : `Add these ${n}`}
          </button>
        )}
      </div>
    </div>
  );
}

/** One pick: the planning sheet's row, with the draft's three verbs. */
function Pick({ p, above, fills, kept, instead, note, wait, onKeep, onSwap, onDrop }: {
  p: DraftPickRow; above: readonly DraftPickRow[]; fills: string | undefined; kept: boolean; instead: string | undefined;
  note: Shown["note"]; wait: true | undefined; onKeep: () => void; onSwap: () => void; onDrop: () => void;
}) {
  const parts = subParts({
    author: p.author, author_id: p.authorId, universe: p.universe, universe_id: p.universeId,
    series: p.series, series_id: p.seriesId, series_position: p.seriesPosition,
  });
  // Its line names the book of its series it follows; that one may have been dropped or swapped out since.
  const follows = above.findLast((b) => p.behind.includes(b.id));
  // *Fits the room left* is the whole quarter's room, which the draft has been filling: where it comes from says more.
  const from = p.period === "on_deck" ? "On deck" : p.unlisted ? "In your library, not on your list" : "On your to-read list";
  const reason = follows ? `After ${follows.title}` : p.behind.length > 0 || p.reason === "fits_room" ? from : p.detail;
  const verb = (v: Verb, word: string, onClick: () => void) => (
    <button type="button" className="btn sec sm" data-verb={v} aria-pressed={v === "keep" ? kept : undefined}
      aria-disabled={wait} onClick={onClick}>
      {word}<span className="sr-only"> {p.title}</span>
    </button>
  );
  return (
    <li className="ps-row pd-row" data-book={p.id}>
      <div className="ps-head">
        <span className="ps-title">{p.title}</span>
        {p.unlisted && <span className="bdg dn ps-tag">Unlisted</span>}
        {p.reread && <span className="bdg dn ps-tag">Reread</span>}
        <span className="mono ps-words" data-wc={p.estimated ? "estimated" : undefined}>{p.estimated ? "~" : ""}{kWords(p.words ?? 0)}</span>
      </div>
      {parts.length > 0 && <p className="ps-sub"><BookPlace parts={parts} /></p>}
      <p className="ps-why">{fills && <>Fills {fills} · </>}{reason}{instead && <> · swapped in for {instead}</>}</p>
      <div className="ps-acts pd-verbs" role="group" aria-label={p.title}>
        {verb("keep", "Keep", onKeep)}
        {verb("swap", "Swap", onSwap)}
        {verb("drop", "Drop", onDrop)}
      </div>
      {note && (note.failed
        ? <p className="neutral-error small" role="alert"><span aria-hidden="true">×</span> {note.line}</p>
        : <p className="pd-note">{note.line}</p>)}
    </li>
  );
}
