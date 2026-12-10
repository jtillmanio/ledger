import { NextResponse } from "next/server";
import { watchPeople, type PersonMatch } from "@/db/watch-queries";
import { apiUserId, unauthorized } from "@/lib/auth";
import { PERSON_QUERY_MIN } from "@/lib/watch-filters";

export const runtime = "nodejs";

const MAX_QUERY = 80;

export type WatchPeopleAnswer = { people: PersonMatch[] };

/**
 * The watch list's person field (task 8.3, TASK-188; F-51): GET `?q=` from two characters, up to eight
 * (person, role) pairs whose name matches, each with the live titles crediting them in that role. It reads the
 * credits the add stored (a director or creator, and the cast as TMDB bills it, the top ten), so it offers
 * nobody the list can't narrow to, and asks no outside service. Inside the gate; writes nothing. A query under
 * two characters or over eighty answers no one.
 */
export async function GET(req: Request) {
  if (!(await apiUserId())) return unauthorized();
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim();
  const people = q.length >= PERSON_QUERY_MIN && q.length <= MAX_QUERY ? await watchPeople(q) : [];
  return NextResponse.json({ people } satisfies WatchPeopleAnswer);
}
