/**
 * Every table `GET /api/export` returns — the exit ramp (D-17). A task that
 * creates a table adds it here in the same PR; `test/export-tables.test.ts`
 * compares these lists with the database and fails on any table missing.
 */

/** Catalog tables: exported whole. */
export const CATALOG_TABLES = [
  "tracks", "blocks", "runs", "run_tracks", "issues", "run_issues", "creators",
  "issue_credits", "prereqs", "events", "event_runs",
  "eras", "volume_rules",
  "editions", "authors", "book_series", "book_universes", "book_subseries", "books", "book_genres", "book_source_names", "releases",
  "external_lists", "shelf_books", "shelf_follows", "subseries_follows", "plan_acceptance", "quarter_keep", "quarter_planned", "plan_recipe", "book_copies", "series_reviewed",
  "calibre_syncs", "calibre_decisions", "calibre_sync_reads", "listen_queue",
  // Watch (task 8.1, TASK-182): no user_id (D-91), so exported whole.
  "titles", "seasons", "franchises", "franchise_titles", "title_status", "season_status", "watch_events",
  "people", "title_credits", "shelf_titles",
  // Where to watch (task 8.9, TASK-204): a dated snapshot and when it was taken.
  "title_providers", "title_provider_checks",
  // Saved views (task 8.3, TASK-189): a view's filters and the titles it holds by hand.
  "watch_views", "watch_view_titles",
  // Music (task 9.1, TASK-228): no user_id (D-91), so exported whole.
  "artists", "albums", "album_tracks", "artist_follows", "album_status", "album_track_status", "listen_events",
] as const;

/** Tables with a `user_id` column: exported for the signed-in user only. */
export const USER_TABLES = [
  "issue_progress", "edition_progress", "book_status", "reading_plan",
  "reading_settings", "shelves", "inbox", "read_events", "run_queue",
  "series_follows", "author_follows", "universe_follows",
] as const;

/** Deliberately left out: the export is the owner's data, not the account (D-17), nor a
 * rebuildable copy of a third-party API (D-53, D-62). */
export const NOT_EXPORTED = ["users", "metron_cache", "hardcover_cache", "musicbrainz_cache"] as const;
