// Your book shelves: the list, and one shelf with its books (6.80, D-282).
import { sql } from "./index";
import type { FollowState } from "./follow-writes";
import { listOrder } from "./library-queries";
import type { Dir } from "@/lib/library-sort";
import type { ListSort } from "@/lib/list-sort";

/** One of your live book shelves, for Add books opened from it (task 1.4c), or null (a deleted one too, task 5.49). */
export async function shelfFor(userId: string, shelfId: string) {
  const [row] = await sql<{ id: string; name: string }[]>`
    SELECT id, name FROM shelves WHERE id = ${shelfId} AND user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL`;
  return row ?? null;
}

/** Your live book shelves, for *Add to*’s *Shelf…* (task 1.4c); a deleted one is left out (task 5.49). */
export async function bookShelves(userId: string) {
  return sql<{ id: string; name: string }[]>`
    SELECT id, name FROM shelves WHERE user_id = ${userId} AND kind = 'books' AND deleted_at IS NULL ORDER BY lower(name), id`;
}

/** A book a shelf names next (task 5.1). */
export type ShelfNext = { id: string; title: string; author: string | null };

/** A book shelf on the Shelves list (task 5.1): how far along it is and what is next on it. */
export type ShelfSummary = {
  id: string; name: string; description: string | null;
  /** `shelf_progress`'s counts: live books only, a DNF counted in `total` and not in `read`. */
  read: number; total: number;
  followState: FollowState | null;
  /** Its next three unread, in shelf order: live books neither read nor DNF (design § 14 → Shelves). */
  next: ShelfNext[];
};

/**
 * Your book shelves, by name (task 5.1), each with `shelf_progress`'s counts,
 * how you follow it, and its next three unread in shelf order. Derived here,
 * never stored (hard rule 2); a removed book is on no count or list (hard rule 4).
 * `sort` and `dir` are the list's *Sort* (task 5.47, D-227 (2); `listOrder`): *Name* (the default, the order
 * above), *Recently read* (the latest dated finish over its live books), *Most read* or *Fewest left*.
 */
export async function shelfList(userId: string, sort: ListSort = "name", dir: Dir = "asc"): Promise<ShelfSummary[]> {
  const order = listOrder(sort, dir, {
    read: "p.books_read", total: "p.books_listed", last: "lr.last_on",
    name: ["lower(p.name)", "p.shelf_id"], tie: "lower(p.name), p.shelf_id",
  });
  return sql<ShelfSummary[]>`
    SELECT p.shelf_id AS id, p.name, s.description, p.books_read::int AS read, p.books_listed::int AS total,
           p.follow_state AS "followState", COALESCE(n.next, '[]'::json) AS next
    FROM shelf_progress p
    JOIN shelves s ON s.id = p.shelf_id
    LEFT JOIN LATERAL (
      SELECT MAX(r.finished_on) AS last_on
      FROM shelf_books lsb
      JOIN books lb ON lb.id = lsb.book_id AND lb.deleted_at IS NULL
      JOIN book_reads r ON r.book_id = lb.id AND r.user_id = ${userId}
      WHERE ${sort === "recent"}::boolean AND lsb.shelf_id = p.shelf_id
    ) lr ON true
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object('id', x.id, 'title', x.title, 'author', x.author) ORDER BY x.ordinal, x.id) AS next
      FROM (
        SELECT b.id, b.title, a.name AS author, sb.ordinal
        FROM shelf_books sb
        JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
        LEFT JOIN authors a ON a.id = b.author_id
        LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
        WHERE sb.shelf_id = p.shelf_id AND (st.status IS NULL OR st.status NOT IN ('read', 'dnf'))
        ORDER BY sb.ordinal, b.id
        LIMIT 3
      ) x
    ) n ON true
    WHERE p.user_id = ${userId}
    ORDER BY ${sql.unsafe(order)}`;
}

/** A book on a shelf's page (task 5.1): your status for it, and why it is on this shelf. */
export type ShelfRow = {
  id: string; title: string; author: string | null; status: string | null; coverUrl: string | null;
  /** This placement's note: the same book on another shelf has its own. */
  note: string | null;
};

/** One of your book shelves (task 5.1): its counts and follow as on the list, and its live books in shelf order. */
export type ShelfDetail = Omit<ShelfSummary, "next"> & { books: ShelfRow[] };

/**
 * One of your book shelves with its live books in shelf order (task 5.1), or null when it isn't one.
 * The two reads go together, one wave (task 0.9's budget): the books read checks the shelf is yours
 * itself, so it returns nothing for one that isn't.
 */
export async function shelfDetail(userId: string, shelfId: string): Promise<ShelfDetail | null> {
  const [[shelf], rows] = await Promise.all([
    sql<Omit<ShelfDetail, "books">[]>`
      SELECT p.shelf_id AS id, p.name, s.description, p.books_read::int AS read, p.books_listed::int AS total,
             p.follow_state AS "followState"
      FROM shelf_progress p JOIN shelves s ON s.id = p.shelf_id
      WHERE p.shelf_id = ${shelfId} AND p.user_id = ${userId}`,
    sql<ShelfRow[]>`
      SELECT b.id, b.title, a.name AS author, st.status, b.cover_url AS "coverUrl", sb.note
      FROM shelf_books sb
      JOIN shelves s ON s.id = sb.shelf_id AND s.user_id = ${userId} AND s.kind = 'books' AND s.deleted_at IS NULL
      JOIN books b ON b.id = sb.book_id AND b.deleted_at IS NULL
      LEFT JOIN authors a ON a.id = b.author_id
      LEFT JOIN book_status st ON st.book_id = b.id AND st.user_id = ${userId}
      WHERE sb.shelf_id = ${shelfId}
      ORDER BY sb.ordinal, b.id`,
  ]);
  if (!shelf) return null;
  return { ...shelf, books: [...rows] };
}
