"""Tests for etl/calibre.py and extract's Calibre fold-in (task 1.18, D-73, D-83).
No network: the Calibre library is a fixture metadata.db each test builds with
sqlite3, and Hardcover is faked with recorded answers (task 1.14b, D-94; Open
Library's until then), with every real request patched to fail the test.

    py -m unittest discover -s etl -p "test_*.py"
"""

import csv
import inspect
import io
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import calibre as cal  # noqa: E402
import enrich_books as eb  # noqa: E402
import extract as ex  # noqa: E402
from test_enrich_books import FakeHardcover, doc, edition, hc_book, results  # noqa: E402
from test_extract import before_6_19, build_books, series_tab, tab  # noqa: E402

REPO = Path(__file__).resolve().parent.parent


# --------------------------------------------------------------------------
# a Calibre library, as metadata.db stores one
# --------------------------------------------------------------------------

def book(title, *authors, series=None, index=1.0, isbn=None, tags=(), words=None,
         read=None, date=None, kind=None, universe=None, subseries=None, pages=None, genres=()):
    """One Calibre record. `date` is the stored UTC text, as Calibre writes it.
    `universe` and `subseries` are (name, index) for #superseries and
    #subseries (task 1.18b); `genres` the #genre values, each linked in order,
    a repeat linked twice (task 1.18c)."""
    return {"title": title, "authors": list(authors) or ["Unknown"], "series": series,
            "index": index, "isbn": isbn, "tags": list(tags), "words": words,
            "read": read, "date": date, "type": kind, "superseries": universe,
            "subseries": subseries, "pages": pages, "genres": list(genres)}


def build_library(folder: Path, books: list[dict], words=("words", 3), date=("date_read", 6),
                  date_format="dd MMM yyyy", read=("read", 1), kind=("type", 15),
                  superseries=("superseries", 20), subseries=("subseries", 21), pages=("pages", 22),
                  genre=("genre", 23), extra_columns=()) -> Path:
    """A metadata.db with Calibre's tables (the ones calibre.py reads). Each
    custom column is (lookup name without '#', its custom_column_N number), so
    a test can put one at another number; None leaves it out. Calibre numbers
    the books 1, 2, … in list order, so a rebuilt list keeps each one's id."""
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / "metadata.db"
    if path.exists():
        path.unlink()
    db = sqlite3.connect(path)
    db.executescript("""
        CREATE TABLE books (id INTEGER PRIMARY KEY, title TEXT NOT NULL, sort TEXT,
                            series_index REAL NOT NULL DEFAULT 1.0, path TEXT NOT NULL DEFAULT '');
        CREATE TABLE authors (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, sort TEXT);
        CREATE TABLE books_authors_link (id INTEGER PRIMARY KEY, book INTEGER, author INTEGER);
        CREATE TABLE series (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
        CREATE TABLE books_series_link (id INTEGER PRIMARY KEY, book INTEGER, series INTEGER);
        CREATE TABLE identifiers (id INTEGER PRIMARY KEY, book INTEGER, type TEXT, val TEXT);
        CREATE TABLE tags (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
        CREATE TABLE books_tags_link (id INTEGER PRIMARY KEY, book INTEGER, tag INTEGER);
        CREATE TABLE comments (id INTEGER PRIMARY KEY, book INTEGER, text TEXT);
        CREATE TABLE custom_columns (id INTEGER PRIMARY KEY, label TEXT NOT NULL, name TEXT,
                                     datatype TEXT NOT NULL, is_multiple BOOL DEFAULT 0,
                                     normalized BOOL NOT NULL, display TEXT DEFAULT '{}');
    """)

    def column(spec, datatype, normalized=False, display=None, multiple=False):
        if spec is None:
            return None
        label, n = spec
        db.execute("INSERT INTO custom_columns (id, label, name, datatype, is_multiple, normalized, display) "
                   "VALUES (?, ?, ?, ?, ?, ?, ?)",
                   (n, label, label.title(), datatype, multiple, normalized, json.dumps(display or {})))
        if normalized:
            db.execute(f"CREATE TABLE custom_column_{n} (id INTEGER PRIMARY KEY, value TEXT UNIQUE)")
            # A series-type column's link carries the index, as Calibre's does.
            db.execute(f"CREATE TABLE books_custom_column_{n}_link "
                       "(id INTEGER PRIMARY KEY, book INTEGER, value INTEGER"
                       + (", extra REAL" if datatype == "series" else "") + ")")
        else:
            db.execute(f"CREATE TABLE custom_column_{n} (id INTEGER PRIMARY KEY, book INTEGER, value)")
        return n

    cols = {"words": column(words, "int"), "read": column(read, "bool"),
            "date": column(date, "datetime", display={"date_format": date_format}),
            "type": column(kind, "enumeration", normalized=True),
            "superseries": column(superseries, "series", normalized=True),
            "subseries": column(subseries, "series", normalized=True),
            "pages": column(pages, "int"),
            # Multi-valued text, as the owner's #genre is (task 1.18c).
            "genre": column(genre, "text", normalized=True, multiple=True)}
    for spec in extra_columns:
        column(spec, "int")

    def ident(table, name):
        row = db.execute(f"SELECT id FROM {table} WHERE name = ?", (name,)).fetchone()
        if row:
            return row[0]
        return db.execute(f"INSERT INTO {table} (name) VALUES (?)", (name,)).lastrowid

    for b in books:
        bid = db.execute("INSERT INTO books (title, series_index) VALUES (?, ?)",
                         (b["title"], b["index"])).lastrowid
        for name in b["authors"]:
            db.execute("INSERT INTO books_authors_link (book, author) VALUES (?, ?)",
                       (bid, ident("authors", name)))
        if b["series"]:
            db.execute("INSERT INTO books_series_link (book, series) VALUES (?, ?)",
                       (bid, ident("series", b["series"])))
        if b["isbn"]:
            db.execute("INSERT INTO identifiers (book, type, val) VALUES (?, 'isbn', ?)", (bid, b["isbn"]))
        for tag in b["tags"]:
            db.execute("INSERT INTO books_tags_link (book, tag) VALUES (?, ?)", (bid, ident("tags", tag)))
        db.execute("INSERT INTO comments (book, text) VALUES (?, ?)", (bid, f"<p>About {b['title']}</p>"))
        for field in ("superseries", "subseries"):
            if cols[field] and b[field]:
                n, (name, index) = cols[field], b[field]
                db.execute(f"INSERT OR IGNORE INTO custom_column_{n} (value) VALUES (?)", (name,))
                vid = db.execute(f"SELECT id FROM custom_column_{n} WHERE value = ?", (name,)).fetchone()[0]
                db.execute(f"INSERT INTO books_custom_column_{n}_link (book, value, extra) VALUES (?, ?, ?)",
                           (bid, vid, index))
        for field in ("words", "read", "date", "pages"):
            if cols[field] and b[field] is not None:
                db.execute(f"INSERT INTO custom_column_{cols[field]} (book, value) VALUES (?, ?)",
                           (bid, b[field]))
        for name in b["genres"]:
            if cols["genre"]:
                n = cols["genre"]
                db.execute(f"INSERT OR IGNORE INTO custom_column_{n} (value) VALUES (?)", (name,))
                vid = db.execute(f"SELECT id FROM custom_column_{n} WHERE value = ?", (name,)).fetchone()[0]
                db.execute(f"INSERT INTO books_custom_column_{n}_link (book, value) VALUES (?, ?)", (bid, vid))
        if cols["type"]:
            n = cols["type"]
            db.execute(f"INSERT OR IGNORE INTO custom_column_{n} (value) VALUES (?)", (b["type"] or "Book",))
            vid = db.execute(f"SELECT id FROM custom_column_{n} WHERE value = ?", (b["type"] or "Book",)).fetchone()[0]
            db.execute(f"INSERT INTO books_custom_column_{n}_link (book, value) VALUES (?, ?)", (bid, vid))
    db.commit()
    db.close()
    return path


# --------------------------------------------------------------------------
# Hardcover, recorded
# --------------------------------------------------------------------------

# The search text (title, then author) -> its results.
SEARCHES = {
    # Hardcover agrees with Calibre's series and index.
    "The Way of Kings Brandon Sanderson": results(doc(386446, "The Way of Kings", ["Brandon Sanderson"],
                                                      series="The Stormlight Archive", position=1)),
    # Hardcover contradicts Calibre's series.
    "Mistborn Brandon Sanderson": results(doc(369692, "Mistborn", ["Brandon Sanderson"],
                                              series="Mistborn Saga", position=1)),
    # Hardcover knows the book but has no series for it.
    "Warbreaker Brandon Sanderson": results(doc(31580, "Warbreaker", ["Brandon Sanderson"])),
}
# ISBN -> its editions: one Hardcover has, which finds the book and confirms the ISBN.
EDITIONS = {
    "9780765326355": [edition(30395390, hc_book(386446, "The Way of Kings", ["Brandon Sanderson"],
                                                series=[("The Stormlight Archive", 1)]),
                              isbn13="9780765326355")],
}


def no_real_request(*args, **kwargs):
    raise AssertionError("a real request was made: calibre.py asks only the faked Hardcover")


MASTER = [("The Way of Kings", "Brandon Sanderson", None, "Fantasy", None),
          ("Mistborn", "Brandon Sanderson", None, "Fantasy", 214000)]


