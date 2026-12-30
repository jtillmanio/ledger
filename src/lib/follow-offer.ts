import type { FollowChip, UndoEntry } from "@/components/Undo";
import type { FinishOffer, FollowPassCount, Grouping } from "@/db/follow-queries";
import type { Decked, DeckedPrior, FollowKind, FollowState, FollowValue, OnDeck } from "@/db/follow-writes";
import { undoError } from "@/lib/undo-refusal";

/**
 * Following from the client (task 2.2c, D-108; 2.2h, D-117): the *Follow…*
 * sheet's radios and the finish toast's chips write through here, and each
 * write's undo puts back the state the route answered, row or no row. The
 * books dashboard's *✓ finished* (2.2) carries the same offer.
 */

/** What a finish follows for you (D-117), so its *Not following* is a stored `off`. Mirrors `AUTO_KINDS`. */
const AUTO: readonly FollowKind[] = ["series", "subseries", "universe"];

/** *Not following* as stored for `kind`: `off` where a finish follows for you, so none does again;
 * no row (`null`) for an author or a shelf. */
export const notFollowing = (kind: FollowKind): FollowValue | null => (AUTO.includes(kind) ? "off" : null);

/** What a follow write answers: the state it had (`null` for no row), the reread pass's day it had (task 5.50,
 * `null` for none), and, after *Reread*, the new pass's count. */
export type FollowAnswer = { prior: FollowValue | null; priorFrom: string | null; pass?: FollowPassCount | null };

/** A write to a reread pass (task 5.50): *Reread* (`reread`), or an exact day put back (`rereadFrom`). */
export type PassWrite = { reread: true } | { rereadFrom: string | null };

/** Sets a follow (`null` deletes its row), or starts a reread pass, and answers what it had. Rejects when it
 * didn't save. */
export async function postFollow(
  kind: FollowKind, id: string, state: FollowValue | null, pass?: PassWrite,
): Promise<FollowAnswer> {
  const res = await fetch("/api/follows", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind, id, state, ...pass }),
  });
  if (!res.ok) throw new Error("follow failed");
  const body = (await res.json()) as Partial<FollowAnswer>;
  return { prior: body.prior ?? null, priorFrom: body.priorFrom ?? null, pass: body.pass };
}

/** Starts a reread pass (task 5.50, D-227 (4)): follows `g` *Reading* from today. */
export const postReread = (g: Pick<Grouping, "kind" | "id">) => postFollow(g.kind, g.id, "reading", { reread: true });

/**
 * The middle option's words (task 2.2h, D-118): *On hold* while the thing is part-read, at least one book read
 * and one left, else *Tracking*. Both store `tracking`; the label is worked out here, never stored (hard rule
 * 2). Here, not in `FollowOptions`' client module, so a server component (the Universes list, task 5.11b) can
 * call it.
 */
export const middle = (g: { read: number; unread: number }) => (g.read > 0 && g.unread > 0 ? "On hold" : "Tracking");

const WORDS: Record<FollowState, string> = { reading: "Reading", tracking: "Tracking" };
/** `off` and no row are both *Not following* to you. */
const was = (s: FollowValue | null) => (s && s !== "off" ? `was ${s}` : "was not followed");

/** How the sheet shows a stored follow: `off` is *Not following*, as no row is (`null`). */
export const shown = (s: FollowValue | null): FollowState | null => (s === "off" ? null : s);

/**
 * A follow write's toast: *Reading Mistborn*, *series · was not followed*. Its Undo
 * puts `prior` back; `then` runs after either way, for a screen that shows the state.
 * `pass` is a reread pass's part (task 5.50): `reread` names the write *Reread*
 * (*Rereading Harry Potter*), and `priorFrom` is the day the follow had, which the
 * Undo puts back wherever the write changed it: after *Reread*, or after *Not
 * following* (`off`) cleared a stored day. Any other write keeps the day, so its
 * Undo sends none.
 */
export function followEntry(
  g: Pick<Grouping, "kind" | "id" | "name">, state: FollowValue | null, prior: FollowValue | null,
  then?: (state: FollowState | null) => void,
  pass?: { reread?: boolean; priorFrom: string | null },
): UndoEntry {
  const to = shown(state);
  const putBack = AUTO.includes(g.kind) && pass && (pass.reread || (state === "off" && pass.priorFrom !== null));
  return {
    label: pass?.reread ? `Rereading ${g.name}` : to ? `${WORDS[to]} ${g.name}` : `Not following ${g.name}`,
    detail: `${g.kind} · ${was(prior)}`,
    undo: async () => {
      await postFollow(g.kind, g.id, prior, putBack ? { rereadFrom: pass.priorFrom } : undefined);
      then?.(shown(prior));
    },
  };
}

