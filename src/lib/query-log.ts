import { appendFileSync } from "node:fs";
import type { Sql } from "postgres";

/**
 * The dev-only query log (task 0.14f): with `LEDGER_QUERY_LOG` naming a file,
 * each tagged-template query on the exported `sql` (every read in
 * the `src/db/*-queries.ts` modules) appends one JSON line (when it was sent, when it
 * settled, whether it succeeded, the head of its SQL); drizzle's queries and a
 * bare `sql.unsafe` call go through `unsafe` and are not logged. And
 * `scripts/perf/server-timing.mjs` groups a page load's lines into waves. Off
 * whenever `NODE_ENV` is `production`, so no deployment ever writes it.
 */
export type QueryLogLine = { start: number; end: number; ok: boolean; sql: string };

/** The file to log to, or null when the log is off. */
export function queryLogFile(env: Record<string, string | undefined> = process.env): string | null {
  return env.NODE_ENV !== "production" && env.LEDGER_QUERY_LOG ? env.LEDGER_QUERY_LOG : null;
}

/** Epoch milliseconds with a fraction: the same clock the timing script windows its loads with. */
const now = () => performance.timeOrigin + performance.now();

const isTemplate = (v: unknown): v is TemplateStringsArray => Array.isArray(v) && "raw" in v;

type Write = (file: string, text: string) => void;

/**
 * `client` itself when `file` is null; otherwise a client whose tagged-template
 * queries are logged. A postgres.js query is lazy, sent when first awaited, so
 * the clock starts at that first `then`, and a query only ever used as a
 * fragment inside another is never awaited, never sent and never logged.
 * `sql.unsafe`, `sql(identifier)` and every other property pass through as they are.
 */
export function withQueryLog<T extends Sql<Record<string, unknown>>>(
  client: T, file: string | null, write: Write = appendFileSync,
): T {
  if (!file) return client;
  const call = client as unknown as (...args: unknown[]) => unknown;
  const logged = (first: unknown, ...rest: unknown[]) => {
    const query = call(first, ...rest);
    if (!isTemplate(first)) return query;
    const text = first.join("$").replace(/\s+/g, " ").trim().slice(0, 160);
    const pending = query as PromiseLike<unknown> & { then: PromiseLike<unknown>["then"] };
    const then = pending.then.bind(pending);
    let sent = false;
    pending.then = ((onOk, onErr) => {
      if (!sent) {
        sent = true;
        const start = now();
        // A log that can't be written (its folder gone) is dropped, never an unhandled rejection in the server.
        const log = (ok: boolean) => () => {
          try {
            write(file, JSON.stringify({ start, end: now(), ok, sql: text }) + "\n");
          } catch {
            // nothing to do: the measurement loses a line, the page doesn't
          }
        };
        then(log(true), log(false));
      }
      return then(onOk, onErr);
    }) as typeof pending.then;
    return query;
  };
  return Object.assign(logged, client) as unknown as T;
}
