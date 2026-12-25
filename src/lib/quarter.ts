// What a year, a quarter and a plan period are (task 6.56): one text, `2027`, `2027-Q1` or `on_deck` (D-38), a year
// being 1900 to 2999, since make_date has no year 0 and no plan reaches further. Pure, for screens and routes alike.
const YEAR = String.raw`(?:19|2\d)\d\d`;
const matching = (pattern: string) => {
  const re = new RegExp(`^(?:${pattern})$`);
  return (v: unknown): v is string => typeof v === "string" && re.test(v);
};

export const isYear = matching(YEAR);
/** `2027-Q1`. */
export const isQuarter = matching(`${YEAR}-Q[1-4]`);
/** A year or a quarter, one value (task 2.3): never a month. */
export const isYearOrQuarter = matching(`${YEAR}(?:-Q[1-4])?`);
/** Where a plan row sits: a year, a quarter or On deck. */
export const isPlanPeriod = matching(`${YEAR}(?:-Q[1-4])?|on_deck`);
/** Either end of a move: a plan period or Someday, which has no row. */
export const isPlanEnd = matching(`${YEAR}(?:-Q[1-4])?|on_deck|someday`);
/** A year sent as a number. */
export const isPlanYear = (v: unknown): v is number => Number.isInteger(v) && isYear(String(v));
