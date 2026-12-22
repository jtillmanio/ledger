import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { PLAN_PERIOD } from "@/lib/book-add";
import { isDay, today } from "@/lib/finish-date";
import { parsePlanFilters } from "@/lib/plan-filters";
import { closedUntil } from "@/lib/plan-open";
import { quarterDraft, quarterSwap, readingSettings } from "@/db/queries";
import {
  ClosedQuarter, parsePlanMove, placeMany, PlacedSince, undoPlaceMany, type Place, type PlacedMany, type PlanEnd, type PlanMove,
} from "@/db/writes";

export const runtime = "nodejs";

/** A quarter from 1900 to 2999: make_date has no year 0, and no plan reaches further. */
const QUARTER = /^(19|2\d)\d\d-Q[1-4]$/;
/** The most books one request names in a list: far past any quarter's draft. */
const MAX_BOOKS = 200;
/** The query's own names; any other is a filter (`parsePlanFilters`) or a 400. */
const PARAMS = ["period", "seed", "keep", "drop", "draft", "swap"];

/**
 * Draft my quarter (task 5.61, TASK-300, F-65, D-253).
 *
 * - GET `?period=2027-Q1&seed=7` answers a draft (`quarterDraft`): `{ picks, slots, words, left, over, unkept, room,
 *   names }`, each pick with the recipe slots it could fill (`meets`).
 *   `seed` is a whole number, 1 when missing: the same one is the same draft, another reshuffles it. `keep=<book id>`
 *   and `drop=<book id>`, each once a book, are the ones to hold on to and the ones passed over. 5.58's filters narrow
 *   it as they do the suggestions. `unkept` lists a kept book that can't be drafted any more, and why.
 * - GET with `draft=<book id>`, once a book in the draft's order, and `swap=<book id>` answers `{ pick, takenOut }`
 *   (`quarterSwap`): the next book for that one's place, null when nothing else fits, and the later books of its series
 *   that leave with it. 409 when that book can't be drafted any more.
 *   Neither writes anything, nor is cached (hard rule 2).
 * - POST `{ period, books: [{ id, reread? }] }` accepts it (`placeMany`): every book at the quarter's end, in that order,
 *   in one transaction. Answers `{ ok, undo }`. 409 `{ error, reason: 'changed', books }`, writing nothing, when any was
 *   planned, started, read or removed since.
 * - DELETE `{ undo }` takes all of it back; 409, changing nothing, when something has changed since.
 *
 * A quarter not open yet (5.34) is a 409 `{ error, reason: 'closed', period, opensOn }` to draft and to accept.
 */
export async function GET(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const params = new URL(req.url).searchParams;
  const parsed = parsePlanFilters(params, PARAMS);
  if ("error" in parsed) return bad(parsed.error);
  const once = ["period", "seed", "swap"].find((name) => params.getAll(name).length > 1);
  if (once) return bad(`${once} is given once`);
  const period = params.get("period");
  if (period === null || !QUARTER.test(period)) return bad("period is a quarter, like 2027-Q1");
  const seed = params.get("seed") ?? "1";
  if (!/^\d{1,9}$/.test(seed)) return bad("seed is a whole number");
  const [keep, drop, draft] = ["keep", "drop", "draft"].map((name) => params.getAll(name));
  if (![keep, drop, draft].every(isIds)) return bad(`keep, drop and draft are book ids, each once, at most ${MAX_BOOKS}`);
  const out = params.get("swap");
  if ((out === null) !== (draft.length === 0)) return bad("a swap has draft, the draft's books, and swap, one of them");
  if (out !== null && (keep.length > 0 || !draft.includes(out))) return bad("swap is one of draft's books, with no keep");

  const day = today();
  const opensOn = closedUntil(period, day, (await readingSettings(userId)).planOpensWeeks);
  if (opensOn !== null) return NextResponse.json(new ClosedQuarter(period, opensOn).answer(), { status: 409 });
  const ask = { seed: Number(seed), drop, filters: parsed.filters };
  if (out === null) return fresh(await quarterDraft(userId, period, day, { ...ask, keep }));
  const swap = await quarterSwap(userId, period, day, { ...ask, draft, out });
  return swap ? fresh(swap)
    : NextResponse.json({ error: "That book can't be drafted any more.", reason: "changed" }, { status: 409 });
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { period, books } = await body(req);
  if (typeof period !== "string" || !QUARTER.test(period)) return bad("period is a quarter, like 2027-Q1");
  const places = parsePlaces(books, period);
  if (!places) return bad(`books is a list of { id, reread? }, each once, 1 to ${MAX_BOOKS}`);
  try {
    return NextResponse.json({ ok: true, undo: await placeMany(userId, places) });
  } catch (e) {
    if (e instanceof ClosedQuarter || e instanceof PlacedSince) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const undo = parseUndo((await body(req)).undo);
  if (!undo) return bad("undo is what POST answered");
  return (await undoPlaceMany(userId, undo))
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
}

function parsePlaces(raw: unknown, period: string): Place[] | undefined {
  if (!Array.isArray(raw) || raw.length === 0) return undefined;
  const places: Place[] = [];
  for (const b of raw) {
    if (!b || typeof b !== "object") return undefined;
    const { id, reread } = b as Record<string, unknown>;
    if (typeof id !== "string" || (reread !== undefined && typeof reread !== "boolean")) return undefined;
    places.push({ bookId: id, period, reread: reread === true });
  }
  return isIds(places.map((p) => p.bookId)) ? places : undefined;
}

function parseUndo(raw: unknown): PlacedMany | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const { moves, statused, promoted, unparked, readBefore } = raw as Record<string, unknown>;
  if (!Array.isArray(moves) || moves.length === 0 || moves.length > MAX_BOOKS) return undefined;
  const parsed = moves.map((m) => parsePlanMove(m, isEnd));
  if (!parsed.every((m): m is PlanMove => m !== undefined)) return undefined;
  if (!isIds(statused) || !isIds(promoted) || !isIds(readBefore) || !Array.isArray(unparked)) return undefined;
  const parked: PlacedMany["unparked"] = [];
  for (const u of unparked) {
    if (!u || typeof u !== "object") return undefined;
    const { bookId, parkedOn } = u as Record<string, unknown>;
    if (typeof bookId !== "string" || typeof parkedOn !== "string" || !isDay(parkedOn)) return undefined;
    parked.push({ bookId, parkedOn });
  }
  return isIds(parked.map((u) => u.bookId)) ? { moves: parsed, statused, promoted, unparked: parked, readBefore } : undefined;
}

const isEnd = (v: unknown): v is PlanEnd => v === "someday" || (typeof v === "string" && PLAN_PERIOD.test(v));

/** A list of book ids, none twice. */
const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.length <= MAX_BOOKS && new Set(v).size === v.length
  && v.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200);

const fresh = (answer: object) => NextResponse.json(answer, { headers: { "cache-control": "no-store" } });

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    const parsed = await req.json();
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}