class Case(unittest.TestCase):
    """A workbook, a Calibre library, the sidecars, a seed, and a fake Hardcover."""

    def setUp(self):
        ex.UNRESOLVED.clear()
        self.dir = Path(tempfile.mkdtemp())
        self.lib = self.dir / "Calibre Library"
        self.seed = self.dir / "seed"
        self.data = self.dir / "data"
        self.data.mkdir()
        self.seed.mkdir()
        self.books_csv = self.data / "calibre_books.csv"
        self.book_review = self.data / "book_review.csv"
        self.missing = self.data / "calibre_missing.csv"
        self.details: Path | None = None
        self.workbook = build_books(MASTER)
        self.hc = FakeHardcover(EDITIONS, SEARCHES)
        self.fetched: list[dict] = []
        self.output = ""
        self.unresolved: list[dict] = []
        self.changes: list[dict] = []

    # -- running ------------------------------------------------------------

    def fake_fetch(self, query, variables, attempt=1):
        self.fetched.append(variables)
        return self.hc.body(query, variables)

    def argv(self, *extra, library=True) -> list[str]:
        argv = ["--env", str(self.dir / "absent.env"), "--seed", str(self.seed),
                "--calibre-books", str(self.books_csv), "--book-review", str(self.book_review),
                "--cache", str(self.dir / "cache.sqlite"), *extra]
        return ["--library", str(self.lib), *argv] if library else argv

    def calibre(self, *extra, library=True, token="test-token"):
        buf = io.StringIO()
        with mock.patch.object(eb.Hardcover, "_fetch", self.fake_fetch), \
             mock.patch.object(eb.urllib.request, "urlopen", no_real_request), \
             mock.patch.dict(os.environ, {eb.TOKEN_VAR: token} if token else {}), redirect_stdout(buf):
            if not token:
                os.environ.pop(eb.TOKEN_VAR, None)
            code = cal.main(self.argv(*extra, library=library))
        self.output = buf.getvalue()
        return code

    def extract(self):
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        # calibre_missing only where extract takes it (1.18b), so the test audit
        # can run these tests against the code before it and see each assertion fail.
        missing = ({"calibre_missing": self.missing}
                   if "calibre_missing" in inspect.signature(ex.extract_books).parameters else {})
        with redirect_stdout(io.StringIO()):
            ex.extract_books(self.workbook, self.seed, book_review=self.book_review,
                             book_details=self.details, calibre_books=self.books_csv, **missing)
        self.unresolved = list(ex.UNRESOLVED)
        self.changes = list(ex.CHANGES)

    def round(self, *extra):
        """What the owner runs: extract, calibre, extract."""
        self.extract()
        self.assertEqual(self.calibre(*extra), 0)
        self.extract()

    # -- reading ------------------------------------------------------------

    def rows(self, path: Path) -> list[dict]:
        if not path.exists():
            return []
        with path.open(newline="", encoding="utf-8") as fh:
            return list(csv.DictReader(fh))

    def write_rows(self, path: Path, rows: list[dict]) -> None:
        with path.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=list(rows[0]))
            w.writeheader()
            w.writerows(rows)

    def seed_rows(self, name: str) -> list[dict]:
        return self.rows(self.seed / f"{name}.csv")

    def book_by_title(self, title: str) -> dict:
        hits = [b for b in self.seed_rows("books") if b["title"] == title]
        self.assertEqual(len(hits), 1, [b["title"] for b in self.seed_rows("books")])
        return hits[0]

    def status_of(self, title: str) -> dict:
        bid = self.book_by_title(title)["id"]
        return next(r for r in self.seed_rows("book_status") if r["book_id"] == bid)

    def series_of(self, title: str) -> tuple[str | None, str]:
        b = self.book_by_title(title)
        names = {s["id"]: s["name"] for s in self.seed_rows("book_series")}
        return names.get(b["series_id"]), b["series_position"]

    def calibre_row(self, title: str) -> dict:
        return next(r for r in self.rows(self.books_csv) if r["title"] == title)

    def reported(self, reason: str) -> list[str]:
        return [u["detail"] for u in self.unresolved if u["reason"] == reason]

    def reasons(self) -> list[str]:
        return [u["reason"] for u in self.unresolved]

    def changed(self, reason: str) -> list[str]:
        """What Calibre overrode (calibre_changes.csv, D-93)."""
        return [u["detail"] for u in self.changes if u["reason"] == reason]

    def change_reasons(self) -> list[str]:
        return [u["reason"] for u in self.changes]

    def decide_calibre_pair(self, decision: str, keep: str | None = None) -> None:
        rows = self.rows(self.book_review)
        hit = [r for r in rows if r["reason"] == "calibre"]
        self.assertEqual(len(hit), 1, rows)
        hit[0]["decision"] = decision
        if keep is not None:
            hit[0]["keep"] = keep
        self.write_rows(self.book_review, rows)

    def sidecars(self) -> dict[str, bytes]:
        return {p.name: p.read_bytes() for p in (self.books_csv, self.book_review, self.missing) if p.exists()}


# --------------------------------------------------------------------------
# AC-1: the roadmap Check (amended 2026-10-27, D-87)
# --------------------------------------------------------------------------

