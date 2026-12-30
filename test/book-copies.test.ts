// Task 5.53, part 2 of 4 (TASK-279, F-73, F-58, D-249, D-255) against the TEST database: a book can hold
// several copies of one format, each with a name or none (book_copies), added, renamed and removed through
// /api/books/owned, each write answering a `change` its undo sends back. Everything that asks what you own
// (the Library's Owned filter and line, the book sheet, a paste's review, the sync's #owned) counts `own`
// copies alone and answers once per format. A read keeps itself when the copy it names goes, and gets it back
// with the delete's Undo. The toggle is test/owned-copies.test.ts; the migration is
// test/book-copies-migration.test.ts; the finish that names a copy is TASK-281's.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";
import type { SyncResult } from "../src/db/calibre-sync";
import type { AddedEntry } from "../src/db/book-add-writes";
import type { CopyChange } from "../src/db/book-copy-writes";
import { testSql, truncateAll } from "./db";

const USER = "test-user";
const session = { user: USER as string | null };

vi.mock("@/lib/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/lib/auth")>()),
  apiUserId: async () => session.user,
}));

const sql = testSql();
let q: typeof import("../src/db/book-add-queries")
  & typeof import("../src/db/book-detail-queries")
  & typeof import("../src/db/library-queries");
let w: typeof import("../src/db/book-add-undo");
let owned: typeof import("../src/app/api/books/owned/route");
let bulk: typeof import("../src/app/api/books/bulk/route");
let single: typeof import("../src/app/api/books/route");
let calibre: typeof import("../src/app/api/calibre/sync/route");
let appSql: { end: () => Promise<void> };

beforeAll(async () => {
  // src/db reads DATABASE_URL at import time: point it at the TEST database first.
  process.env.DATABASE_URL = requireTestUrl();
  q = {
    ...(await import("../src/db/book-add-queries")),
    ...(await import("../src/db/book-detail-queries")),
    ...(await import("../src/db/library-queries")),
  };
  w = await import("../src/db/book-add-undo");
  owned = await import("../src/app/api/books/owned/route");
  bulk = await import("../src/app/api/books/bulk/route");
  single = await import("../src/app/api/books/route");
  calibre = await import("../src/app/api/calibre/sync/route");
  appSql = (await import("../src/db")).sql;
});

const HP = "the-sorcerers-stone";

beforeEach(async () => {
  session.user = USER;
  delete process.env.HARDCOVER_API_TOKEN;
  await truncateAll(sql);
  await sql`INSERT INTO users (id, name) VALUES (${USER}, 'Test')`;
  await sql`INSERT INTO authors (id, name) VALUES ('jkr', 'J. K. Rowling')`;
  await sql`INSERT INTO books (id, title, author_id, calibre_id) VALUES
    (${HP}, 'The Sorcerer''s Stone', 'jkr', 7), ('other', 'Other', 'jkr', NULL)`;
  await sql`INSERT INTO books (id, title, author_id, deleted_at) VALUES ('gone', 'Gone', 'jkr', now())`;
});

afterAll(async () => {
  await appSql.end();
  await sql.end();
});

type Answer = { status: number; body: { ok?: boolean; prior?: boolean; change?: CopyChange; error?: string; name?: string | null } };

async function call(method: "POST" | "PATCH", body: unknown): Promise<Answer> {
  const res = await owned[method](new Request("http://ledger.test/api/books/owned", {
    method, headers: { "content-type": "application/json" }, body: JSON.stringify(body),
  }));
  return { status: res.status, body: await res.json() };
}
const add = (bookId: string, format: string, name: unknown) => call("POST", { bookId, format, name });
const rename = (copyId: number, name: unknown) => call("PATCH", { copyId, name });
const remove = (copyId: number) => call("PATCH", { copyId, remove: true });
const undo = (change: unknown) => call("PATCH", { undo: change });

type Row = { id: number; book_id: string; format: string; name: string | null; state: string };
/** Every copy there is, whole, so a refusal can be shown to have changed nothing. */
const rows = async () => [...await sql<Row[]>`SELECT * FROM book_copies ORDER BY id`];
const named = async () => (await rows()).map((r) => `${r.book_id}:${r.format}:${r.name ?? "-"}`);

async function added(bookId: string, format: string, name: string | null): Promise<number> {
  const { status, body } = await add(bookId, format, name);
  expect(status).toBe(200);
  if (body.change?.kind !== "add") throw new Error("an add answers its change");
  return body.change.copy.id;
}

