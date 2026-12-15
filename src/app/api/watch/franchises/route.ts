import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_FIELD } from "@/lib/book-parse";
import { franchiseList } from "@/db/franchise-queries";
import { failureStatus } from "@/lib/tmdb";
import {
  RefusedFranchise, isText, acceptOffer, createFranchise, franchiseName, isFranchiseChange, undoFranchise,
} from "@/db/franchise-writes";

export const runtime = "nodejs";

/**
 * Franchises (task 8.5, TASK-193; F-52; data model 2.5d). Every write answers `{ ok, change }`, which
 * `{ undo: change }` here sends back to put things as they were; `/api/watch/franchises/<id>` answers the rest.
 *
 * - GET: every franchise by name, `{ franchises: [{ id, name, parentId, parentName, titles, nestable }] }`, which
 *   the title sheet's *Add to franchise…* and the page's *Part of…* read when they open (never while a page
 *   loads, task 0.9). `nestable` is whether another franchise may be nested under it (one level: a top-level
 *   franchise with no parent; a child can't be a parent).
 * - POST `{ name, parentId? }`: make a franchise by hand, nested under `parentId` when given (one level only).
 *   Answers `{ ok, id, change }`.
 * - POST `{ fromTitle }`: accept the offer an add made for that film (`POST /api/watch/titles`' `offer`): *Join*
 *   its TMDB collection's franchise, or *Create* it with every film of the collection, in release order (a film
 *   not yet in the Ledger is added `to_watch`). Answers `{ ok, franchiseId, name, joined, change }`. TMDB's
 *   failures as the add answers them: 429 with `Retry-After`, 404, 502, 503; none writes anything.
 * - POST `{ undo: change }`: put back any franchise write; 409, changing nothing, once something has moved since.
 *
 * 400 for a malformed body, a refused nesting or a film in no collection; 404 for a missing parent or title.
 */
export async function GET() {
  if (!(await apiUserId())) return unauthorized();
  const list = await franchiseList();
  return NextResponse.json({
    franchises: list.map((f) => ({
      id: f.id, name: f.name, parentId: f.parentId, parentName: f.parentName, titles: f.films + f.shows,
      nestable: f.parentId === null,
    })),
  });
}

export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => null);
  const b = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  if (!b) return bad(USAGE);
  const keys = Object.keys(b);

  try {
    if (keys.length === 1 && keys[0] === "undo") {
      if (!isFranchiseChange(b.undo)) return bad("undo is a franchise write's change");
      if (!(await undoFranchise(userId, b.undo))) {
        return NextResponse.json({ error: "Couldn't undo. Something has changed since." }, { status: 409 });
      }
      return NextResponse.json({ ok: true });
    }

    if (keys.length === 1 && keys[0] === "fromTitle") {
      if (!isText(b.fromTitle)) return bad("fromTitle is a film's id");
      const answer = await acceptOffer(userId, b.fromTitle);
      if (!answer) return notFound("no such film");
      if (answer.status !== "ok") {
        const headers = answer.status === "rate_limited" ? { "Retry-After": String(answer.retryIn) } : undefined;
        return NextResponse.json(answer, { status: failureStatus(answer), headers });
      }
      const { franchiseId, name, joined, change } = answer;
      return NextResponse.json({ ok: true, franchiseId, name, joined, change });
    }

    if (keys.includes("name") && keys.every((k) => k === "name" || k === "parentId")) {
      const name = typeof b.name === "string" ? franchiseName(b.name) : "";
      if (!isText(name)) return bad(`name is 1 to ${MAX_FIELD} characters`);
      const parentId = b.parentId ?? null;
      if (!(parentId === null || isText(parentId))) return bad("parentId is a franchise's id");
      const change = await createFranchise(name, parentId);
      if (!change || change.kind !== "create") return notFound("no such parent franchise");
      return NextResponse.json({ ok: true, id: change.franchise.id, change });
    }
  } catch (e) {
    if (e instanceof RefusedFranchise) return bad(e.message);
    throw e;
  }
  return bad(USAGE);
}

const USAGE = "the body is one of { name, parentId? }, { fromTitle } or { undo }";

function bad(error: string) {
  return NextResponse.json({ error }, { status: 400 });
}

function notFound(error: string) {
  return NextResponse.json({ error }, { status: 404 });
}