class Check(Case):
    """1.18's **Check:**, one test per bullet: a fixture of two books with
    `#words` and `#date_read` columns, and recorded Hardcover answers."""

    def library(self, books):
        return build_library(self.lib, books, read=None, kind=None)

    def test_an_exact_match_fills_a_count_and_replaces_a_workbook_count_reporting_it(self):
        self.library([book("The Way of Kings", "Brandon Sanderson", words=383389),
                      book("Mistborn", "Brandon Sanderson", words=300000)])
        self.round()
        wok = self.book_by_title("The Way of Kings")
        self.assertEqual((wok["word_count"], wok["word_count_source"]), ("383389", "stated"))
        mistborn = self.book_by_title("Mistborn")
        self.assertEqual((mistborn["word_count"], mistborn["word_count_source"]), ("300000", "stated"))
        self.assertEqual(self.changed("calibre replaced a word count"),
                         ["Mistborn: 214000 -> Calibre's 300000"])

    def test_a_series_hardcover_agrees_with_fills(self):
        self.library([book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive", index=1.0),
                      book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.series_of("The Way of Kings"), ("The Stormlight Archive", "1.0"))
        row = self.calibre_row("The Way of Kings")
        self.assertEqual((row["confirmed"], row["hardcover"]), ("series;series_index", ""))
        self.assertEqual(self.changed("hardcover series differs"), [])

    def test_a_series_hardcover_contradicts_still_fills_and_is_reported(self):
        self.library([book("The Way of Kings", "Brandon Sanderson"),
                      book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy", index=1.0)])
        self.round()
        self.assertEqual(self.series_of("Mistborn"), ("The Final Empire Trilogy", "1.0"))
        self.assertEqual(self.calibre_row("Mistborn")["hardcover"], "Mistborn Saga #1")
        self.assertEqual(self.changed("hardcover series differs"),
                         ["Mistborn: Calibre's The Final Empire Trilogy #1 loaded, Hardcover has Mistborn Saga #1"])

    def test_a_near_spelling_writes_a_book_review_row_keeping_calibres(self):
        self.library([book("The Way of Kings: Book One", "Brandon Sanderson"),
                      book("Mistborn", "Brandon Sanderson")])
        self.round()
        rows = [r for r in self.rows(self.book_review) if r["reason"] == "calibre"]
        self.assertEqual(len(rows), 1, rows)
        self.assertEqual({k: rows[0][k] for k in ("kind", "a", "b", "a_author", "b_author", "keep", "decision")},
                         {"kind": "book", "a": "The Way of Kings", "b": "The Way of Kings: Book One",
                          "a_author": "Brandon Sanderson", "b_author": "Brandon Sanderson",
                          "keep": "The Way of Kings: Book One", "decision": ""})
        self.assertGreaterEqual(float(rows[0]["similarity"]), ex.SIMILAR_AT)
        # Held until the owner decides: no second Way of Kings.
        self.assertEqual(sorted(b["title"] for b in self.seed_rows("books")), ["Mistborn", "The Way of Kings"])
        self.assertIn("calibre book held for review", self.reasons())

    def test_a_different_book_under_half_similar_is_not_proposed(self):
        """`A Court of Wings and Ruin` / `A Court of Thorns and Roses` scores
        0.41: a series pattern, two books (owner, D-89). It comes in at Unlisted."""
        self.workbook = build_books([("A Court of Thorns and Roses", "Sarah J. Maas", None, "Fantasy", None)])
        self.library([book("A Court of Wings and Ruin", "Sarah J. Maas"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual([r for r in self.rows(self.book_review) if r["reason"] == "calibre"], [])
        self.assertEqual(self.status_of("A Court of Wings and Ruin")["status"], "unlisted")

    def test_a_subtitle_is_proposed_however_low_it_scores(self):
        """`Arcanum Unbounded: The Cosmere Collection` scores 0.46 against the
        workbook's `Arcanum Unbounded`, and is the same book with a subtitle (D-89)."""
        self.workbook = build_books([("Arcanum Unbounded", "Brandon Sanderson", None, "Fantasy", None)])
        self.library([book("Arcanum Unbounded: The Cosmere Collection", "Brandon Sanderson"),
                      book("Mistborn", "Brandon Sanderson")])
        self.round()
        rows = [r for r in self.rows(self.book_review) if r["reason"] == "calibre"]
        self.assertEqual([(r["a"], r["b"]) for r in rows],
                         [("Arcanum Unbounded", "Arcanum Unbounded: The Cosmere Collection")])
        self.assertLess(float(rows[0]["similarity"]), cal.SIMILAR_AT)

    def test_a_proposal_calibre_no_longer_makes_is_dropped_unless_decided(self):
        """The rule tightened, or the book changed in Calibre: an undecided
        `calibre` row the run no longer proposes goes, as extract rebuilds its
        own undecided rows. A decided one stays."""
        self.library([book("The Way of Kings: Book One", "Brandon Sanderson"),
                      book("Mistborn: The Final Empire", "Brandon Sanderson")])
        self.round()
        self.assertEqual(sorted(r["b"] for r in self.rows(self.book_review) if r["reason"] == "calibre"),
                         ["Mistborn: The Final Empire", "The Way of Kings: Book One"])
        rows = self.rows(self.book_review)
        next(r for r in rows if r["b"] == "Mistborn: The Final Empire")["decision"] = "separate"
        self.write_rows(self.book_review, rows)
        self.library([book("Warbreaker", "Brandon Sanderson"), book("Elantris", "Brandon Sanderson")])
        self.round()
        self.assertEqual([(r["b"], r["decision"]) for r in self.rows(self.book_review) if r["reason"] == "calibre"],
                         [("Mistborn: The Final Empire", "separate")])

    def test_a_run_says_what_stage_it_is_at(self):
        self.library([book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive"),
                      book("Mistborn", "Brandon Sanderson")])
        self.extract()
        self.assertEqual(self.calibre(), 0)
        for stage in ("reading metadata.db", "read 2 records", "matching 2 records",
                      "checking 1 series with Hardcover", "writing"):
            self.assertIn(stage, self.output)
        # The fake replaces the fetch that counts requests, so only the shape is checked.
        self.assertRegex(self.output, r"series 1/1 · \d+ requests, \d+ from cache")

    def test_an_unmatched_book_is_one_unlisted_book_and_a_second_run_changes_no_sidecar(self):
        self.library([book("Warbreaker", "Brandon Sanderson", words=190000, tags=("Fantasy",),
                           isbn="9780765320308"),
                      book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy", index=1.0)])
        self.round()
        self.assertEqual(self.book_by_title("Warbreaker")["word_count"], "190000")
        self.assertEqual(self.status_of("Warbreaker")["status"], "unlisted")
        before = self.sidecars()
        # calibre_missing.csv since 1.18b: The Way of Kings isn't in this Calibre.
        self.assertEqual(set(before), {"calibre_books.csv", "book_review.csv", "calibre_missing.csv"})
        self.assertEqual(self.calibre(), 0)
        self.extract()
        self.assertEqual(self.sidecars(), before)
        self.assertIn("no change in Calibre since the last run", self.output)
        self.assertEqual([b["title"] for b in self.seed_rows("books")].count("Warbreaker"), 1)

    def test_a_book_calibre_has_read_loads_one_read_and_one_it_hasnt_loads_none(self):
        self.library([book("The Way of Kings", "Brandon Sanderson", date="2021-03-20 04:00:00+00:00"),
                      book("Mistborn", "Brandon Sanderson")])
        self.round()
        bid = self.book_by_title("The Way of Kings")["id"]
        self.assertEqual(self.seed_rows("read_events"), [
            {"user_id": "$OWNER", "book_id": bid, "finished_on": "2021-03-20",
             "finished_on_precision": "exact", "year_rank": ""}])  # unranked: only Top Books ranks (3.4b)
        status = self.status_of("The Way of Kings")
        self.assertEqual((status["status"], status["finished_on"], status["finished_on_precision"]),
                         ("read", "2021-03-20", "exact"))
        self.assertEqual(self.status_of("Mistborn")["status"], "to_read")

    def test_a_read_calibre_loads_follows_nothing(self):
        """Task 2.2h (D-117): only a finish in the app follows. Book 1 of a
        series, in a subseries and a universe, each with a book left, read in
        Calibre: the seed writes no follow for any of them, and has no
        subseries_follows file at all (no load writes that table)."""
        self.library([
            book("The Final Empire", "Brandon Sanderson", series="Mistborn", index=1.0,
                 universe=("Cosmere", 1.0), subseries=("Era One", 1.0), date="2021-03-20 04:00:00+00:00"),
            book("The Well of Ascension", "Brandon Sanderson", series="Mistborn", index=2.0,
                 universe=("Cosmere", 2.0), subseries=("Era One", 2.0))])
        self.round()
        self.assertEqual(self.status_of("The Final Empire")["status"], "read")
        self.assertEqual(len(self.seed_rows("read_events")), 1)
        self.assertEqual(self.seed_rows("series_follows"), [])
        self.assertEqual(self.seed_rows("universe_follows"), [])
        self.assertFalse((self.seed / "subseries_follows.csv").exists())

    def test_the_library_file_is_never_changed(self):
        db = self.library([book("The Way of Kings", "Brandon Sanderson", words=383389),
                           book("Mistborn", "Brandon Sanderson", date="2021-03-20 04:00:00+00:00")])
        os.utime(db, ns=(1_600_000_000_000_000_000, 1_600_000_000_000_000_000))
        data, mtime = db.read_bytes(), db.stat().st_mtime_ns
        self.round()
        self.assertEqual(db.read_bytes(), data)
        self.assertEqual(db.stat().st_mtime_ns, mtime)


# --------------------------------------------------------------------------
# AC-2: where the library is, columns by lookup name, the dry run
# --------------------------------------------------------------------------

class Options(Case):
    TWO = [book("The Way of Kings", "Brandon Sanderson", words=383389),
           book("Warbreaker", "Brandon Sanderson", words=190000)]

    def test_the_library_comes_from_calibre_library(self):
        build_library(self.lib, self.TWO)
        self.extract()
        with mock.patch.dict(os.environ, {"CALIBRE_LIBRARY": str(self.lib)}):
            self.assertEqual(self.calibre(library=False), 0)
        self.assertEqual(len(self.rows(self.books_csv)), 2)

    def test_the_library_comes_from_the_env_file(self):
        build_library(self.lib, self.TWO)
        self.extract()
        (self.dir / "absent.env").write_text(f'CALIBRE_LIBRARY="{self.lib}"\n', encoding="utf-8")
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("CALIBRE_LIBRARY", None)
            self.assertEqual(self.calibre(library=False), 0)
        self.assertEqual(len(self.rows(self.books_csv)), 2)

    def test_no_library_is_an_error_naming_both(self):
        self.extract()
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("CALIBRE_LIBRARY", None)
            with self.assertRaises(SystemExit) as e:
                self.calibre(library=False)
        self.assertIn("--library", str(e.exception.code))
        self.assertIn("CALIBRE_LIBRARY", str(e.exception.code))

    def test_a_words_column_is_found_by_its_lookup_name(self):
        build_library(self.lib, self.TWO)
        self.round()
        expected = {b["title"]: b["word_count"] for b in self.seed_rows("books")}
        self.assertEqual(expected["The Way of Kings"], "383389")

        # The same counts under `#wc`, at custom_column_9, with another int
        # column at custom_column_3 where `#words` was.
        other = Case()
        other.setUp()
        build_library(other.lib, self.TWO, words=("wc", 9), extra_columns=[("pages", 3)])
        other.round("--words-column", "#wc")
        self.assertEqual({b["title"]: b["word_count"] for b in other.seed_rows("books")}, expected)

    def test_a_missing_column_is_named(self):
        build_library(self.lib, self.TWO)
        self.extract()
        with self.assertRaises(SystemExit) as e:
            self.calibre("--words-column", "#count")
        self.assertIn("#count", str(e.exception.code))

    def test_dry_run_reports_the_match_rate_and_writes_nothing(self):
        build_library(self.lib, self.TWO + [book("The Way of Kings: Book One", "Brandon Sanderson")])
        self.round()
        build_library(self.lib, self.TWO + [book("The Way of Kings: Book One", "Brandon Sanderson"),
                                            book("Elantris", "Brandon Sanderson")])
        before = {p: p.read_bytes() for p in [*self.data.iterdir(), *self.seed.iterdir()]}
        self.fetched.clear()
        self.assertEqual(self.calibre("--dry-run"), 0)
        self.assertEqual({p: p.read_bytes() for p in [*self.data.iterdir(), *self.seed.iterdir()]}, before)
        self.assertEqual(self.fetched, [])
        self.assertIn("match rate", self.output)
        self.assertRegex(self.output, r"(?m)^\s*matched\s+1\b")
        self.assertRegex(self.output, r"(?m)^\s*proposed\s+1\b")
        self.assertRegex(self.output, r"(?m)^\s*unmatched\s+2\b")
        # What changed is shown too, and still nothing is written.
        self.assertIn("added    Elantris", self.output)
        # Hardcover isn't asked in a dry run, so no count of its differences is claimed.
        self.assertNotIn("Hardcover has differently", self.output)

    def test_dry_run_on_a_fresh_checkout_creates_no_sidecar(self):
        build_library(self.lib, self.TWO)
        self.extract()
        self.assertEqual(self.calibre("--dry-run"), 0)
        self.assertFalse(self.books_csv.exists())


# --------------------------------------------------------------------------
# AC-3: re-runnable, Calibre the source of truth, every disagreement reported
# --------------------------------------------------------------------------

class Rerun(Case):
    FIRST = [book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy", words=220000,
                  read=1, date="2021-03-20 04:00:00+00:00"),
             book("The Way of Kings", "Brandon Sanderson", words=383389)]

    def test_a_book_added_between_runs_appends_exactly_its_own_row(self):
        build_library(self.lib, self.FIRST)
        self.round()
        before = self.books_csv.read_text(encoding="utf-8")
        build_library(self.lib, self.FIRST + [book("Elantris", "Brandon Sanderson", series="Elantris",
                                                   words=200000, read=1, date="2020-01-05 05:00:00+00:00")])
        self.round()
        text = self.books_csv.read_text(encoding="utf-8")
        self.assertTrue(text.startswith(before))
        added = list(csv.reader(io.StringIO(text[len(before):])))
        self.assertEqual([a[:2] for a in added], [["Elantris", "Brandon Sanderson"]])
        self.assertIn("1 added, 0 removed, 0 renamed, 0 changed", self.output)
        self.assertIn("added    Elantris — Brandon Sanderson", self.output)

    def test_a_book_changed_in_calibre_is_rewritten_in_place_and_reported(self):
        build_library(self.lib, self.FIRST)
        self.round()
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="Mistborn Era One", words=230000,
                                      read=1, date="2021-04-02 04:00:00+00:00"),
                                 book("The Way of Kings", "Brandon Sanderson", words=383389)])
        self.round()
        self.assertEqual([r["title"] for r in self.rows(self.books_csv)], ["Mistborn", "The Way of Kings"])
        row = self.calibre_row("Mistborn")
        self.assertEqual((row["words"], row["series"], row["date_read"]), ("230000", "Mistborn Era One", "2021-04-02"))
        self.assertIn("changed  Mistborn — Brandon Sanderson: words 220000 -> 230000; "
                      "series The Final Empire Trilogy -> Mistborn Era One; "
                      "date_read 2021-03-20 -> 2021-04-02", self.output)
        # Calibre's new values load.
        self.assertEqual(self.series_of("Mistborn"), ("Mistborn Era One", "1.0"))
        self.assertEqual(self.book_by_title("Mistborn")["word_count"], "230000")
        self.assertEqual(self.status_of("Mistborn")["finished_on"], "2021-04-02")

    def test_a_book_removed_from_calibre_loses_its_row_and_is_reported(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.status_of("Warbreaker")["status"], "read")
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual([r["title"] for r in self.rows(self.books_csv)], ["Mistborn"])
        self.assertIn("removed  Warbreaker — Brandon Sanderson", self.output)
        self.assertNotIn("Warbreaker", [b["title"] for b in self.seed_rows("books")])
        self.assertEqual(self.seed_rows("read_events"), [])

    def test_a_rename_in_calibre_is_reported_as_one(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        build_library(self.lib, [book("Warbreaker (Tenth Anniversary)", "Brandon Sanderson"),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        # The same Calibre id: a rename for certain (task 1.18b), no `?`.
        self.assertIn("renamed  Warbreaker -> Warbreaker (Tenth Anniversary) — Brandon Sanderson", self.output)
        self.assertIn("0 added, 0 removed, 1 renamed, 0 changed", self.output)

    def test_with_no_calibre_id_yet_a_rename_is_still_guessed(self):
        """A sidecar from before 1.18b has no calibre_id: near titles by one
        author are a likely rename, and its missing columns are no change."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", universe=("Cosmere", 1)),
                                 book("Mistborn", "Brandon Sanderson", pages=541)])
        self.round()
        old = [c for c in ex.CALIBRE_BOOKS_COLUMNS if c not in
               ("calibre_id", "pages", "superseries", "superseries_index", "subseries", "subseries_index",
                "genres")]
        rows = [{c: r[c] for c in old} for r in self.rows(self.books_csv)]
        self.write_rows(self.books_csv, rows)
        build_library(self.lib, [book("Warbreaker (Tenth Anniversary)", "Brandon Sanderson", universe=("Cosmere", 1)),
                                 book("Mistborn", "Brandon Sanderson", pages=541)])
        self.calibre("--dry-run")
        self.assertIn("renamed? Warbreaker -> Warbreaker (Tenth Anniversary) — Brandon Sanderson", self.output)
        self.assertIn("0 added, 0 removed, 1 renamed, 0 changed", self.output)

    def test_a_count_within_ten_percent_replaces_the_workbooks_quietly(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", words=220000),
                                 book("The Way of Kings", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.book_by_title("Mistborn")["word_count"], "220000")
        self.assertNotIn("calibre replaced a word count", self.change_reasons())

    def test_a_different_workbook_series_is_replaced_and_reported(self):
        self.workbook = build_books([("Mistborn", "Brandon Sanderson", "Mistborn #1", "Fantasy", None)])
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy", index=1.0),
                                 book("Warbreaker", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.series_of("Mistborn"), ("The Final Empire Trilogy", "1.0"))
        self.assertEqual(self.changed("calibre replaced a series"),
                         ["Mistborn: Mistborn #1 -> Calibre's The Final Empire Trilogy #1"])

    def test_a_series_calibre_emptied_is_dropped_unless_followed(self):
        """Every book of the workbook's `Xelee Sequence` takes Calibre's
        `Xeelee Sequence`: the misspelling leaves book_series. A followed one
        stays, and is reported."""
        self.workbook = build_books([("Raft", "Stephen Baxter", "Xelee Sequence #1", "SF", None)])
        build_library(self.lib, [book("Raft", "Stephen Baxter", series="Xeelee Sequence", index=1.0),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual([s["name"] for s in self.seed_rows("book_series")], ["Xeelee Sequence"])

        self.workbook = build_books([("Raft", "Stephen Baxter", "Xelee Sequence #1", "SF", None)],
                                    series=[("Xelee Sequence", 4)])
        self.round()
        self.assertEqual(sorted(s["name"] for s in self.seed_rows("book_series")),
                         ["Xeelee Sequence", "Xelee Sequence"])
        self.assertEqual(self.reported("followed series has no books"),
                         ["Xelee Sequence: Calibre gave every book of it another series; fix the "
                          "workbook's Series tab, or the series in Calibre"])

    def test_the_same_workbook_series_is_not_reported(self):
        self.workbook = build_books([("Mistborn", "Brandon Sanderson", "Mistborn Saga #1", "Fantasy", None)])
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="Mistborn Saga", index=1.0),
                                 book("Warbreaker", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.series_of("Mistborn"), ("Mistborn Saga", "1.0"))
        self.assertNotIn("calibre replaced a series", self.change_reasons())

    def test_an_index_hardcover_disagrees_with_fills_calibres_and_is_reported(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson",
                                      series="The Stormlight Archive", index=2.0),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.series_of("The Way of Kings"), ("The Stormlight Archive", "2.0"))
        self.assertEqual(self.calibre_row("The Way of Kings")["hardcover"], "The Stormlight Archive #1")
        self.assertEqual(self.changed("hardcover series differs"),
                         ["The Way of Kings: Calibre's The Stormlight Archive #2 loaded, "
                          "Hardcover has The Stormlight Archive #1"])

    def test_no_hardcover_series_fills_and_reports_nothing(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", series="Nalthis"),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.series_of("Warbreaker"), ("Nalthis", "1.0"))
        self.assertEqual(self.calibre_row("Warbreaker")["hardcover"], "")
        self.assertNotIn("hardcover series differs", self.change_reasons())

    def test_a_merge_takes_calibres_spelling_and_folds_the_book_in(self):
        build_library(self.lib, [book("The Way of Kings: Book One", "Brandon Sanderson", words=383389),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.decide_calibre_pair("merge")
        self.round()
        self.assertNotIn("The Way of Kings", [b["title"] for b in self.seed_rows("books")])
        self.assertEqual(self.book_by_title("The Way of Kings: Book One")["word_count"], "383389")
        self.assertEqual(self.status_of("The Way of Kings: Book One")["status"], "to_read")
        self.assertRegex(self.output, r"(?m)^\s*matched\s+2\b")

    def write_review(self, *rows):
        with self.book_review.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.BOOK_REVIEW_COLUMNS)
            w.writeheader()
            w.writerows({c: "" for c in ex.BOOK_REVIEW_COLUMNS} | r for r in rows)

    def test_a_calibre_book_under_a_merged_away_author_joins_the_kept_author(self):
        """The owner merged `Brandon Sandersen` into `Brandon Sanderson`: a book
        only Calibre has, spelled the old way, is created under the kept author,
        so the merged-away spelling never becomes a row (D-68)."""
        self.write_review({"kind": "author", "a": "Brandon Sanderson", "b": "Brandon Sandersen",
                           "reason": "similar", "keep": "Brandon Sanderson", "decision": "merge"})
        build_library(self.lib, [book("Warbreaker", "Brandon Sandersen"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual([a["name"] for a in self.seed_rows("authors")], ["Brandon Sanderson"])
        names = {a["id"]: a["name"] for a in self.seed_rows("authors")}
        self.assertEqual(names[self.book_by_title("Warbreaker")["author_id"]], "Brandon Sanderson")

    def test_a_proposal_against_a_renamed_workbook_book_is_kept(self):
        """An `open library` merge (1.14's, decided; the fixture's row) renamed
        the workbook's `Edgedancer Novella` to `Edgedancer`; Calibre's
        `Edgedancers` is proposed against the new spelling, and the row stays
        until it is decided, holding the book."""
        self.workbook = build_books([("Edgedancer Novella", "Brandon Sanderson", None, "Fantasy", None)])
        self.write_review(next(r for r in before_6_19("book_review")[1] if r["a"] == "Edgedancer Novella"))
        build_library(self.lib, [book("Edgedancers", "Brandon Sanderson"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.round()
        calibre_rows = [r for r in self.rows(self.book_review) if r["reason"] == "calibre"]
        self.assertEqual([(r["a"], r["b"]) for r in calibre_rows], [("Edgedancer", "Edgedancers")])
        self.assertNotIn("Edgedancers", [b["title"] for b in self.seed_rows("books")])

    def test_calibres_book_type_replaces_the_workbooks_and_is_reported(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", kind="Fan Fiction"),
                                 book("Warbreaker", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.book_by_title("Mistborn")["book_type"], "Fan Fiction")
        self.assertEqual(self.changed("calibre replaced a book type"), ["Mistborn: Novel -> Calibre's Fan Fiction"])

    def test_what_calibre_overrode_is_apart_from_what_needs_a_decision(self):
        """D-93: unresolved.csv lists only what waits on the owner."""
        build_library(self.lib, [book("The Way of Kings: Book One", "Brandon Sanderson"),
                                 book("Mistborn", "Brandon Sanderson", words=300000,
                                      series="The Final Empire Trilogy", index=1.0)])
        self.round()
        self.assertEqual({u["reason"] for u in self.unresolved if u["table"] == "calibre_books"},
                         {"calibre book held for review"})
        self.assertEqual(sorted(set(self.change_reasons())),
                         ["calibre replaced a word count", "hardcover series differs"])
        for reason in ("calibre replaced a book type", "calibre replaced a word count",
                       "calibre replaced a series", "hardcover series differs"):
            self.assertNotIn(reason, self.reasons())

    def test_a_held_book_says_its_read_waits_too(self):
        build_library(self.lib, [book("The Way of Kings: Book One", "Brandon Sanderson", read=1,
                                      date="2023-08-02 04:00:00+00:00"),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        [detail] = self.reported("calibre book held for review")
        self.assertIn("its read of 2023-08-02 waits too", detail)

    def test_a_separate_decision_creates_the_calibre_book(self):
        build_library(self.lib, [book("The Way of Kings: Book One", "Brandon Sanderson"),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.decide_calibre_pair("separate")
        self.round()
        self.assertEqual(self.status_of("The Way of Kings: Book One")["status"], "unlisted")
        self.assertEqual(self.status_of("The Way of Kings")["status"], "to_read")
        self.assertEqual(len([r for r in self.rows(self.book_review) if r["reason"] == "calibre"]), 1)


# --------------------------------------------------------------------------
# AC-4: reads
# --------------------------------------------------------------------------

class Reads(Case):

    def test_a_book_already_read_gets_no_second_read(self):
        """Two Calibre records of one book: the near spelling is merged into
        the workbook's, so both reads land on it. The first loads; the second
        is reported, not merged."""
        build_library(self.lib, [
            book("The Way of Kings", "Brandon Sanderson", read=1, date="2021-03-20 04:00:00+00:00"),
            book("The Way of Kings: Book One", "Brandon Sanderson", read=1, date="2023-08-02 04:00:00+00:00")])
        self.round()
        self.decide_calibre_pair("merge", keep="The Way of Kings")
        self.round()
        bid = self.book_by_title("The Way of Kings")["id"]
        events = [e for e in self.seed_rows("read_events") if e["book_id"] == bid]
        self.assertEqual([e["finished_on"] for e in events], ["2021-03-20"])
        self.assertIn("calibre read for a book already read", self.reasons())

    def test_a_year_only_date_is_july_first_approximate(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1,
                                      date="2019-01-01 05:00:00+00:00"),
                                 book("Mistborn", "Brandon Sanderson")], date_format="yyyy")
        self.round()
        row = self.calibre_row("Warbreaker")
        self.assertEqual((row["date_read"], row["precision"]), ("2019", "approximate"))
        event = self.seed_rows("read_events")[0]
        self.assertEqual((event["finished_on"], event["finished_on_precision"]), ("2019-07-01", "approximate"))

    def test_a_month_format_keeps_the_stored_day_as_approximate(self):
        """The owner's `MMM yyyy` column (D-88)."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1,
                                      date="2022-05-08 04:00:00+00:00"),
                                 book("Mistborn", "Brandon Sanderson")], date_format="MMM yyyy")
        self.round()
        event = self.seed_rows("read_events")[0]
        self.assertEqual((event["finished_on"], event["finished_on_precision"]), ("2022-05-08", "approximate"))

    def test_calibres_iso_format_is_a_full_date(self):
        """`iso` is Calibre's special format for a full ISO date: no `d` in it,
        and still a day."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1,
                                      date="2022-05-08 04:00:00+00:00"),
                                 book("Mistborn", "Brandon Sanderson")], date_format="iso")
        self.round()
        row = self.calibre_row("Warbreaker")
        self.assertEqual((row["date_read"], row["precision"]), ("2022-05-08", "exact"))

    def test_a_date_is_its_eastern_day(self):
        """Calibre stores UTC; 03:00 UTC on the 9th is the evening of the 8th in New York (D-67)."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1,
                                      date="2022-05-09 03:00:00+00:00"),
                                 book("Mistborn", "Brandon Sanderson", read=1,
                                      date="0101-01-01 00:00:00+00:00")])
        self.round()
        self.assertEqual({r["title"]: (r["date_read"], r["precision"]) for r in self.rows(self.books_csv)},
                         {"Warbreaker": ("2022-05-08", "exact"), "Mistborn": ("", "none")})

    def test_a_created_book_calibre_has_read_loads_read_with_its_date(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1,
                                      date="2022-05-08 04:00:00+00:00"),
                                 book("Elantris", "Brandon Sanderson")])
        self.round()
        status = self.status_of("Warbreaker")
        self.assertEqual((status["status"], status["finished_on"], status["finished_on_precision"]),
                         ("read", "2022-05-08", "exact"))

    def test_a_created_book_calibre_hasnt_read_loads_unlisted(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=0),
                                 book("Elantris", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.status_of("Warbreaker")["status"], "unlisted")
        self.assertEqual(self.status_of("Elantris")["status"], "unlisted")
        self.assertEqual(self.seed_rows("read_events"), [])

    def test_a_read_with_no_date_loads_with_precision_none(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", read=1),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        event = self.seed_rows("read_events")[0]
        self.assertEqual((event["finished_on"], event["finished_on_precision"]), ("", "none"))


# --------------------------------------------------------------------------
# AC-5, AC-6 and what comes in
# --------------------------------------------------------------------------

class Shape(Case):

    def test_books_csv_header_adds_only_1_18b_columns(self):
        """1.18 added no column; 1.18b adds the four the loaders copy (D-90);
        4.5 drops the workbook's genre (TASK-089, D-98)."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        with (self.seed / "books.csv").open(newline="", encoding="utf-8") as fh:
            header = next(csv.reader(fh))
        self.assertEqual(header, ["id", "title", "author_id", "series_id", "series_position",
                                  "book_type", "word_count", "word_count_source", "published_year",
                                  "page_count", "cover_url", "hardcover_id", "universe_id",
                                  "universe_position", "subseries_id", "subseries_position", "calibre_id"])

    def test_the_temp_copy_is_outside_the_repo_and_removed(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson"), book("Mistborn", "Brandon Sanderson")])
        self.extract()
        made = []
        real = cal.tempfile.mkdtemp

        def mkdtemp(*a, **k):
            made.append(Path(real(*a, **k)))
            return str(made[-1])

        with mock.patch.object(cal.tempfile, "mkdtemp", mkdtemp):
            self.assertEqual(self.calibre(), 0)
        self.assertEqual(len(made), 1)
        self.assertFalse(made[0].resolve().is_relative_to(REPO), made[0])
        self.assertFalse(made[0].exists())

    def test_tags_and_isbn_are_kept_and_comments_are_not(self):
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", isbn="9780765320308",
                                      tags=("Fantasy", "Standalone")),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        row = self.calibre_row("Warbreaker")
        self.assertEqual((row["isbn"], row["tags"]), ("9780765320308", "Fantasy; Standalone"))
        self.assertNotIn("comments", row)
        self.assertNotIn("About Warbreaker", self.books_csv.read_text(encoding="utf-8"))

    def test_records_carry_the_comments_as_a_plain_summary_for_the_sync(self):
        """Task 3.5 (TASK-078): the sync's summary; a library with no comments table reads none."""
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson")])
        db = sqlite3.connect(self.lib / "metadata.db")
        db.execute("INSERT INTO books (title, series_index) VALUES ('Elantris', 1)")
        db.commit()
        db.close()
        cols = {"words": "#words", "date": "#date_read", "read": None, "type": None, "superseries": None,
                "subseries": None, "pages": None, "genre": None}
        with mock.patch("sys.stdout"):
            recs = {r["title"]: r for r in cal.read_library(self.lib / "metadata.db", cols)}
        self.assertEqual(recs["Warbreaker"]["summary"], "About Warbreaker")
        self.assertIsNone(recs["Elantris"]["summary"])
        db = sqlite3.connect(self.lib / "metadata.db")
        db.execute("DROP TABLE comments")
        db.commit()
        db.close()
        with mock.patch("sys.stdout"):
            recs = cal.read_library(self.lib / "metadata.db", cols)
        self.assertEqual([r["summary"] for r in recs], [None, None])

    def test_summary_text_is_paragraphs_without_markup(self):
        html = ('<div>\n<p>Two <b>sisters</b>,&nbsp;one   city.\n  A god&#8217;s return.</p>'
                '<p>Line one<br/>Line two</p><script>x()</script><ul><li>A</li><li>B &amp; C</li></ul></div>')
        self.assertEqual(cal.summary_text(html),
                         "Two sisters, one city. A god’s return.\n\nLine one\nLine two\n\nA\n\nB & C")
        self.assertEqual(cal.summary_text("Typed plainly.\r\nSecond line.\r\n\r\n\r\nNew paragraph."),
                         "Typed plainly.\nSecond line.\n\nNew paragraph.")
        for empty in (None, "", "   ", "<div><p> </p><br></div>"):
            self.assertIsNone(cal.summary_text(empty), repr(empty))

    def test_an_isbn_hardcover_finds_is_confirmed(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive",
                                      isbn="9780765326355"),
                                 book("Mistborn", "Brandon Sanderson", isbn="9999999999999",
                                      series="Mistborn Saga")])
        self.round()
        self.assertEqual({r["title"]: r["confirmed"] for r in self.rows(self.books_csv)},
                         {"The Way of Kings": "series;series_index;isbn", "Mistborn": "series;series_index"})

    def test_a_comic_is_skipped_and_fan_fiction_comes_in_as_fan_fiction(self):
        build_library(self.lib, [book("Saga Volume 1", "Brian K. Vaughan", kind="Comic", read=1),
                                 book("A Fic", "Someone", kind="Fan Fiction")])
        self.round()
        self.assertNotIn("Saga Volume 1", [b["title"] for b in self.seed_rows("books")])
        self.assertNotIn("Saga Volume 1", self.books_csv.read_text(encoding="utf-8"))
        self.assertEqual(self.seed_rows("read_events"), [])
        self.assertEqual(self.book_by_title("A Fic")["book_type"], "Fan Fiction")
        self.assertIn("Saga Volume 1", self.output)

    def test_a_book_by_two_authors_matches_on_either(self):
        self.workbook = build_books([("Good Omens", "Neil Gaiman", None, "Fantasy", None)])
        build_library(self.lib, [book("Good Omens", "Terry Pratchett", "Neil Gaiman", words=110000),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.book_by_title("Good Omens")["word_count"], "110000")
        self.assertEqual([b["title"] for b in self.seed_rows("books")].count("Good Omens"), 1)

    def test_one_title_under_another_author_is_a_review_row_keeping_calibres_author(self):
        self.workbook = build_books([("Dune", "Frank Herbert", None, "SF", None)])
        build_library(self.lib, [book("Dune", "Brian Herbert"), book("Mistborn", "Brandon Sanderson")])
        self.round()
        rows = [r for r in self.rows(self.book_review) if r["reason"] == "calibre"]
        self.assertEqual([(r["a"], r["a_author"], r["b"], r["b_author"], r["keep"]) for r in rows],
                         [("Dune", "Frank Herbert", "Dune", "Brian Herbert", "Brian Herbert")])

    def test_a_dropped_connection_skips_one_book_and_asks_about_the_next(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy"),
                                 book("Warbreaker", "Brandon Sanderson", series="Nalthis")])
        self.extract()
        real = self.fake_fetch

        def once(_api, query, variables, attempt=1):
            if not self.fetched:
                self.fetched.append(variables)
                raise eb.urllib.error.URLError("[WinError 10054] connection forcibly closed")
            return real(query, variables, attempt)

        with mock.patch.object(self, "fake_fetch", once):
            self.assertEqual(self.calibre(), 0)
        self.assertEqual(len(self.fetched), 2)
        self.assertEqual(self.calibre_row("Mistborn")["hardcover"], "")
        self.assertIn("1 series not checked", self.output)

    def test_failures_in_a_row_stop_the_lookups_and_still_write_the_rest(self):
        """Hardcover drops every connection: after MAX_FAILURES books in a
        row the rest go unchecked without asking, and the sidecar is written."""
        build_library(self.lib, [book(f"Book {n}", "Brandon Sanderson", series="Cosmere") for n in range(4)]
                      + [book("Warbreaker", "Brandon Sanderson", series="Nalthis", read=1)])
        self.extract()

        def dropped(_api, query, variables, attempt=1):
            self.fetched.append(variables)
            raise eb.urllib.error.URLError("[WinError 10054] connection forcibly closed")

        buf = io.StringIO()
        with mock.patch.object(eb.Hardcover, "_fetch", dropped), \
             mock.patch.dict(os.environ, {eb.TOKEN_VAR: "test-token"}), redirect_stdout(buf):
            self.assertEqual(cal.main(self.argv()), 0)
        self.assertEqual(len(self.fetched), cal.MAX_FAILURES)
        self.assertEqual(len(self.rows(self.books_csv)), 5)
        self.assertIn("5 series not checked", buf.getvalue())

    def test_offline_checks_nothing_new_and_keeps_what_it_knew(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy"),
                                 book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive")])
        self.round()
        before = self.sidecars()
        self.assertEqual(self.calibre_row("Mistborn")["hardcover"], "Mistborn Saga #1")
        self.dir.joinpath("cache.sqlite").unlink()
        self.fetched.clear()
        self.assertEqual(self.calibre("--offline"), 0)
        self.assertEqual(self.fetched, [])
        self.assertEqual(self.sidecars(), before)

    def test_isbns_are_asked_first_many_to_a_request_and_only_the_rest_searched(self):
        """Task 1.14b AC-5: the series check asks Hardcover, and nothing else
        (every real request fails the test), the ISBNs in one request."""
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive",
                                      isbn="9780765326355"),
                                 book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy",
                                      isbn="9999999999999")])
        self.extract()
        self.assertEqual(self.calibre(), 0)
        self.assertEqual(self.fetched[0], {"isbn13": ["9780765326355", "9999999999999"], "isbn10": []})
        self.assertEqual([v["query"] for v in self.fetched[1:]], ["Mistborn Brandon Sanderson"])
        self.extract()
        self.assertEqual(self.changed("hardcover series differs"),
                         ["Mistborn: Calibre's The Final Empire Trilogy #1 loaded, Hardcover has Mistborn Saga #1"])

    def test_without_the_token_the_check_reads_the_cache_only(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="The Final Empire Trilogy")])
        self.extract()
        self.assertEqual(self.calibre(token=None), 0)
        self.assertEqual(self.fetched, [])
        self.assertIn("HARDCOVER_API_TOKEN is not set", self.output)
        self.assertEqual(len(self.rows(self.books_csv)), 1)
        # What a run with the token cached is used without it.
        self.assertEqual(self.calibre(), 0)
        self.fetched.clear()
        self.assertEqual(self.calibre(token=None), 0)
        self.assertEqual(self.fetched, [])
        self.assertEqual(self.calibre_row("Mistborn")["hardcover"], "Mistborn Saga #1")


