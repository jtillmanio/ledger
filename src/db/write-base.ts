// What the writes of every medium share (6.79, D-282): the transaction type, the book statuses, the locks that more than
// one kind of write takes, and small text helpers. It imports from no other module of writes.
import { and, eq, isNull, sql } from "drizzle-orm";
import { books, type db } from "./index";

/** Every `book_status.status` value. `unlisted` is the level below Someday (task 1.21, D-86): a
 * book you have but haven't put on your list. `listening` is Reading by ear (task 1.23, D-85).
 * `parked` is put away on purpose (task 5.15, D-105): not now, but not gone. */
export const BOOK_STATUSES = ["to_read", "reading", "listening", "read", "dnf", "unlisted", "parked"] as const;
/** What the status control may set: never `unlisted`, which an undo puts back (D-86) and the parked review's
 * *Unlisted* writes from Parked alone (`UNLISTS_FROM`, task 5.15). */
export const SETTABLE_STATUSES = ["to_read", "reading", "listening", "read", "dnf", "parked"] as const;
/** The statuses a book may be parked from (task 5.15): on your list, not finished or given up. */
export const PARKS_FROM: readonly string[] = ["to_read", "reading", "listening"];
/** The one status a book may be set Unlisted from (task 5.15, D-105): the review lets a Parked book go. */
export const UNLISTS_FROM: readonly string[] = ["parked"];
/** A read in progress (task 1.23): one state at a time, by eye or by ear. Each
 * carries the start (1.17), and switching between them keeps it. */
export const IN_PROGRESS: readonly string[] = ["reading", "listening"];

/** A status write refused by what is stored (task 1.17): thrown inside the
 * write, so the transaction rolls back and nothing is written. The route
 * answers 400 with the message. */
export class RefusedStatus extends Error {}

/**
 * A plan row's date added as an undo token carries it (task 5.38c, TASK-225): an ISO 8601 time with its zone, as
 * `toISOString` writes one. Missing from a token answered before 5.38c, or for a row that had none (a loaded one).
 */
export function isStamp(v: unknown): v is string {
  return typeof v === "string" && v.length <= 40
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/.test(v) && !Number.isNaN(Date.parse(v));
}

/** A plan row's `added_at` for its undo token: the ISO time, or nothing when the row has none (task 5.38c). */
export const stampOf = (addedAt: Date | null) => (addedAt ? { addedAt: addedAt.toISOString() } : {});

/** Serialises writes to one book's status and reading log, and checks the book
 * is live: a status for a removed book is refused, not written. */
export async function lockBook(tx: Tx, bookId: string) {
  const [live] = await tx.select({ id: books.id }).from(books)
    .where(and(eq(books.id, bookId), isNull(books.deletedAt))).for("no key update");
  return Boolean(live);
}

/** A transaction handle: what `insertIssuesIntoRun`'s `within` is given. */
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * A plan period (task 1.7, D-37, D-38): `2027-Q1`, `2027` or `on_deck`. Only
 * the database reads one (`reading_plan`'s CHECKs, `plan_period`); nothing
 * here parses it.
 */
export type Period = string;

/** A list of texts as one Postgres array. */
export const textArray = (values: string[]) => sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`;

/** One add at a time: two tabs adding the same new book would both create it. The Calibre sync takes it too. */
export async function addLock(tx: Tx) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('ledger:add-books'))`);
}

/** A shelf's name as stored and compared (task 5.1): NFKC, trimmed, its spaces collapsed. */
export function shelfName(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ");
}
