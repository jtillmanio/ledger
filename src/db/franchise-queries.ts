import { sql } from "./index";

/*
 * What the franchise pages read (task 8.5, TASK-194; F-52; data model 2.5d): the page of one franchise
 * (`/watch/franchise/[id]`) and the index (`/watch/franchises`). Raw SQL over the franchise tables and the two
 * progress views, as watch-queries.ts is for the rest of watch; the writes are franchise-writes.ts. Nothing here
 * carries a user_id (D-91), nothing derived is stored (hard rule 2: every count is read here or in a view), and a
 * removed title is in nothing (hard rule 4): `franchise_titles` keeps the row of a title removed since, so each
 * read joins `titles` on `deleted_at IS NULL`, as `franchise_progress` does.
 */

/** One title of a franchise, as the list row reads its status, with its place in both orders. */
export type FranchiseTitle = {
  /** The franchise that holds this row: a child's titles carry the child's id, which a reorder names. */
  franchiseId: string;
  id: string;
  kind: "movie" | "tv";
  name: string;
  year: number | null;
  /** TMDB's poster path (`/abc.jpg`); the page joins it to the image base, which the client may not import. */
  poster: string | null;
  /** A film's `title_status` (`to_watch` with none) or a show's `show_progress` state (2.20). */
  status: string;
  /** A show's seasons watched and seasons in all (`show_progress`), NULL on a film. */
  seasons: { watched: number; total: number } | null;
  /** `release_ordinal`: 1…N in the franchise holding the row. */
  release: number;
  /** `chronology_ordinal`: 1…M over the titles placed, NULL: unplaced in chronology. */
  chronology: number | null;
};

/** A franchise nested under another: one level (2.5d), drawn as a named group. */
export type FranchiseChild = {
  id: string;
  name: string;
  /** `franchise_progress`: its own live titles, and those watched. */
  watched: number;
  total: number;
  titles: FranchiseTitle[];
};

export type FranchiseDetail = {
  id: string;
  name: string;
  /** `franchises.hue` (1–8), NULL falling back to `franchiseHue`'s hash of the id. */
  hue: number | null;
  parent: { id: string; name: string } | null;
  /** It is a TMDB collection's franchise (`tmdb_collection_id` set), not one made by hand. */
  fromTmdb: boolean;
  /** `franchise_tree_progress`: its titles and its children's, each once. */
  watched: number;
  total: number;
  /** Of those titles, how many are films and how many are shows. */
  films: number;
  shows: number;
  /** Its own titles in release order, and its children, each with theirs. */
  own: FranchiseTitle[];
  children: FranchiseChild[];
};

type Head = {
  id: string; name: string; hue: number | null; from_tmdb: boolean;
  parent_id: string | null; parent_name: string | null; watched: number; total: number;
  children: { id: string; name: string; watched: number; total: number }[];
};

type TitleRow = {
  franchise_id: string; release: number; chronology: number | null; id: string; kind: "movie" | "tv";
  name: string; year: number | null; poster: string | null; status: string;
  watched_seasons: number | null; total_seasons: number | null;
};

/**
 * One franchise and what it holds (task 8.5, TASK-194; frames B28 and B29): its own titles and its children's in
 * release order, each with its story-order ordinal, so the page reorders them in the browser; the combined
 * progress from `franchise_tree_progress`, and each child's own from `franchise_progress`. Two statements, one
 * wave. Null when there is no such franchise.
 */