# --------------------------------------------------------------------------
# Task 1.18b (D-90): universes, subseries, page counts and the Calibre id
# --------------------------------------------------------------------------

class Groupings(Case):
    """1.18b's **Check:**, one test per bullet: 1.18's fixture given
    `#superseries`, `#subseries` and `#pages` columns."""

    def universe_of(self, title: str) -> tuple[str, str]:
        b = self.book_by_title(title)
        return b["universe_id"], b["universe_position"]

    def follows(self) -> list[str]:
        return [r["universe_id"] for r in self.seed_rows("universe_follows")]

    def test_a_superseries_loads_its_universe_and_the_tab_only_follows(self):
        """The Cosmere tab lists The Way of Kings and Warbreaker. Calibre puts
        The Way of Kings and Mistborn in Cosmere, at 3 and 1, and gives
        Warbreaker no superseries: Calibre's membership loads and the tab only
        follows. Since the tab loads no books (owner, 2026-12-01) it claims no
        membership either, so Warbreaker is no unresolved row."""
        self.workbook = build_books(MASTER, {"Cosmere": tab("The Way of Kings", "Warbreaker")})
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", universe=("Cosmere", 3)),
                                 book("Mistborn", "Brandon Sanderson", universe=("Cosmere", 1)),
                                 book("Warbreaker", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.universe_of("The Way of Kings"), ("cosmere", "3.0"))
        self.assertEqual(self.universe_of("Mistborn"), ("cosmere", "1.0"))
        self.assertEqual(self.universe_of("Warbreaker"), ("", ""))
        self.assertEqual(self.seed_rows("book_universes"), [{"id": "cosmere", "name": "Cosmere"}])
        self.assertEqual(self.follows(), ["cosmere"])
        self.assertEqual(self.reported("workbook universe calibre doesn't share"), [])

    def test_a_subseries_loads_under_its_series_with_its_position(self):
        build_library(self.lib, [book("Guards! Guards!", "Terry Pratchett", series="Discworld", index=8.0,
                                      subseries=("City Watch", 1)),
                                 book("Mort", "Terry Pratchett", series="Discworld", index=4.0)])
        self.round()
        self.assertEqual(self.seed_rows("book_subseries"),
                         [{"id": "city-watch", "name": "City Watch", "series_id": "discworld"}])
        guards, mort = self.book_by_title("Guards! Guards!"), self.book_by_title("Mort")
        self.assertEqual((guards["series_id"], guards["subseries_id"], guards["subseries_position"]),
                         ("discworld", "city-watch", "1.0"))
        self.assertEqual((mort["subseries_id"], mort["subseries_position"]), ("", ""))

    def test_a_details_count_beats_calibres_pages_which_fill_a_book_with_none(self):
        """1.14c (D-130, amending D-90): a hand row's count and Hardcover's
        beat Calibre's #pages, which fills a book the sidecar gives none."""
        self.details = self.data / "book_details.csv"
        self.write_rows(self.details, [
            {"title": "The Way of Kings", "author": "Brandon Sanderson", "hardcover_id": "",
             "page_count": "1007", "cover_url": "", "published_year": "2010", "source": "hand"},
            {"title": "Mistborn", "author": "Brandon Sanderson", "hardcover_id": "369692",
             "page_count": "541", "cover_url": "", "published_year": "2006", "source": "hardcover"}])
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", pages=1258),
                                 book("Mistborn", "Brandon Sanderson", pages=700),
                                 book("Warbreaker", "Brandon Sanderson", pages=650)])
        self.round()
        self.assertEqual(self.book_by_title("The Way of Kings")["page_count"], "1007")
        self.assertEqual(self.book_by_title("Mistborn")["page_count"], "541")
        self.assertEqual(self.book_by_title("Warbreaker")["page_count"], "650")
        self.assertEqual(self.book_by_title("Mistborn")["hardcover_id"], "369692")
        self.assertEqual(self.book_by_title("Mistborn")["word_count"], "214000")

    def test_every_calibre_book_loads_its_id_and_a_renamed_book_stays_one_book(self):
        """Mistborn is the workbook's; Warbreaker only Calibre's. Both are
        renamed in Calibre between two runs, keeping their Calibre ids."""
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson"),
                                 book("The Way of Kings", "Brandon Sanderson"),
                                 book("Warbreaker", "Brandon Sanderson")])
        self.round()
        self.assertEqual({b["title"]: b["calibre_id"] for b in self.seed_rows("books")},
                         {"Mistborn": "1", "The Way of Kings": "2", "Warbreaker": "3"})

        build_library(self.lib, [book("Mistborn: The Final Empire", "Brandon Sanderson"),
                                 book("The Way of Kings", "Brandon Sanderson"),
                                 book("Warbreaker (Tenth Anniversary)", "Brandon Sanderson")])
        self.round()
        self.assertEqual({b["title"]: b["calibre_id"] for b in self.seed_rows("books")},
                         {"Mistborn: The Final Empire": "1", "The Way of Kings": "2",
                          "Warbreaker (Tenth Anniversary)": "3"})
        # Still the workbook's book: its status is the workbook's, not Unlisted.
        self.assertEqual(self.status_of("Mistborn: The Final Empire")["status"], "to_read")
        self.assertEqual(self.status_of("Warbreaker (Tenth Anniversary)")["status"], "unlisted")
        self.assertIn("renamed  Mistborn -> Mistborn: The Final Empire — Brandon Sanderson", self.output)
        self.assertIn("renamed  Warbreaker -> Warbreaker (Tenth Anniversary) — Brandon Sanderson", self.output)
        renames = [r for r in self.rows(self.book_review) if r["reason"] == ex.CALIBRE_RENAME]
        self.assertEqual([(r["a"], r["b"], r["keep"], r["decision"]) for r in renames],
                         [("Mistborn", "Mistborn: The Final Empire", "Mistborn: The Final Empire", "merge")])
        self.assertNotIn("stale review", self.reasons())
        self.assertEqual([r["title"] for r in self.rows(self.missing)], [])

    def test_a_book_renamed_back_in_calibre_takes_its_first_title_again(self):
        """Mistborn -> Mistborn: The Final Empire -> Mistborn: the rename row
        turns round in place, and the book is the workbook's Mistborn again."""
        for title in ("Mistborn", "Mistborn: The Final Empire", "Mistborn"):
            build_library(self.lib, [book(title, "Brandon Sanderson"), book("The Way of Kings", "Brandon Sanderson")])
            self.round()
        self.assertEqual(self.book_by_title("Mistborn")["calibre_id"], "1")
        self.assertEqual(self.status_of("Mistborn")["status"], "to_read")
        renames = [r for r in self.rows(self.book_review) if r["reason"] == ex.CALIBRE_RENAME]
        self.assertEqual([(r["a"], r["b"], r["keep"], r["decision"]) for r in renames],
                         [("Mistborn: The Final Empire", "Mistborn", "Mistborn", "merge")])
        self.assertNotIn("stale review", self.reasons())
        before = self.sidecars()
        self.round()
        self.assertEqual(self.sidecars(), before)

    def test_a_workbook_book_calibre_lacks_is_one_missing_row_until_calibre_has_it(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.rows(self.missing), [{"title": "Mistborn", "author": "Brandon Sanderson",
                                                    "tabs": "To-Read Master List", "decision": ""}])
        self.assertEqual(len([b for b in self.seed_rows("books") if b["title"] == "Mistborn"]), 1)

        rows = self.rows(self.missing)
        rows[0]["decision"] = "keep"
        self.write_rows(self.missing, rows)
        self.round()
        self.assertEqual([r["decision"] for r in self.rows(self.missing)], ["keep"])

        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson"),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.rows(self.missing), [])
        self.assertEqual(self.book_by_title("Mistborn")["calibre_id"], "2")

    def test_a_second_run_leaves_every_sidecar_byte_identical(self):
        self.workbook = build_books(MASTER + [("Elantris", "Brandon Sanderson", None, "Fantasy", None)],
                                    {"Cosmere": tab("Warbreaker")})
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="Mistborn", index=1.0,
                                      universe=("Cosmere", 4), subseries=("Era One", 1), pages=541),
                                 book("The Way of Kings", "Brandon Sanderson", universe=("Cosmere", 9)),
                                 book("Warbreaker", "Brandon Sanderson", pages=592)])
        self.round()
        build_library(self.lib, [book("Mistborn: The Final Empire", "Brandon Sanderson", series="Mistborn",
                                      index=1.0, universe=("Cosmere", 4), subseries=("Era One", 1), pages=541),
                                 book("The Way of Kings", "Brandon Sanderson", universe=("Cosmere", 9)),
                                 book("Warbreaker", "Brandon Sanderson", pages=592)])
        self.round()
        before = self.sidecars()
        self.assertEqual(set(before), {"calibre_books.csv", "book_review.csv", "calibre_missing.csv"})
        self.assertEqual([r["title"] for r in self.rows(self.missing)], ["Elantris"])
        self.round()
        self.assertEqual(self.sidecars(), before)


