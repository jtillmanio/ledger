import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { PLAN_PERIOD } from "@/lib/book-add";
import { quarterClose } from "@/db/queries";
import {
  CLOSE_DECISIONS, ClosedQuarter, decideLeftover, parsePlanMove, undoClose, type CloseDecision, type PlanEnd, type PlanMove,
} from "@/db/writes";

export const runtime = "nodejs";

/**
 * Closing a quarter (task 5.35, TASK-213, D-210), the review TASK-214 draws. The carry itself is not a request: the
 * books dashboard's first render on or after a quarter's first day runs it (`carryEndedQuarter`), and a book still Reading
 * in the ended quarter carries again on the next run, so the carry's undo is for the moment.
 *
 * - GET: the review (`quarterClose`), read only: `{ quarter, into, due, decide, carried }`. `decide` is the ended quarter's
 *   To read books in plan order, `carried` the books in hand the quarter you're in began with, `due` whether any is left to decide.
 * - POST `{ bookId, to }`, `to` one of `next` (the end of the quarter you're in), `on_deck` (its end), `someday` (the plan
 *   row goes, the status stays) or `park` (5.15's park): one decision on a book left in the ended quarter
 *   (`decideLeftover`). Answers `{ ok, move }` for the first three (what DELETE takes back) or `{ ok, change }` for `park`
 *   (which `DELETE /api/progress/book` takes back with `{ change }`, as every status write's). 400 for a `to` that isn't
 *   one; 404, writing nothing, when the book isn't To read and planned in the ended quarter.
 * - DELETE `{ move }` (a decision's undo) or `{ moves }` (the carry's): the books back at their old places. 409 when one
 *   has moved on since, and then nothing is changed. A book that had gone into the next quarter is no longer counted as
 *   carried on the ended quarter's record (`undoClose`, task 5.62).
 */
export async function GET() {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  return NextResponse.json(await quarterClose(userId));
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { bookId, to } = await body(req);
  if (typeof bookId !== "string" || bookId.length === 0 || bookId.length > 200) return bad("bookId is required");
  if (!(CLOSE_DECISIONS as readonly unknown[]).includes(to)) return bad(`to is one of ${CLOSE_DECISIONS.join(", ")}`);
  let decided;
  try {
    decided = await decideLeftover(userId, bookId, to as CloseDecision);
  } catch (e) {
    if (e instanceof ClosedQuarter) return NextResponse.json(e.answer(), { status: 409 });
    throw e;
  }
  return decided
    ? NextResponse.json({ ok: true, ...decided })
    : NextResponse.json({ error: `${bookId} isn't a To read book planned in the quarter that just ended` }, { status: 404 });
}

export async function DELETE(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const { move, moves } = await body(req);
  let undone: boolean;
  if (move !== undefined) {
    const parsed = parsePlanMove(move, isEnd);
    if (!parsed) return bad(MOVE);
    undone = await undoClose(userId, [parsed]);
  } else if (Array.isArray(moves) && moves.length > 0 && moves.length <= MAX_MOVES) {
    const parsed = moves.map((m) => parsePlanMove(m, isEnd));
    if (!parsed.every((m): m is PlanMove => m !== undefined)) return bad(MOVE);
    undone = await undoClose(userId, parsed);
  } else {
    return bad("send { move } (a decision's) or { moves } (the carry's)");
  }
  return undone
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
}

const MOVE = "move is what POST answered: { bookId, from, to, placed, prior: [{ period, ordinal }] }";
/** More books in hand than this at once is no reader's; it bounds what an undo may carry. */
const MAX_MOVES = 200;

const isEnd = (v: unknown): v is PlanEnd => v === "someday" || (typeof v === "string" && PLAN_PERIOD.test(v));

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
