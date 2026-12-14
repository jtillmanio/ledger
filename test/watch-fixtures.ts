// Watch fixtures for the TEST database (task 8.7, TASK-195): titles, seasons and their status rows written
// straight in, as the add flow and the status writes would leave them. Shared by test/watch-dashboard.test.ts
// and test/e2e/watch-dashboard.spec.ts, whose Position test seeds `seedStarWars` (the Check's *7 of 14*) for
// itself and removes it after (TASK-197): a global seed would change every watch spec's first run and Up next.
// testSql() is on TEST_DATABASE_URL only (R3-02).
import type { testSql } from "./db";

type Sql = ReturnType<typeof testSql>;

/** The Eastern day `n` days before `day` (both `YYYY-MM-DD`). */
export function daysBefore(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

type TitleOpts = {
  name?: string;
  /** When it was added, a day: Up next reads it oldest first (D-179, D-213 (2)). */
  added?: string;
  genres?: string[];
  year?: number;
  deleted?: boolean;
};

const tmdbId = (id: string) => Number(id.replace(/\D/g, ""));

/** A film, with its own status row when `status` is given (none reads as `to_watch`). Each `watched` day
 * appends a watch_events row, in order, each a rewatch of the one before. */
export async function film(sql: Sql, id: string, opts: TitleOpts & { status?: string; watched?: (string | null)[] } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, genres, release_year, runtime, added_at, deleted_at)
    VALUES (${id}, ${tmdbId(id)}, 'movie', ${opts.name ?? id}, ${opts.genres ?? null}, ${opts.year ?? null}, 120,
            ${opts.added ? `${opts.added}T12:00:00Z` : sql`now()`}, ${opts.deleted ? sql`now()` : null})`;
  if (opts.status) {
    const first = opts.status === "watched" ? (opts.watched?.[0] ?? null) : null;
    await sql`INSERT INTO title_status (title_id, kind, status, watched_on) VALUES (${id}, 'movie', ${opts.status}, ${first})`;
  }
  let previous: number | null = null;
  for (const on of opts.watched ?? []) {
    const [row]: { id: number }[] = await sql`INSERT INTO watch_events (title_id, watched_on, rewatch_of)
      VALUES (${id}, ${on}, ${previous}) RETURNING id`;
    previous = row.id;
  }
}

/** A show with seasons 1…n, each of eight episodes. `dropped` writes the show's own row. */
export async function show(sql: Sql, id: string, seasons: number,
  opts: TitleOpts & { tmdbStatus?: string; network?: string; dropped?: boolean } = {}) {
  await sql`INSERT INTO titles (id, tmdb_id, kind, name, genres, release_year, tmdb_status, networks, added_at, deleted_at)
    VALUES (${id}, ${tmdbId(id)}, 'tv', ${opts.name ?? id}, ${opts.genres ?? null}, ${opts.year ?? null},
            ${opts.tmdbStatus ?? "Ended"}, ${opts.network ? [opts.network] : null},
            ${opts.added ? `${opts.added}T12:00:00Z` : sql`now()`}, ${opts.deleted ? sql`now()` : null})`;
  for (let n = 1; n <= seasons; n++) {
    await sql`INSERT INTO seasons (id, title_id, season_number, episode_count, air_year)
      VALUES (${`${id}-s${n}`}, ${id}, ${n}, 8, ${opts.year ? opts.year + n - 1 : null})`;
  }
  if (opts.dropped) await sql`INSERT INTO title_status (title_id, kind, status) VALUES (${id}, 'tv', 'dropped')`;
}

/** A season's status row, as saveWatchStatus leaves it: `watching` from `started`, or `watched` on `watched`
 * with its watch_events row (pass `event: false` for a watch the log never had). */
export async function season(sql: Sql, showId: string, n: number, status: "watching" | "watched",
  opts: { started?: string | null; watched?: string | null; event?: boolean } = {}) {
  const id = `${showId}-s${n}`;
  await sql`INSERT INTO season_status (season_id, status, started_on, watched_on)
    VALUES (${id}, ${status}, ${opts.started ?? null}, ${status === "watched" ? (opts.watched ?? null) : null})`;
  if (status === "watched" && opts.event !== false) {
    await sql`INSERT INTO watch_events (season_id, watched_on) VALUES (${id}, ${opts.watched ?? null})`;
  }
}

/** The seeded franchise the Check names: 14 titles in release order, 7 watched (six films, and The
 * Mandalorian caught up on every season out), with Andor mid-show (season 1 watched, season 2 started three
 * days before `day`), so it is in Now and Position marks it. A fixture, not the mockup's data. */
export const STAR_WARS = { id: "star-wars", name: "Star Wars", total: 14, watched: 7, andor: "tv-9013" } as const;

export async function seedStarWars(sql: Sql, day: string) {
  const titles: { id: string; name: string; year: number; seasons?: number; watched?: boolean }[] = [
    { id: "movie-9001", name: "A New Hope", year: 1977, watched: true },
    { id: "movie-9002", name: "The Empire Strikes Back", year: 1980, watched: true },
    { id: "movie-9003", name: "Return of the Jedi", year: 1983, watched: true },
    { id: "movie-9004", name: "The Phantom Menace", year: 1999, watched: true },
    { id: "movie-9005", name: "Attack of the Clones", year: 2002, watched: true },
    { id: "movie-9006", name: "Revenge of the Sith", year: 2005, watched: true },
    { id: "movie-9007", name: "The Force Awakens", year: 2015 },
    { id: "movie-9008", name: "Rogue One", year: 2016 },
    { id: "movie-9009", name: "The Last Jedi", year: 2017 },
    { id: "movie-9010", name: "Solo", year: 2018 },
    { id: "tv-9011", name: "The Mandalorian", year: 2019, seasons: 3, watched: true },
    { id: "movie-9012", name: "The Rise of Skywalker", year: 2019 },
    { id: STAR_WARS.andor, name: "Andor", year: 2022, seasons: 2 },
    { id: "tv-9014", name: "Ahsoka", year: 2023, seasons: 1 },
  ];
  await sql`INSERT INTO franchises (id, name, hue) VALUES (${STAR_WARS.id}, ${STAR_WARS.name}, 3)`;
  const genres = ["Science Fiction", "Adventure"];
  for (const [i, t] of titles.entries()) {
    const added = daysBefore(day, 400 - i);
    if (t.seasons) {
      await show(sql, t.id, t.seasons, { name: t.name, year: t.year, genres, added, network: "Disney+",
        tmdbStatus: t.id === "tv-9011" ? "Returning Series" : "Ended" });
      if (t.watched) for (let n = 1; n <= t.seasons; n++) await season(sql, t.id, n, "watched", { watched: daysBefore(day, 200 - n) });
    } else {
      await film(sql, t.id, { name: t.name, year: t.year, genres, added,
        ...(t.watched ? { status: "watched", watched: [daysBefore(day, 300 - i)] } : { status: "to_watch" }) });
    }
    await sql`INSERT INTO franchise_titles (franchise_id, title_id, release_ordinal) VALUES (${STAR_WARS.id}, ${t.id}, ${i + 1})`;
  }
  await season(sql, STAR_WARS.andor, 1, "watched", { watched: daysBefore(day, 10) });
  await season(sql, STAR_WARS.andor, 2, "watching", { started: daysBefore(day, 3) });
}
