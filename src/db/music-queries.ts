import { sql } from "./index";

/*
 * Music's reads (task 9.2, TASK-231; F-55), beside music-writes.ts, as watch-queries.ts is for Watch. Raw SQL; nothing
 * here carries a user_id (D-91), and a soft-deleted artist is in nothing (hard rule 4).
 */

/** Whether any artist is followed: /music's first run is drawn when none is (frame C3). */
export async function musicFollowsAny(): Promise<boolean> {
  const [row] = await sql<{ any: boolean }[]>`
    SELECT EXISTS (
      SELECT 1 FROM artist_follows f JOIN artists a ON a.id = f.artist_id WHERE a.deleted_at IS NULL
    ) AS any`;
  return row.any;
}