class GroupingOptions(Case):
    """AC-2: the three columns by lookup name, and a library with none."""

    LIBRARY = [book("The Way of Kings", "Brandon Sanderson", series="The Stormlight Archive",
                    universe=("Cosmere", 3), subseries=("Roshar Era", 1), pages=1258),
               book("Mistborn", "Brandon Sanderson")]
    FIELDS = ("pages", "superseries", "superseries_index", "subseries", "subseries_index")

    def grouped(self) -> list[tuple]:
        return [tuple(r[f] for f in self.FIELDS) for r in self.rows(self.books_csv)]

    def test_the_three_columns_are_found_by_their_lookup_names(self):
        build_library(self.lib, self.LIBRARY)
        self.extract()
        self.assertEqual(self.calibre("--offline"), 0)
        default = self.grouped()
        self.assertEqual(default[0], ("1258", "Cosmere", "3", "Roshar Era", "1"))
        for line in ("superseries     1 books in 1 universes", "subseries       1 books in 1 subseries",
                     "pages           1"):
            self.assertIn(line, self.output)

        self.books_csv.unlink()
        build_library(self.lib, self.LIBRARY, superseries=("universe", 31), subseries=("arc", 32),
                      pages=("pagecount", 33))
        self.assertEqual(self.calibre("--offline", "--superseries-column", "#universe",
                                      "--subseries-column", "#arc", "--pages-column", "#pagecount"), 0)
        self.assertEqual(self.grouped(), default)
        self.extract()
        self.assertEqual((self.book_by_title("The Way of Kings")["universe_id"],
                          self.book_by_title("The Way of Kings")["universe_position"]), ("cosmere", "3.0"))

    def test_a_library_without_the_three_columns_fills_none_and_names_each_once(self):
        build_library(self.lib, self.LIBRARY, superseries=None, subseries=None, pages=None)
        self.round()
        for column in ("#superseries", "#subseries", "#pages"):
            self.assertEqual(self.output.count(f"no column {column}"), 1, column)
        self.assertEqual(set(self.grouped()), {("", "", "", "", "")})
        wok = self.book_by_title("The Way of Kings")
        self.assertEqual((wok["universe_id"], wok["subseries_id"], wok["page_count"], wok["calibre_id"]),
                         ("", "", "", "1"))
        self.assertEqual(self.seed_rows("book_subseries"), [])


