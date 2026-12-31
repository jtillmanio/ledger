/**
 * How the browser sends a write (task 6.78, D-282): one JSON request, and what came back. No screen builds its own but
 * the ones test/send.test.ts still lists. Each keeps its own toast, undo and refresh.
 */

/** The route said no (a 4xx): its reason in words, null when it gave none, and the body, for a route that says more. */
export type Refused = { ok: false; status: number; error: string | null; body: Record<string, unknown> };
export type Answer<T> = { ok: true; body: T } | Refused;

/**
 * One write. A refusal (400, 404, 409…) comes back as `ok: false`. A server error, a dropped connection and a 2xx that
 * isn't JSON throw, so a caller's one `catch` says *couldn't*, with a Retry. What they throw is internal: never show it.
 *
 * With `signal`, an abort throws the signal's own reason (an `AbortError`), also while the answer is being read.
 * `keepalive` lets a save finish as the page closes.
 */
export async function send<T = Record<string, unknown>>(
  url: string, method: "POST" | "PATCH" | "DELETE", body: unknown, { signal, keepalive }: { signal?: AbortSignal; keepalive?: boolean } = {},
): Promise<Answer<T>> {
  const res = await fetch(url, {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal, keepalive,
  });
  if (res.status >= 500) throw new Error(`${method} ${url} ${res.status}`);
  // Read before it is parsed: a connection that drops here, or an abort, isn't a body that says nothing.
  const text = await res.text();
  if (res.ok) return { ok: true, body: JSON.parse(text) as T };
  const said = fields(text);
  return { ok: false, status: res.status, error: typeof said.error === "string" && said.error.trim() ? said.error : null, body: said };
}

/** A refusal's fields; none when its body isn't a JSON object. */
function fields(text: string): Record<string, unknown> {
  try {
    const said: unknown = JSON.parse(text);
    return typeof said === "object" && said !== null ? said as Record<string, unknown> : {};
  } catch {
    return {};
  }
}
