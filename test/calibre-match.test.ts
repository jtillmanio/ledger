// Task 4.4, AC-2: the app's Calibre matcher is a twin of calibre.py's
// Seed.match (D-59, D-61). test/fixtures/calibre-match.json holds both to one
// answer per case; etl/test_calibre.py's SharedMatchFixture runs the Python
// side over the same file.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LedgerIndex, type LedgerBook } from "@/lib/calibre-match";
import { bookId } from "@/lib/issue-slug";

type Case = {
  name: string;
  ledger: { title: string; author: string; calibre_id?: number }[];
  record: { calibre_id: number; title: string; authors: string[] };
  separate?: boolean;
  expect: { status: string; author: string; book: string | null; renamed: boolean };
};

const { cases } = JSON.parse(readFileSync(join(__dirname, "fixtures", "calibre-match.json"), "utf8")) as { cases: Case[] };

describe("the Calibre matcher, against calibre.py's answers (AC-2)", () => {
  it("has the fixture's cases", () => {
    expect(cases.length).toBeGreaterThanOrEqual(15);
  });

  it.each(cases.map((c) => [c.name, c] as const))("%s", (_name, c) => {
    const ledger: LedgerBook[] = c.ledger.map((b) => ({
      id: bookId(b.title, b.author), title: b.title, author: b.author, calibreId: b.calibre_id ?? null,
    }));
    const index = new LedgerIndex(ledger);
    const separate = new Set(c.separate ? [c.record.calibre_id] : []);
    const m = index.match({ calibreId: c.record.calibre_id, title: c.record.title, authors: c.record.authors }, separate);
    expect({ status: m.status, author: m.author, book: m.book?.title ?? null, renamed: m.renamed }).toEqual(c.expect);
  });

  it("a held pair carries its similarity, and a subtitle pair may score under the line", () => {
    const index = new LedgerIndex([{ id: "a", title: "Arcanum Unbounded", author: "Brandon Sanderson", calibreId: null }]);
    const m = index.match({ calibreId: 9, title: "Arcanum Unbounded: The Cosmere Collection", authors: ["Brandon Sanderson"] }, new Set());
    expect(m.status).toBe("proposed");
    expect(m.similarity).toBeLessThan(0.5);
  });
});

// Task 5.56 (TASK-288, D-251): a book whose name you typed is also found by what a
// source calls it; calibre.py has no twin, so the shared fixture passes none.
describe("source names (task 5.56)", () => {
  const PHILOSOPHER = "Harry Potter and the Philosopher's Stone";
  const yours: LedgerBook = { id: "yours", title: "Harry Potter and the Sorcerer's Stone", author: "J.K. Rowling", calibreId: null };
  const hardcover = { bookId: "yours", title: PHILOSOPHER, author: "J.K. Rowling" };
  const rec = (calibreId = 7) => ({ calibreId, title: PHILOSOPHER, authors: ["J.K. Rowling"] });

  it("matches a Calibre book on a source's name, where without it the book would be held as a near spelling", () => {
    expect(new LedgerIndex([yours]).match(rec(), new Set()).status).toBe("proposed");
    const m = new LedgerIndex([yours], [hardcover]).match(rec(), new Set());
    expect({ status: m.status, book: m.book?.id, bySource: m.bySource, renamed: m.renamed })
      .toEqual({ status: "matched", book: "yours", bySource: true, renamed: false });
  });

  it("compares a source's name as a title and author are compared (extract's clean and key)", () => {
    const m = new LedgerIndex([yours], [hardcover]).match({ calibreId: 7, title: "harry potter and the philosophers stone", authors: ["JK Rowling"] }, new Set());
    expect({ status: m.status, book: m.book?.id, bySource: m.bySource }).toEqual({ status: "matched", book: "yours", bySource: true });
  });

  it("AC-4: an exact title and author wins over another book's source name, and names that book", () => {
    const exact: LedgerBook = { id: "exact", title: PHILOSOPHER, author: "J.K. Rowling", calibreId: null };
    const m = new LedgerIndex([yours, exact], [hardcover]).match(rec(), new Set());
    expect({ book: m.book?.id, bySource: m.bySource, also: m.alsoSource?.id }).toEqual({ book: "exact", bySource: undefined, also: "yours" });
  });

  it("the Calibre id wins over both, and a source name of a book not live is ignored", () => {
    const linked: LedgerBook = { id: "linked", title: "Something Else", author: "J.K. Rowling", calibreId: 7 };
    expect(new LedgerIndex([yours, linked], [hardcover]).match(rec(7), new Set()).book?.id).toBe("linked");
    expect(new LedgerIndex([], [hardcover]).match(rec(), new Set()).status).toBe("unmatched");
  });
});
