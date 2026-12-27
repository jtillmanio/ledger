/**
 * The watch catalog's write (task 8.1, F-51; data model 2.5b, 2.5c, 2.12, 2.20; D-213): one TMDB
 * answer, parsed by `src/lib/tmdb.ts`, becomes its `titles` row, its `seasons`, its `people` and
 * its `title_credits`, in one transaction. Keyed on `(tmdb_id, kind)`, so reading a title again
 * updates it rather than adding a second (8.2's add relies on this), and a person credited on two
 * titles is one row.
 *
 * Catalog only: it writes no `title_status` or `season_status` row (the add's, TASK-184) and never
 * deletes a season, so a re-read (8.9's refresh) keeps every season's status even when TMDB drops
 * the season. `added_at` and `deleted_at` are left as they are; a title's credits are replaced
 * by the answer's, since they are TMDB's facts, not the owner's.
 */
import { eq, inArray, sql } from "drizzle-orm";
import type { TmdbTitle } from "@/lib/tmdb";
import { db, people, seasons, titleCredits, titles } from "./index";
import type { Tx } from "./write-base";

/** Write one parsed title and everything it credits, in its own transaction; returns the title's id. */
export async function saveTitle(t: TmdbTitle): Promise<string> {
  return db.transaction((tx) => writeTitle(tx, t));
}

/**
 * `saveTitle` inside a transaction the caller holds, so an add (8.2, TASK-184) writes the catalog,
 * the status chosen and the note it came from as one.
 */
export async function writeTitle(tx: Tx, { title, seasons: seasonRows, credits }: TmdbTitle): Promise<string> {
  const fields = {
    name: title.name, overview: title.overview ?? null, releaseYear: title.releaseYear ?? null,
    runtime: title.runtime ?? null, tmdbStatus: title.tmdbStatus ?? null, genres: title.genres ?? null,
    networks: title.networks ?? null, studios: title.studios ?? null, posterPath: title.posterPath ?? null,
    backdropPath: title.backdropPath ?? null, imdbId: title.imdbId ?? null,
    tmdbCollectionId: title.tmdbCollectionId ?? null,
  };
  const [{ id }] = await tx.insert(titles)
    .values({ id: title.id, tmdbId: title.tmdbId, kind: title.kind, ...fields, fetchedAt: sql`now()` })
    .onConflictDoUpdate({ target: [titles.tmdbId, titles.kind], set: { ...fields, fetchedAt: sql`now()` } })
    .returning({ id: titles.id });

  if (seasonRows.length) {
    await tx.insert(seasons)
      .values(seasonRows.map((s) => ({ ...s, id: `${id}-s${s.seasonNumber}`, titleId: id })))
      .onConflictDoUpdate({
        target: [seasons.titleId, seasons.seasonNumber],
        set: {
          name: sql`excluded.name`, episodeCount: sql`excluded.episode_count`, airYear: sql`excluded.air_year`,
          overview: sql`excluded.overview`, posterPath: sql`excluded.poster_path`,
        },
      });
  }

  await tx.delete(titleCredits).where(eq(titleCredits.titleId, id));
  if (credits.length) {
    const persons = await upsertPeople(tx, credits);
    const ids = new Map((await tx.select({ id: people.id, tmdbId: people.tmdbId }).from(people)
      .where(inArray(people.tmdbId, persons))).map((p) => [p.tmdbId, p.id]));
    await tx.insert(titleCredits).values(credits.map((c) => ({
      titleId: id, personId: ids.get(c.tmdbId)!, role: c.role, ordinal: c.ordinal,
    })));
  }
  return id;
}

/**
 * Upsert the people these credits name, in one statement, in tmdb_id order, so two writes sharing people lock
 * their rows in one order and never deadlock. A write of several titles in one transaction (a collection's
 * *Create*, task 8.5) calls it once with every title's credits before writing any of them, so each title's own
 * upsert then touches only rows it already holds. Answers the people's tmdb ids.
 */
export async function upsertPeople(tx: Tx, credits: TmdbTitle["credits"]): Promise<number[]> {
  const persons = [...new Map(credits.map((c) => [c.tmdbId, c.name])).entries()].sort(([x], [y]) => x - y);
  if (persons.length === 0) return [];
  await tx.insert(people)
    .values(persons.map(([tmdbId, name]) => ({ id: `person-${tmdbId}`, tmdbId, name })))
    .onConflictDoUpdate({ target: people.tmdbId, set: { name: sql`excluded.name` } });
  return persons.map(([tmdbId]) => tmdbId);
}