class GroupingReports(Case):
    """AC-3: the workbook only follows universes; what Calibre doesn't share,
    and a subseries two series claim, are reported."""

    def follows(self) -> list[str]:
        return [r["universe_id"] for r in self.seed_rows("universe_follows")]

    def test_a_universe_tab_and_a_universe_group_still_follow(self):
        self.workbook = build_books(
            [("Shadow and Bone", "Leigh Bardugo", None, None, None)],
            {"Cosmere": tab("Warbreaker"),
             "Series": series_tab(("Grishaverse", "Leigh Bardugo", 8, [("Shadow and Bone", None)]))})
        build_library(self.lib, [book("Warbreaker", "Brandon Sanderson", universe=("Cosmere", 2)),
                                 book("Shadow and Bone", "Leigh Bardugo", universe=("Grishaverse", 1))])
        self.round()
        self.assertEqual(sorted(self.follows()), ["cosmere", "grishaverse"])
        self.assertEqual(self.book_by_title("Shadow and Bone")["universe_id"], "grishaverse")
        self.assertNotIn("workbook universe calibre doesn't share", self.reasons())
        self.assertNotIn("followed universe has no books", self.reasons())

    def test_a_series_group_naming_a_calibre_superseries_is_a_follow(self):
        """Malazan is no UNIVERSE_GROUPS entry: Calibre's superseries names it."""
        self.workbook = build_books([("Gardens of the Moon", "Steven Erikson", None, None, None)],
                                    {"Series": series_tab(("Malazan", "Steven Erikson", 18, []))})
        build_library(self.lib, [book("Gardens of the Moon", "Steven Erikson", universe=("Malazan", 1))])
        self.round()
        self.assertEqual(self.follows(), ["malazan"])
        self.assertNotIn("Series-tab group matches nothing", self.reasons())

    def test_a_completion_tab_loads_no_book_and_follows_what_only_calibre_has(self):
        """Owner, 2026-12-01, at the books cutover: the Dresden and Stephen King
        tabs load no books. Storm Front and Carrie load from Calibre; the
        Dresden short story only the tab lists is no book. The tabs still follow
        The Dresden Files and Stephen King, which only Calibre's books name."""
        self.workbook = build_books([], {
            "Dresden": tab("Storm Front", "Backup", series=["The Dresden Files #1", "The Dresden Files #10.5"]),
            "Stephen King": tab("Carrie")})
        build_library(self.lib, [book("Storm Front", "Jim Butcher", series="The Dresden Files", index=1.0),
                                 book("Carrie", "Stephen King")])
        self.round()
        self.assertEqual(sorted(b["title"] for b in self.seed_rows("books")), ["Carrie", "Storm Front"])
        self.assertEqual(self.series_of("Storm Front"), ("The Dresden Files", "1.0"))
        self.assertEqual([r["series_id"] for r in self.seed_rows("series_follows")], ["the-dresden-files"])
        self.assertEqual([r["author_id"] for r in self.seed_rows("author_follows")], ["stephen-king"])
        self.assertNotIn("tab follows nothing", self.reasons())
        self.assertEqual([r["title"] for r in self.rows(self.missing)], [])

    def test_a_followed_universe_calibre_gives_no_book_is_one_unresolved_row(self):
        self.workbook = build_books([], {"Riordanverse": tab("The Lightning Thief", "The Sea of Monsters")})
        build_library(self.lib, [book("The Lightning Thief", "Rick Riordan"),
                                 book("The Sea of Monsters", "Rick Riordan")])
        self.round()
        self.assertEqual(self.follows(), ["riordanverse"])
        self.assertEqual(self.seed_rows("book_universes"), [{"id": "riordanverse", "name": "Riordanverse"}])
        self.assertEqual(self.reported("followed universe has no books"),
                         ["Riordanverse: Calibre gives no book this superseries; set #superseries in "
                          "Calibre, or stop following it in the workbook"])

    def test_one_subseries_under_two_series_is_one_row_and_the_books_keep_their_series(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="Mistborn", index=1.0,
                                      subseries=("Era One", 1)),
                                 book("Elantris", "Brandon Sanderson", series="Elantris", index=1.0,
                                      subseries=("Era One", 1)),
                                 book("The Emperor's Soul", "Brandon Sanderson", series="Elantris", index=1.5,
                                      subseries=("Era One", 2))])
        self.round()
        self.assertEqual(self.reported("subseries under two series"),
                         ["Era One: kept under Mistborn; the books of Elantris keep their series, "
                          "with no subseries. Rename one in Calibre"])
        for title in ("Elantris", "The Emperor's Soul"):
            b = self.book_by_title(title)
            self.assertEqual((b["series_id"], b["subseries_id"], b["subseries_position"]), ("elantris", "", ""))
        self.assertEqual(self.book_by_title("Mistborn")["subseries_id"], "era-one")

    def test_a_second_calibre_book_on_one_book_loads_nothing(self):
        """book_review.csv merges Calibre's `Mistborn Two` into Mistborn: the
        second Calibre book's series, subseries, pages and read load nothing,
        so no subseries is left under a series the book no longer has."""
        self.write_rows(self.book_review, [{
            "kind": "book", "a": "Mistborn", "b": "Mistborn Two", "a_author": "Brandon Sanderson",
            "b_author": "Brandon Sanderson", "a_tabs": "", "b_tabs": "Calibre", "reason": "similar",
            "similarity": "0.60", "keep": "Mistborn", "decision": "merge"}])
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", series="Mistborn", index=1.0,
                                      subseries=("Era One", 1), pages=541),
                                 book("Mistborn Two", "Brandon Sanderson", series="Other", index=2.0,
                                      subseries=("Other Era", 1), pages=999, read=1,
                                      date="2024-03-05 12:00:00+00:00")])
        self.round()
        b = self.book_by_title("Mistborn")
        self.assertEqual((b["calibre_id"], b["series_id"], b["subseries_id"], b["page_count"]),
                         ("1", "mistborn", "era-one", "541"))
        self.assertEqual([s["id"] for s in self.seed_rows("book_subseries")], ["era-one"])
        self.assertNotIn("other", [s["id"] for s in self.seed_rows("book_series")])
        self.assertEqual(self.seed_rows("read_events"), [])
        self.assertEqual(self.reported("two calibre books for one book"),
                         ["Mistborn: Calibre id 1 kept, 2 (Mistborn Two) not loaded; merge them in "
                          "Calibre, or separate them in book_review.csv"])

    def test_a_subseries_with_no_series_is_reported_and_not_loaded(self):
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", subseries=("Era One", 1))])
        self.round()
        self.assertEqual(self.reported("calibre subseries with no series"),
                         ["Mistborn: Era One not loaded; give the book its series in Calibre"])
        self.assertEqual(self.seed_rows("book_subseries"), [])

