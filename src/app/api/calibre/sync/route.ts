import { gunzipSync } from "node:zlib";
import { NextResponse } from "next/server";
import { parseSyncPayload, syncCalibre } from "@/db/calibre-sync";
import { apiUserId, unauthorized } from "@/lib/auth";

export const runtime = "nodejs";
// A run looks up to MAX_LOOKUPS new books on Hardcover, about a second each, and the first run against
// a freshly loaded library updates every book (the books cutover, 1.26): the backfill route's 300.
export const maxDuration = 300;

/** What a gzipped body may unpack to: eight times the 8 MB a 4,500-book library sends, a bomb refused. */
const MAX_UNPACKED = 64 * 1024 * 1024;

/**
 * The body as JSON, plain or gzipped (`content-encoding: gzip`): Vercel takes at most 4.5 MB, and a
 * library's summaries pass that (8.1 MB at the books cutover; 2.5 MB gzipped). Any other encoding, a body
 * that isn't gzip, or one that unpacks past `MAX_UNPACKED`, is null: a 400.
 */
async function bodyOf(req: Request): Promise<unknown> {
  const encoding = (req.headers.get("content-encoding") ?? "").trim().toLowerCase();
  if (encoding === "" || encoding === "identity") return req.json().catch(() => null);
  if (encoding !== "gzip") return null;
  try {
    const text = gunzipSync(Buffer.from(await req.arrayBuffer()), { maxOutputLength: MAX_UNPACKED }).toString("utf8");
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/**
 * The Calibre sync (task 4.4, D-133): `npm run calibre:sync` (TASK-082),
 * signed in with the passcode like a browser, posts
 * `{ records, calibreIds, missingColumns }` (`src/db/calibre-sync.ts`,
 * `SyncPayload`), gzipped (`bodyOf`). Calibre's changes are applied in one transaction and logged
 * as one `calibre_syncs` row; the answer is `{ id, ranAt, holdings, report }`:
 * what the Ledger holds for each Calibre book, and in `report.out` what differs
 * from Calibre's, for the command to write. Inside the passcode gate
 * (`src/proxy.ts`); 401 without a session and 400 for a malformed body, both
 * writing nothing.
 */
export async function POST(req: Request) {
  const userId = await apiUserId();
  if (!userId) return unauthorized();
  const body = await bodyOf(req);
  const payload = parseSyncPayload(body);
  if ("error" in payload) return NextResponse.json({ error: payload.error }, { status: 400 });
  return NextResponse.json(await syncCalibre(userId, payload));
}
