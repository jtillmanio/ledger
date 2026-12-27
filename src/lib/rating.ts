/**
 * A rating in watch and music: 0.5 to 5 in half steps (task 6.75; D-214, D-244; AR-4, D-282). Books are ranked instead
 * (D-3). NULL is no rating, which each caller allows for itself. An album's CHECK (`album_status_rating_check`) says the
 * same; a title's and a season's rating have none, so for them this is the only guard.
 */
export const RATING_MIN = 0.5;
export const RATING_MAX = 5;

export function isRating(r: unknown): r is number {
  return typeof r === "number" && Number.isFinite(r) && r >= RATING_MIN && r <= RATING_MAX && Number.isInteger(r * 2);
}

/** Every rating, lowest first, for a menu. */
export const RATINGS: readonly number[] = Array.from({ length: 10 }, (_, i) => (i + 1) / 2);
