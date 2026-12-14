import { NextResponse } from "next/server";
import { apiUserId, unauthorized } from "@/lib/auth";
import { MAX_FIELD } from "@/lib/book-parse";
import { MAX_ID } from "@/lib/book-add";
import {
  RefusedFranchise, franchiseName, nestFranchise, renameFranchise, writeMember, type MemberVerb,
} from "@/db/franchise-writes";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

/**
 * One franchise (task 8.5, TASK-193; F-52; data model 2.5d). Every write answers `{ ok, change }`, which
 * `POST /api/watch/franchises { undo: change }` sends back to put things as they were.
 *
 * - PATCH `{ name }`: rename it; its id stays.
 * - PATCH `{ parentId }`: nest it under another franchise, or take it out with null. One level only: a parent
 *   that has a parent, the franchise itself, or a franchise with franchises nested under it is a 400, and
 *   nothing is written.
 * - PATCH `{ titleId, add: true }`: add a film or a show, at its place in release order (by year), unplaced in
 *   story order; one already in it adds no second row.
 * - PATCH `{ titleId, remove: true }`: take it out; the rest close up.
 * - PATCH `{ titleId, release: n }`: move it to position n (1…N) in release order.
 * - PATCH `{ titleId, chronology: n | null }`: place it at n (1…M+1) in story order, or null: unplaced.
 *
 * 400 for a body that names none of these, or more than one, or a position out of range; 404 for no such
 * franchise, parent or title (a title not in the franchise, for all but an add).
 */
export async function PATCH(req: Request, { params }: Params) {
  if (!(await apiUserId())) return unauthorized();
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const ask = isId(id) ? parse(body) : undefined;
  if (!ask) return NextResponse.json({ error: USAGE }, { status: 400 });

  try {
    const change = ask.kind === "name" ? await renameFranchise(id, ask.name)
      : ask.kind === "parent" ? await nestFranchise(id, ask.parentId)
        : await writeMember(id, ask.titleId, ask.member);
    if (!change) return NextResponse.json({ error: "no such franchise, parent or title" }, { status: 404 });
    return NextResponse.json({ ok: true, change });
  } catch (e) {
    if (e instanceof RefusedFranchise) return NextResponse.json({ error: e.message }, { status: 400 });
    throw e;
  }
}

const USAGE = `the body is one of { name } (1 to ${MAX_FIELD} characters), { parentId } (a franchise's id or null), `
  + "{ titleId, add: true }, { titleId, remove: true }, { titleId, release: n } or { titleId, chronology: n | null }";

type Ask =
  | { kind: "name"; name: string }
  | { kind: "parent"; parentId: string | null }
  | { kind: "member"; titleId: string; member: MemberVerb };

const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= MAX_ID;
const isPosition = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10_000;

/** The write a body asks for, or undefined when it names none, or more than one. */
function parse(body: unknown): Ask | undefined {
  if (!body || typeof body !== "object" || Array.isArray(body)) return undefined;
  const b = body as Record<string, unknown>;
  const keys = Object.keys(b);
  if (keys.length === 1 && keys[0] === "name") {
    const name = typeof b.name === "string" ? franchiseName(b.name) : "";
    return name && name.length <= MAX_FIELD ? { kind: "name", name } : undefined;
  }
  if (keys.length === 1 && keys[0] === "parentId") {
    return b.parentId === null || isId(b.parentId) ? { kind: "parent", parentId: b.parentId } : undefined;
  }
  if (keys.length !== 2 || !keys.includes("titleId") || !isId(b.titleId)) return undefined;
  const verb = keys.find((k) => k !== "titleId");
  const titleId = b.titleId;
  if (verb === "add" && b.add === true) return { kind: "member", titleId, member: { verb: "add" } };
  if (verb === "remove" && b.remove === true) return { kind: "member", titleId, member: { verb: "remove" } };
  if (verb === "release" && isPosition(b.release)) return { kind: "member", titleId, member: { verb: "release", to: b.release } };
  if (verb === "chronology" && (b.chronology === null || isPosition(b.chronology))) {
    return { kind: "member", titleId, member: { verb: "chronology", to: b.chronology } };
  }
  return undefined;
}