# --------------------------------------------------------------------------
# task 1.18c: Calibre's genres
# --------------------------------------------------------------------------

class Genres(Case):
    """1.18c's **Check:** and AC-2, AC-3: 1.18's fixture given a multi-valued
    `#genre` column. Both workbook books are `Fantasy` on the master list."""

    def genres(self) -> list[tuple[str, str]]:
        titles = {b["id"]: b["title"] for b in self.seed_rows("books")}
        return [(titles.get(r["book_id"]), r["genre"]) for r in self.seed_rows("book_genres")]

    def run_calibre(self, *extra) -> int:
        """calibre.py's exit code, an unknown flag's included."""
        try:
            return self.calibre(*extra)
        except SystemExit as e:
            return e.code

    def test_two_genres_load_two_rows_with_their_paths_and_a_book_with_none_has_none(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson",
                                      genres=("Fantasy.Epic Fantasy", "Young Adult.Fantasy.Romantasy")),
                                 book("Mistborn", "Brandon Sanderson")])
        self.round()
        self.assertEqual(self.genres(), [("The Way of Kings", "Fantasy.Epic Fantasy"),
                                         ("The Way of Kings", "Young Adult.Fantasy.Romantasy")])
        # Calibre's are a book's only genres (task 4.5, TASK-089, D-98): the workbook's Fantasy
        # loads nowhere, so Mistborn, which Calibre gives none, has none.
        self.assertNotIn("genre", self.book_by_title("Mistborn"))
        self.assertNotIn("Mistborn", [t for t, _ in self.genres()])
        self.assertEqual(self.calibre_row("The Way of Kings")["genres"],
                         "Fantasy.Epic Fantasy; Young Adult.Fantasy.Romantasy")
        self.assertEqual(self.calibre_row("Mistborn")["genres"], "")
        with (self.seed / "book_genres.csv").open(newline="", encoding="utf-8") as fh:
            self.assertEqual(next(csv.reader(fh)), ["book_id", "genre"])

    def test_a_second_run_is_byte_identical(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson",
                                      genres=("Young Adult.Fantasy.Romantasy", "Fantasy.Epic Fantasy")),
                                 book("Warbreaker", "Brandon Sanderson", genres=("Fantasy",))])
        self.round()
        self.assertEqual(len(self.seed_rows("book_genres")), 3)
        before = {**self.sidecars(), "book_genres.csv": (self.seed / "book_genres.csv").read_bytes()}
        self.round()
        self.assertEqual({**self.sidecars(), "book_genres.csv": (self.seed / "book_genres.csv").read_bytes()},
                         before)
        self.assertIn("no change in Calibre since the last run", self.output)

    def test_a_changed_genre_is_reported(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", genres=("Fantasy",))])
        self.round()
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson",
                                      genres=("Fantasy", "Fantasy.Epic Fantasy"))])
        self.round()
        self.assertIn("changed  The Way of Kings — Brandon Sanderson: genres Fantasy -> "
                      "Fantasy; Fantasy.Epic Fantasy", self.output)

    def test_a_genre_listed_twice_loads_one_row(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson",
                                      genres=("Fantasy.Epic Fantasy", "Fantasy.Epic Fantasy"))])
        self.round()
        self.assertEqual(self.genres(), [("The Way of Kings", "Fantasy.Epic Fantasy")])

    def test_the_genre_column_is_found_by_its_lookup_name(self):
        library = [book("The Way of Kings", "Brandon Sanderson", genres=("Fantasy.Epic Fantasy", "Classics")),
                   book("Mistborn", "Brandon Sanderson", genres=("Fantasy",))]
        build_library(self.lib, library)
        self.round()
        default = self.genres()
        self.assertEqual(len(default), 3)
        self.assertIn("genres          2 books in 3 genres", self.output)

        self.books_csv.unlink()
        build_library(self.lib, library, genre=("genres", 41))
        self.extract()
        self.assertEqual(self.run_calibre("--genre-column", "#genres"), 0)
        self.extract()
        self.assertEqual(self.genres(), default)

    def test_a_library_without_the_genre_column_loads_none_and_names_it_once(self):
        build_library(self.lib, [book("The Way of Kings", "Brandon Sanderson", genres=("Fantasy",)),
                                 book("Mistborn", "Brandon Sanderson")], genre=None)
        self.round()
        self.assertEqual(self.output.count("no column #genre"), 1)
        self.assertTrue((self.seed / "book_genres.csv").exists())
        self.assertEqual(self.seed_rows("book_genres"), [])
        # No workbook genre stands in (task 4.5, TASK-089, D-98): both books are loaded, with none.
        self.assertEqual(sorted(b["title"] for b in self.seed_rows("books")), ["Mistborn", "The Way of Kings"])
        self.assertTrue(all("genre" not in b for b in self.seed_rows("books")))

    def test_a_second_calibre_book_on_one_book_loads_no_genre(self):
        self.write_rows(self.book_review, [{
            "kind": "book", "a": "Mistborn", "b": "Mistborn Two", "a_author": "Brandon Sanderson",
            "b_author": "Brandon Sanderson", "a_tabs": "", "b_tabs": "Calibre", "reason": "similar",
            "similarity": "0.60", "keep": "Mistborn", "decision": "merge"}])
        build_library(self.lib, [book("Mistborn", "Brandon Sanderson", genres=("Fantasy",)),
                                 book("Mistborn Two", "Brandon Sanderson", genres=("Horror",))])
        self.round()
        self.assertEqual(self.genres(), [("Mistborn", "Fantasy")])