export async function franchiseDetail(id: string): Promise<FranchiseDetail | null> {
  const [[head], rows] = await Promise.all([
    sql<Head[]>`
      SELECT f.id, f.name, f.hue, f.tmdb_collection_id IS NOT NULL AS from_tmdb,
             p.id AS parent_id, p.name AS parent_name,
             tp.watched_titles AS watched, tp.total_titles AS total,
             COALESCE((SELECT json_agg(json_build_object(
                                 'id', c.id, 'name', c.name, 'watched', cp.watched_titles, 'total', cp.total_titles)
                               ORDER BY lower(c.name), c.id)
                       FROM franchises c JOIN franchise_progress cp ON cp.franchise_id = c.id
                       WHERE c.parent_id = f.id), '[]'::json) AS children
      FROM franchises f
      LEFT JOIN franchises p ON p.id = f.parent_id
      JOIN franchise_tree_progress tp ON tp.franchise_id = f.id
      WHERE f.id = ${id}`,
    sql<TitleRow[]>`
      SELECT ft.franchise_id, ft.release_ordinal AS release, ft.chronology_ordinal AS chronology,
             t.id, t.kind, t.name, t.release_year AS year, t.poster_path AS poster,
             CASE WHEN t.kind = 'tv' THEN COALESCE(sp.state, 'to_watch') ELSE COALESCE(ts.status, 'to_watch') END AS status,
             sp.watched_seasons, sp.total_seasons
      FROM franchise_titles ft
      JOIN franchises f ON f.id = ft.franchise_id AND (f.id = ${id} OR f.parent_id = ${id})
      JOIN titles t ON t.id = ft.title_id AND t.deleted_at IS NULL
      LEFT JOIN title_status ts  ON ts.title_id = t.id
      LEFT JOIN show_progress sp ON sp.title_id = t.id
      ORDER BY ft.franchise_id, ft.release_ordinal, t.id`,
  ]);
  if (!head) return null;

  const titles = rows.map((r): FranchiseTitle => ({
    franchiseId: r.franchise_id, id: r.id, kind: r.kind, name: r.name, year: r.year, poster: r.poster,
    status: r.status, release: r.release, chronology: r.chronology,
    seasons: r.kind === "tv" && r.total_seasons !== null ? { watched: r.watched_seasons ?? 0, total: r.total_seasons } : null,
  }));
  // A title two of these franchises hold is one title in the counts, as the view counts it.
  const distinct = new Map(titles.map((t) => [t.id, t.kind]));
  const kinds = [...distinct.values()];
  return {
    id: head.id, name: head.name, hue: head.hue, fromTmdb: head.from_tmdb,
    parent: head.parent_id && head.parent_name ? { id: head.parent_id, name: head.parent_name } : null,
    watched: head.watched, total: head.total,
    films: kinds.filter((k) => k === "movie").length, shows: kinds.filter((k) => k === "tv").length,
    own: titles.filter((t) => t.franchiseId === head.id),
    children: head.children.map((c) => ({ ...c, titles: titles.filter((t) => t.franchiseId === c.id) })),
  };
}

/** A franchise on the index and in the picker. */
export type FranchiseSummary = {
  id: string;
  name: string;
  hue: number | null;
  parentId: string | null;
  parentName: string | null;
  fromTmdb: boolean;
  /** How many franchises are nested under it. */
  series: number;
  films: number;
  shows: number;
  /** `franchise_tree_progress`. */
  watched: number;
  total: number;
};

type SummaryRow = {
  id: string; name: string; hue: number | null; parent_id: string | null; parent_name: string | null;
  from_tmdb: boolean; series: number; films: number; shows: number; watched: number; total: number;
};

/**
 * Every franchise by name (task 8.5, TASK-194): the index draws the top-level ones (`parentId` NULL), the picker
 * lists them all. The counts are read here on every call (hard rule 2), one statement.
 */
export async function franchiseList(): Promise<FranchiseSummary[]> {
  const rows = await sql<SummaryRow[]>`
    SELECT f.id, f.name, f.hue, f.parent_id, p.name AS parent_name, f.tmdb_collection_id IS NOT NULL AS from_tmdb,
           (SELECT count(*)::int FROM franchises c WHERE c.parent_id = f.id) AS series,
           x.films, x.shows, tp.watched_titles AS watched, tp.total_titles AS total
    FROM franchises f
    LEFT JOIN franchises p ON p.id = f.parent_id
    JOIN franchise_tree_progress tp ON tp.franchise_id = f.id
    CROSS JOIN LATERAL (
      SELECT (count(*) FILTER (WHERE t.kind = 'movie'))::int AS films, (count(*) FILTER (WHERE t.kind = 'tv'))::int AS shows
      FROM (SELECT DISTINCT ft.title_id
            FROM franchise_titles ft JOIN franchises m ON m.id = ft.franchise_id
            WHERE m.id = f.id OR m.parent_id = f.id) h
      JOIN titles t ON t.id = h.title_id AND t.deleted_at IS NULL
    ) x
    ORDER BY lower(f.name), f.id`;
  return rows.map((r) => ({
    id: r.id, name: r.name, hue: r.hue, parentId: r.parent_id, parentName: r.parent_name, fromTmdb: r.from_tmdb,
    series: r.series, films: r.films, shows: r.shows, watched: r.watched, total: r.total,
  }));
}