/** A listen of the book that names a copy, as TASK-281's finish will write one. */
async function listen(copyId: number | null, bookId = HP): Promise<number> {
  const [r] = await sql`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format, copy_id)
    VALUES (${USER}, ${bookId}, '2026-11-02', 'exact', 'audio', ${copyId}) RETURNING id`;
  return r.id;
}
const reads = async () => [...await sql`SELECT id, finished_on::text, format, copy_id FROM read_events ORDER BY id`];

describe("two copies of one format (AC-1)", () => {
  it("keeps Jim Dale and Full cast side by side, and refuses a second full cast, naming the copy that has it", async () => {
    await added(HP, "audio", "Jim Dale");
    await added(HP, "audio", "Full cast");
    expect(await named()).toEqual([`${HP}:audio:Jim Dale`, `${HP}:audio:Full cast`]);

    const before = await rows();
    const again = await add(HP, "audio", "full cast");
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "You already have an audiobook called Full cast.", name: "Full cast" });
    expect(await rows()).toEqual(before);
  });

  it("the Library's Audiobook filter lists the book once, its line says Audiobook once, and so does its sheet", async () => {
    await added(HP, "audio", "Jim Dale");
    await added(HP, "audio", "Full cast");
    await added(HP, "physical", null);
    const listed = await q.listBooks(USER, { owned: "audio" });
    expect(listed.map((b) => b.id)).toEqual([HP]);
    expect(listed[0].owned).toEqual(["physical", "audio", "ebook"]);
    expect((await q.bookDetail(USER, HP))!.owned).toEqual(["physical", "audio", "ebook"]);
  });

  // TASK-280: what the sheet lists, and what tells the Library's row menu a toggle can't say which.
  it("the sheet lists each copy you own, paper first and then as they were added, and the Library counts them", async () => {
    const dale = await added(HP, "audio", "Jim Dale");
    const full = await added(HP, "audio", "Full cast");
    const paper = await added(HP, "physical", null);
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES (${HP}, 'physical', 'Folio Society', 'want')`;
    expect((await q.bookDetail(USER, HP))!.copies).toEqual([
      { id: paper, format: "physical", name: null },
      { id: dale, format: "audio", name: "Jim Dale" },
      { id: full, format: "audio", name: "Full cast" },
    ]);
    expect((await q.bookDetail(USER, "other"))!.copies).toEqual([]);
    const listed = await q.listBooks(USER, {});
    expect(Object.fromEntries(listed.map((b) => [b.id, b.copies]))).toEqual({
      [HP]: { physical: 1, audio: 2 }, other: { physical: 0, audio: 0 },
    });
  });

  it("the sync's #owned names audio once", async () => {
    await added(HP, "audio", "Jim Dale");
    await added(HP, "audio", "Full cast");
    expect((await sync()).holdings.find((h) => h.calibreId === 7)!.owned).toEqual(["audio"]);
  });

  it("a paste's review answers audio once", async () => {
    await added(HP, "audio", "Jim Dale");
    await added(HP, "audio", "Full cast");
    const [exact, near] = await q.bookMatches(USER, [
      { title: "The Sorcerer's Stone", author: "J. K. Rowling" }, { title: "The Sorcerers Stone", author: "Somebody" }]);
    expect(exact.match!.owned).toEqual(["audio"]);
    expect(near.near!.owned).toEqual(["audio"]);
  });
});

async function sync(): Promise<SyncResult> {
  const res = await calibre.POST(new Request("http://ledger.test/api/calibre/sync", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      records: [{ calibreId: 7, title: "The Sorcerer's Stone", authors: ["J. K. Rowling"], owned: null }],
      calibreIds: [7], missingColumns: [],
    }),
  }));
  expect(res.status).toBe(200);
  return await res.json() as SyncResult;
}

describe("adding a copy", () => {
  it("stores the name as a shelf's is, and an empty one as no name", async () => {
    await added(HP, "audio", "  Full \t cast ");
    await added(HP, "physical", "   ");
    expect(await named()).toEqual([`${HP}:audio:Full cast`, `${HP}:physical:-`]);
  });

  it("lets an unnamed copy sit beside a named one, but not a second unnamed one (AC-3)", async () => {
    await added(HP, "audio", "Full cast");
    await added(HP, "audio", null);
    const again = await add(HP, "audio", null);
    expect(again.status).toBe(409);
    expect(again.body).toEqual({ error: "You already have an audiobook with no name.", name: null });
    expect(await named()).toEqual([`${HP}:audio:Full cast`, `${HP}:audio:-`]);
  });

  it("the same name is free in the other format and on another book", async () => {
    await added(HP, "audio", "Folio Society");
    await added(HP, "physical", "Folio Society");
    await added("other", "audio", "Folio Society");
    expect(await rows()).toHaveLength(3);
  });

  it("its undo takes back that copy alone", async () => {
    await added(HP, "audio", null);
    const { body } = await add(HP, "audio", "Full cast");
    expect((await undo(body.change)).status).toBe(200);
    expect(await named()).toEqual([`${HP}:audio:-`]);
    expect((await undo(body.change)).status).toBe(409);
  });

  it.each(["renamed", "named by a listen"])("its undo is refused, changing nothing, once the copy is %s", async (since) => {
    const { body } = await add(HP, "audio", "Full cast");
    if (body.change?.kind !== "add") throw new Error("an add answers its change");
    if (since === "renamed") await rename(body.change.copy.id, "Stephen Fry");
    else await listen(body.change.copy.id);
    const before = { copies: await rows(), reads: await reads() };
    expect((await undo(body.change)).status).toBe(409);
    expect({ copies: await rows(), reads: await reads() }).toEqual(before);
  });
});

describe("renaming a copy (AC-3)", () => {
  it("refuses a name another copy of the format has, case aside, naming it and changing nothing", async () => {
    await added(HP, "audio", "Jim Dale");
    const full = await added(HP, "audio", "Full cast");
    const before = await rows();
    const res = await rename(full, "jim dale");
    expect(res.status).toBe(409);
    expect(res.body).toEqual({ error: "You already have an audiobook called Jim Dale.", name: "Jim Dale" });
    expect(await rows()).toEqual(before);
  });

  it("names an unnamed copy, keeps its id, and the undo takes the name off again", async () => {
    const id = await added(HP, "audio", null);
    const res = await rename(id, "Jim Dale");
    expect(res.body).toEqual({ ok: true, change: { kind: "rename", copyId: id, prior: null, name: "Jim Dale" } });
    expect((await rows()).map((r) => [r.id, r.name])).toEqual([[id, "Jim Dale"]]);
    expect((await undo(res.body.change)).status).toBe(200);
    expect((await rows()).map((r) => [r.id, r.name])).toEqual([[id, null]]);
  });

  it("may recase its own name, and may lose it", async () => {
    const id = await added(HP, "audio", "full cast");
    expect((await rename(id, "Full Cast")).status).toBe(200);
    expect(await named()).toEqual([`${HP}:audio:Full Cast`]);
    expect((await rename(id, null)).status).toBe(200);
    expect(await named()).toEqual([`${HP}:audio:-`]);
  });

  it("its undo is refused, changing nothing, once the copy is renamed again or the old name is taken", async () => {
    const id = await added(HP, "audio", "Jim Dale");
    const first = (await rename(id, "Dale")).body.change;
    const other = await added(HP, "audio", "Jim Dale");
    expect((await undo(first)).status).toBe(409);
    await remove(other);
    await rename(id, "J. Dale");
    expect((await undo(first)).status).toBe(409);
    expect(await named()).toEqual([`${HP}:audio:J. Dale`]);
  });
});

describe("removing a copy (AC-1)", () => {
  it("keeps the read with no copy, and the undo puts back the copy, its id and the link", async () => {
    const dale = await added(HP, "audio", "Jim Dale");
    const full = await added(HP, "audio", "Full cast");
    const heard = await listen(full);
    const also = await listen(dale);
    const before = { copies: await rows(), reads: await reads() };

    const res = await remove(full);
    expect(res.status).toBe(200);
    expect(await named()).toEqual([`${HP}:audio:Jim Dale`]);
    expect(await reads()).toEqual([
      { id: heard, finished_on: "2026-11-02", format: "audio", copy_id: null },
      { id: also, finished_on: "2026-11-02", format: "audio", copy_id: dale },
    ]);

    expect((await undo(res.body.change)).status).toBe(200);
    expect({ copies: await rows(), reads: await reads() }).toEqual(before);
    // The id put back is behind the sequence still: the next copy takes one of its own.
    expect(await added(HP, "audio", "Stephen Fry")).toBeGreaterThan(full);
  });

  it("the undo leaves a read that names another copy since as it is, and is refused twice or once the name is taken", async () => {
    const dale = await added(HP, "audio", "Jim Dale");
    const full = await added(HP, "audio", "Full cast");
    await listen(full);
    const { change } = (await remove(full)).body;

    const taken = await added(HP, "audio", "FULL CAST");
    expect((await undo(change)).status).toBe(409);
    expect(await named()).toEqual([`${HP}:audio:Jim Dale`, `${HP}:audio:FULL CAST`]);
    await remove(taken);

    await sql`UPDATE read_events SET copy_id = ${dale}`;
    expect((await undo(change)).status).toBe(200);
    expect((await reads()).map((r) => r.copy_id)).toEqual([dale]);
    expect((await undo(change)).status).toBe(409);
    expect(await rows()).toHaveLength(2);
  });

  it("the undo links only reads of that book, and refuses an id no copy ever had", async () => {
    const full = await added(HP, "audio", "Full cast");
    const { change } = (await remove(full)).body;
    if (change?.kind !== "remove") throw new Error("a remove answers its change");
    const stray = await listen(null, "other");
    expect((await undo({ ...change, copy: { ...change.copy, id: full + 100 } })).status).toBe(409);
    expect(await rows()).toEqual([]);
    expect((await undo({ ...change, reads: [stray] })).status).toBe(200);
    expect((await reads()).map((r) => r.copy_id)).toEqual([null]);
  });
});

describe("the toggle over named copies", () => {
  it("owning a format you have under a name writes nothing", async () => {
    await added(HP, "audio", "Full cast");
    const res = await call("POST", { bookId: HP, format: "audio", owned: true });
    expect(res.body).toEqual({ ok: true, prior: true });
    expect(await named()).toEqual([`${HP}:audio:Full cast`]);
  });

  // TASK-280: the toggle's own Undo sends this change, never a bare `owned: false`.
  it("owning a format answers the copy it added, whose undo takes it back, or refuses once it has a name", async () => {
    const first = await call("POST", { bookId: HP, format: "audio", owned: true });
    const [copy] = await rows();
    expect(first.body).toEqual({
      ok: true, prior: false, change: { kind: "add", copy: { id: copy.id, bookId: HP, format: "audio", name: null, state: "own" } },
    });
    expect((await undo(first.body.change)).status).toBe(200);
    expect(await rows()).toEqual([]);

    const again = await call("POST", { bookId: HP, format: "audio", owned: true });
    await rename((await rows())[0].id, "Full cast");
    expect((await undo(again.body.change)).status).toBe(409);
    expect(await named()).toEqual([`${HP}:audio:Full cast`]);
  });

  it("refuses to drop a format you have two copies of, since it can't say which, and leaves the other format alone", async () => {
    await added(HP, "audio", "Jim Dale");
    await added(HP, "audio", "Full cast");
    await added(HP, "physical", null);
    const res = await call("POST", { bookId: HP, format: "audio", owned: false });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("This book has 2 audiobook copies. Remove the one you mean.");
    expect(await rows()).toHaveLength(3);
    expect((await call("POST", { bookId: HP, format: "physical", owned: false })).body).toEqual({ ok: true, prior: true });
    expect(await named()).toEqual([`${HP}:audio:Jim Dale`, `${HP}:audio:Full cast`]);
  });

  it("dropping the one copy answers its change when it has a name or a listen, so nothing is lost by an undo", async () => {
    const full = await added(HP, "audio", "Full cast");
    await listen(full);
    const before = { copies: await rows(), reads: await reads() };
    const res = await call("POST", { bookId: HP, format: "audio", owned: false });
    expect(res.body).toMatchObject({ ok: true, prior: true, change: { kind: "remove" } });
    expect(await rows()).toEqual([]);
    expect((await undo(res.body.change)).status).toBe(200);
    expect({ copies: await rows(), reads: await reads() }).toEqual(before);
  });
});

describe("a paste to a format you own", () => {
  const paste = async (items: unknown[]) => {
    const res = await bulk.POST(new Request("http://ledger.test/api/books/bulk", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ items, destination: { kind: "owned", format: "audio" } }),
    }));
    expect(res.status).toBe(200);
    return await res.json() as AddedEntry;
  };
  const entryOf = ({ destination, created, added: a, statused }: AddedEntry): AddedEntry => ({ destination, created, added: a, statused });

  it("writes nothing for a book that has the format under a name, and its undo takes back only its own rows", async () => {
    await added(HP, "audio", "Full cast");
    const entry = await paste([{ use: HP }, { use: "other" }]);
    expect(entry.added).toEqual(["other"]);
    expect(await named()).toEqual([`${HP}:audio:Full cast`, "other:audio:-"]);
    await added("other", "audio", "Jim Dale");
    expect(await w.undoAddBooks(USER, entryOf(entry))).toBe(true);
    expect(await named()).toEqual([`${HP}:audio:Full cast`, "other:audio:Jim Dale"]);
  });

  it.each(["named", "in a listen"])("its undo is refused, changing nothing, once the copy it wrote is %s", async (since) => {
    const entry = await paste([{ use: "other" }]);
    const [copy] = await rows();
    if (since === "named") await rename(copy.id, "Jim Dale");
    else await listen(copy.id, "other");
    const before = { copies: await rows(), reads: await reads() };
    expect(await w.undoAddBooks(USER, entryOf(entry))).toBe(false);
    expect({ copies: await rows(), reads: await reads() }).toEqual(before);
  });

  // TASK-281: a finish that names the copy holds the book's lock, so the undo waits for it and then sees its read.
  it("its undo waits for a listen of the copy that is still being saved, and is refused", async () => {
    const entry = await paste([{ use: "other" }]);
    const [copy] = await rows();
    const pending: Promise<boolean>[] = [];
    await sql.begin(async (tx) => {
      await tx`SELECT id FROM books WHERE id = 'other' FOR NO KEY UPDATE`;
      await tx`INSERT INTO read_events (user_id, book_id, finished_on, finished_on_precision, format, copy_id)
               VALUES (${USER}, 'other', '2026-11-02', 'exact', 'audio', ${copy.id})`;
      pending.push(w.undoAddBooks(USER, entryOf(entry)));
      // Asked on the holder's own connection: the pool has one.
      const waiting = async () => (await tx`SELECT count(*)::int AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock'`)[0].n as number;
      for (let i = 0; i < 50 && (await waiting()) === 0; i++) await new Promise((r) => setTimeout(r, 50));
      expect(await waiting()).toBe(1);
    });
    expect(await pending[0]).toBe(false);
    expect((await reads()).map((r) => r.copy_id)).toEqual([copy.id]);
    expect(await rows()).toHaveLength(1);
  });

  it.each(["own", "want"])("its undo is refused once a book it created has another %s copy", async (state) => {
    const entry = await paste([{ title: "Brand New", author: "Someone New", series: null, position: null }]);
    const [fresh] = entry.created;
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES (${fresh}, 'audio', 'Full cast', ${state})`;
    expect(await w.undoAddBooks(USER, entryOf(entry))).toBe(false);
    expect(await sql`SELECT 1 FROM books WHERE id = ${fresh} AND deleted_at IS NULL`).toHaveLength(1);
  });
});

describe("a new book added to Coming out", () => {
  const item = { hand: { title: "Brand New", author: "Someone New", series: null, position: null, pages: null, words: null } };

  it.each(["own", "want"])("its undo is refused, changing nothing, once the book gains a copy (%s)", async (state) => {
    const res = await single.POST(new Request("http://ledger.test/api/books", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ item, destination: { kind: "release", date: "2027-03-01", source: "hand" } }),
    }));
    expect(res.status).toBe(200);
    const { destination, created, added: placed, statused } = await res.json() as AddedEntry;
    const entry = { destination, created, added: placed, statused };
    const [fresh] = created;
    const [copy] = await sql`INSERT INTO book_copies (book_id, format, state) VALUES (${fresh}, 'physical', ${state}) RETURNING id`;
    expect(await w.undoAddBooks(USER, entry)).toBe(false);
    expect(await sql`SELECT 1 FROM books JOIN releases ON book_id = id WHERE id = ${fresh} AND deleted_at IS NULL`).toHaveLength(1);
    // Nothing else was in the way: without the copy the same undo goes through.
    await sql`DELETE FROM book_copies WHERE id = ${copy.id}`;
    expect(await w.undoAddBooks(USER, entry)).toBe(true);
  });
});

describe("a wanted copy is not one you own (AC-4)", () => {
  beforeEach(async () => {
    await sql`INSERT INTO book_copies (book_id, format, name, state) VALUES
      (${HP}, 'audio', 'Full cast', 'want'), ('other', 'physical', NULL, 'want')`;
  });

  it("no Owned filter or owned line counts it, and Not owned still lists the book", async () => {
    expect(await q.listBooks(USER, { owned: "physical" })).toEqual([]);
    expect(await q.listBooks(USER, { owned: "audio" })).toEqual([]);
    expect((await q.listBooks(USER, { owned: "none" })).map((b) => b.id)).toEqual(["other"]);
    const listed = await q.listBooks(USER, {});
    expect(Object.fromEntries(listed.map((b) => [b.id, b.owned]))).toEqual({ [HP]: ["ebook"], other: [] });
    expect((await q.bookDetail(USER, HP))!.owned).toEqual(["ebook"]);
    expect((await q.bookDetail(USER, "other"))!.owned).toEqual([]);
  });

  it("neither a paste's review nor the sync's #owned counts it", async () => {
    const [exact, near] = await q.bookMatches(USER, [
      { title: "Other", author: "J. K. Rowling" }, { title: "The Sorcerers Stone", author: "Somebody" }]);
    expect(exact.match).toMatchObject({ bookId: "other", owned: [] });
    expect(near.near).toMatchObject({ bookId: HP, owned: [] });
    expect((await sync()).holdings.find((h) => h.calibreId === 7)!.owned).toEqual([]);
  });

  it("still holds its name: a copy you own can't be added under it or renamed to it", async () => {
    expect(await add(HP, "audio", "full cast")).toMatchObject({ status: 409, body: { name: "Full cast" } });
    const dale = await added(HP, "audio", "Jim Dale");
    const before = await rows();
    expect(await rename(dale, "Full Cast")).toMatchObject({ status: 409, body: { name: "Full cast" } });
    expect(await rows()).toEqual(before);
  });

  // *Remove* and *Got it* act on one (5.54, test/collection.test.ts).
  it("a rename and the toggle's off leave it alone", async () => {
    const before = await rows();
    expect((await rename(before[0].id, "Jim Dale")).status).toBe(404);
    expect((await call("POST", { bookId: HP, format: "audio", owned: false })).body).toEqual({ ok: true, prior: false });
    expect(await rows()).toEqual(before);
  });
});

// A page open since before 5.54 holds changes with no state: their copies were owned.
it("an undo sent without a state is of a copy you own", async () => {
  const { body } = await add(HP, "audio", "Full cast");
  if (body.change?.kind !== "add") throw new Error("an add answers its change");
  const { id, bookId, format, name } = body.change.copy;
  expect((await undo({ kind: "add", copy: { id, bookId, format, name } })).status).toBe(200);
  expect(await rows()).toEqual([]);
});

describe("refusals", () => {
  it.each([
    ["an ebook copy", "POST", { bookId: HP, format: "ebook", name: "Kindle" }],
    ["no book", "POST", { format: "audio", name: "Full cast" }],
    ["a name that isn't text", "POST", { bookId: HP, format: "audio", name: 4 }],
    ["a name too long to be one", "POST", { bookId: HP, format: "audio", name: "x".repeat(1001) }],
    ["both a toggle and a name", "POST", { bookId: HP, format: "audio", name: "Full cast", owned: true }],
    ["no copy id", "PATCH", { name: "Full cast" }],
    ["a copy id that isn't one", "PATCH", { copyId: 1.5, name: "Full cast" }],
    ["a rename and a remove at once", "PATCH", { copyId: 1, name: "Full cast", remove: true }],
    ["an undo of nothing", "PATCH", { undo: { kind: "other" } }],
    ["an undo whose copy isn't one", "PATCH", { undo: { kind: "remove", copy: { id: 1, bookId: HP, format: "vinyl", name: null }, reads: [] } }],
  ] as const)("answers 400 for %s and writes nothing", async (_name, method, body) => {
    const before = await rows();
    expect((await call(method, body)).status).toBe(400);
    expect(await rows()).toEqual(before);
  });

  it("answers 404 for a missing or soft-deleted book, and for a copy of one", async () => {
    expect((await add("nobody", "audio", null)).status).toBe(404);
    expect((await add("gone", "audio", null)).status).toBe(404);
    const [copy] = await sql`INSERT INTO book_copies (book_id, format) VALUES ('gone', 'audio') RETURNING id`;
    const before = await rows();
    expect((await rename(copy.id, "Full cast")).status).toBe(404);
    expect((await remove(copy.id)).status).toBe(404);
    expect((await rename(copy.id + 50, "Full cast")).status).toBe(404);
    expect(await rows()).toEqual(before);
  });

  it("answers 401 without a session and writes nothing", async () => {
    const id = await added(HP, "audio", "Full cast");
    session.user = null;
    expect((await add(HP, "audio", "Jim Dale")).status).toBe(401);
    expect((await remove(id)).status).toBe(401);
    expect(await named()).toEqual([`${HP}:audio:Full cast`]);
  });
});
