/**
 * The largest whole number a Postgres `integer` holds, and the check for a row id (task 6.75, D-282). A number past it
 * is a database error, a 500, so a request's is checked first and answered 400. A check that differs (0 allowed, text
 * read as a number) keeps its own rule and uses `INT_MAX`; `test/shared-rules.test.ts` fails on a second copy.
 */
export const INT_MAX = 2_147_483_647;

/** A serial id, or a position or a rank, which start at 1 too: a whole number from 1 to `INT_MAX`. */
export function isRowId(v: unknown): v is number {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= INT_MAX;
}
