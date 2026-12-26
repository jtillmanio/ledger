import { NextResponse } from "next/server";

/**
 * The JSON object a request sends, or an empty one when it sends anything else: no JSON, `null`, a list, a number or a
 * text (task 6.16). The route's own check on its fields then answers 400, as for a field left out, with nothing written.
 */
export async function jsonBody(req: Request) {
  const body = await req.json().catch(() => null);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? body : {};
}

/** A request refused: 400 with why. */
export const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
