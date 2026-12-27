import { NextResponse } from "next/server";

/**
 * What a request sends as JSON, whatever it is, or undefined when it isn't JSON or is missing (task 6.77). Only for a
 * route that answers one of those apart from an empty object; every other route reads with `jsonBody`.
 */
export const jsonValue = (req: Request) => req.json().catch(() => undefined);

/**
 * The JSON object a request sends, or an empty one when it sends anything else: no JSON, `null`, a list, a number or a
 * text (task 6.16). The route's own check on its fields then answers 400, as for a field left out, with nothing written.
 */
export async function jsonBody(req: Request) {
  const body = await jsonValue(req);
  return typeof body === "object" && body !== null && !Array.isArray(body) ? body : {};
}

/** A request refused: 400 with why. */
export const bad = (error: string) => NextResponse.json({ error }, { status: 400 });