class SharedMatchFixture(unittest.TestCase):
    """Task 4.4, AC-2: test/fixtures/calibre-match.json holds Seed.match and
    the app's TypeScript twin (src/lib/calibre-match.ts, test/calibre-match.test.ts)
    to one answer per case, as issue-slugs.json holds extract's ids (D-59)."""

    def test_seed_match_gives_every_cases_expected_answer(self):
        path = REPO / "test" / "fixtures" / "calibre-match.json"
        cases = json.loads(path.read_text(encoding="utf-8"))["cases"]
        self.assertGreaterEqual(len(cases), 15)
        for case in cases:
            with self.subTest(case["name"]):
                folder = Path(tempfile.mkdtemp())
                names = sorted({b["author"] for b in case["ledger"]})
                with (folder / "authors.csv").open("w", newline="", encoding="utf-8") as fh:
                    w = csv.writer(fh)
                    w.writerow(["id", "name"])
                    w.writerows([ex.slug(n), n] for n in names)
                with (folder / "books.csv").open("w", newline="", encoding="utf-8") as fh:
                    w = csv.writer(fh)
                    w.writerow(["id", "title", "author_id", "series_id", "calibre_id"])
                    w.writerows([ex.slug(b["title"], b["author"]), b["title"], ex.slug(b["author"]), "",
                                 b.get("calibre_id", "")] for b in case["ledger"])
                seed = cal.Seed(folder)
                rec = case["record"]
                authors = [ex.clean(a) or "" for a in rec["authors"]] or [""]
                title = ex.title_text(rec["title"])
                idx = ex.BookIndex()
                separate: set = set()
                if case.get("separate"):
                    # The owner decided the pair the run proposed.
                    _, _, _, p = seed.match(title, authors, idx, set(), rec["calibre_id"])
                    self.assertIsNotNone(p)
                    separate.add(ex.review_sides(p))
                status, author, hit, p = seed.match(title, authors, idx, separate, rec["calibre_id"])
                renamed = p is not None and p["reason"] == ex.CALIBRE_RENAME
                self.assertEqual({"status": status, "author": author, "book": hit["title"] if hit else None,
                                  "renamed": renamed}, case["expect"])


class HeldBooks(Case):
    """Task 1.20: a workbook book extract held (seed/held_books.csv, not in
    books.csv) is still a workbook book to match, so its near spelling in
    Calibre is a `calibre` pair, not a second book created at Unlisted."""

    def test_a_held_books_near_spelling_in_calibre_is_a_pair(self):
        ex.UNRESOLVED.clear()
        with redirect_stdout(io.StringIO()):
            # No details at all: both workbook books are held.
            ex.extract_books(self.workbook, self.seed, book_review=self.book_review,
                             book_hold=self.data / "book_hold.csv")
        self.assertEqual(self.seed_rows("books"), [])
        build_library(self.lib, [book("Mistborn: The Final Empire", "Brandon Sanderson")])
        self.assertEqual(self.calibre(), 0)
        self.assertEqual([(r["a"], r["b"], r["reason"]) for r in self.rows(self.book_review)],
                         [("Mistborn", "Mistborn: The Final Empire", "calibre")])


if __name__ == "__main__":
    unittest.main()