/** A universe and an author are named alone; a series, a subseries and a shelf carry their kind (mockup `finishoffer`). */
const shownKind = (k: FollowKind) => (k === "series" || k === "subseries" || k === "shelf" ? k : undefined);

/**
 * A finish's offer as chips (task 2.2c; 2.2h). *Now reading* first: one chip
 * per thing the finish followed for you, each turning that one to *Not
 * following* (`off`), its undo putting *Reading* back. Then *Keep going?*:
 * *Done with <name>* (it sets *Tracking*; D-43, the app asks), then each grouping
 * to set *Reading*. None, no chips. Each names its grouping (`of`), and its
 * take shows the state it wrote, and its undo the state put back (the sheet's row).
 */
export function offerChips(offer: FinishOffer | null | undefined): FollowChip[] {
  if (!offer) return [];
  const chip = (g: Grouping, state: FollowValue, label: string, kind?: string, row?: "now"): FollowChip => ({
    label, kind, row, of: { kind: g.kind, id: g.id },
    take: async (show) => {
      const answer = await postFollow(g.kind, g.id, state);
      show?.(shown(state));
      return followEntry(g, state, answer.prior, show, { priorFrom: answer.priorFrom });
    },
  });
  return [
    ...(offer.now ?? []).map((g) => chip(g, "off", g.name, shownKind(g.kind), "now")),
    ...offer.done.map((g) => chip(g, "tracking", `Done with ${g.name}`)),
    ...offer.take.map((g) => chip(g, "reading", g.name, shownKind(g.kind))),
  ];
}

/** What the take-back leaves the book as, in the toast's second line (mockup `finishoffer`). */
const BACK: Record<NonNullable<DeckedPrior> | "none", string> = {
  to_read: "back to Someday", unlisted: "back to Unlisted", none: "back to no status",
};

/**
 * The finish toast's *On deck* chip (task 5.36, TASK-216, D-218): the series' next book the finish
 * put On deck, `onDeck`, as the route answered it with `decked` (`change.decked`). Taking it takes
 * the book off On deck, `POST /api/plan/decked`, and answers the entry whose Undo puts it back,
 * `DELETE` with what the take answered (the place it left and the status it had). Every follow
 * the finish set stays. Rejects, having written nothing, on a 409: the book has moved since.
 * `then` runs after the take and after its undo, for a screen that shows On deck.
 */
export function deckChip(onDeck: OnDeck, decked: Decked, then?: () => void): FollowChip {
  return {
    label: `On deck: ${onDeck.title}`, row: "deck",
    take: async () => {
      const res = await fetch("/api/plan/decked", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decked }),
      });
      if (!res.ok) throw new Error("take-back failed");
      const { decked: taken } = (await res.json()) as { decked: Decked };
      then?.();
      return {
        label: `${onDeck.title}: off On deck`,
        detail: BACK[taken.prior ?? "none"],
        undo: async () => {
          const back = await fetch("/api/plan/decked", {
            method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ decked: taken }),
          });
          if (!back.ok) throw await undoError(back);
          then?.();
        },
      };
    },
  };
}

/** Narrowest first: what the toast keeps of what a finish followed (6.24; E10's note). */
const NARROW: readonly string[] = ["subseries", "series", "universe"];
const narrowness = (c: FollowChip) => {
  const at = NARROW.indexOf(c.of?.kind ?? "");
  return at < 0 ? NARROW.length : at;
};

/**
 * The finish toast's share of its follow chips, and the *Follow…* sheet's (task 6.24, MR-D17,
 * frame E10): the toast keeps one *Now reading* chip, the narrowest thing the finish followed
 * (a subseries, else the series, else the universe); the sheet holds the rest, the other
 * follows first and then every *Keep going?* offer, in their order. `hidden.length` is the
 * toast's *+N*. A finish's *On deck* chip (task 5.36, D-218) takes the toast's one slot: every *Now
 * reading* chip, the narrowest included, goes to the sheet ahead of the rest.
 */
export function toastShare(chips: FollowChip[]): { kept: FollowChip | null; hidden: FollowChip[] } {
  const deck = chips.find((c) => c.row === "deck");
  if (deck) return { kept: deck, hidden: [...chips.filter((c) => c.row === "now"), ...chips.filter((c) => c.row === undefined)] };
  const now = chips.filter((c) => c.row === "now");
  const kept = now.reduce<FollowChip | null>((best, c) => (!best || narrowness(c) < narrowness(best) ? c : best), null);
  return {
    kept,
    hidden: [...now.filter((c) => c !== kept), ...chips.filter((c) => c.row !== "now")],
  };
}
