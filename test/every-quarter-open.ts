// Every quarter open, for the tests about something else that plan in quarters years ahead (task 5.34,
// TASK-209, D-210). Since 5.34 a write into a quarter that isn't open yet is refused; a test that plans
// 2027-Q3 to prove, say, a parked book leaves its quarter isn't about that rule, so it opens every
// quarter with one line, as the files mock `today` for the same reason:
//
//   vi.mock("@/lib/plan-open", () => import("./every-quarter-open"));
//
// The rule itself, and the writes that keep to it, are test/plan-open.test.ts and
// test/plan-closed-writes.test.ts, which never load this file.
export * from "../src/lib/plan-open";

/** Every period takes books: the rule is off for the file that mocks it. */
export const isQuarterOpen = (): boolean => true;

/** And no screen draws a quarter closed (TASK-211). */
export const closedUntil = (): string | null => null;
