"""Tests for etl/calibre_sync.py, `npm run calibre:sync` (task 4.4, TASK-082, D-133).
The run end to end, against the app's routes and the TEST database, is
test/calibre-sync-command.test.ts; these are the parts it can't see: that the
library's own metadata.db is never opened, how each value is written for
calibredb, and which way it writes. No network, no calibredb.

    py -m unittest discover -s etl -p "test_calibre_sync.py"
"""

import gzip
import io
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from email.message import Message
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import calibre_sync as cs  # noqa: E402
from test_calibre import book, build_library  # noqa: E402

COLUMNS = {"words": "#words", "date": "#date_read", "read": "#read", "type": "#type",
           "superseries": "#superseries", "subseries": "#subseries", "pages": "#pages", "genre": "#genre"}
LOOKUPS = {"#read": "#read", "#date_read": "#date_read", "#listened_date": "#listened_date",
           "#ledger_status": "#ledger_status", "#owned": "#owned"}


def add_date_column(path: Path, label: str, n: int, values: dict[int, str], date_format: str = "dd MMM yyyy") -> None:
    """A datetime column, as Calibre makes #date_read and #listened_date: one UTC row per book."""
    db = sqlite3.connect(path)
    db.execute("INSERT INTO custom_columns (id, label, name, datatype, is_multiple, normalized, display) "
               "VALUES (?, ?, ?, 'datetime', 0, 0, ?)", (n, label, label, json.dumps({"date_format": date_format})))
    db.execute(f"CREATE TABLE custom_column_{n} (id INTEGER PRIMARY KEY, book INTEGER, value)")
    for bid, v in values.items():
        db.execute(f"INSERT INTO custom_column_{n} (book, value) VALUES (?, ?)", (bid, v))
    db.commit()
    db.close()


def add_text_column(path: Path, label: str, n: int, multiple: bool, values: dict[int, list[str]]) -> None:
    """A normalized text column, as Calibre makes #ledger_status and #owned."""
    db = sqlite3.connect(path)
    db.execute("INSERT INTO custom_columns (id, label, name, datatype, is_multiple, normalized, display) "
               "VALUES (?, ?, ?, 'text', ?, 1, '{}')", (n, label, label, multiple))
    db.execute(f"CREATE TABLE custom_column_{n} (id INTEGER PRIMARY KEY, value TEXT UNIQUE)")
    db.execute(f"CREATE TABLE books_custom_column_{n}_link (id INTEGER PRIMARY KEY, book INTEGER, value INTEGER)")
    for bid, vs in values.items():
        for v in vs:
            db.execute(f"INSERT OR IGNORE INTO custom_column_{n} (value) VALUES (?)", (v,))
            vid = db.execute(f"SELECT id FROM custom_column_{n} WHERE value = ?", (v,)).fetchone()[0]
            db.execute(f"INSERT INTO books_custom_column_{n}_link (book, value) VALUES (?, ?)", (bid, vid))
    db.commit()
    db.close()


class Library(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)
        self.lib = self.dir / "Calibre Library"
        self.db = build_library(self.lib, [
            book("Piranesi", "Susanna Clarke", isbn="9781635575637", words=85000, read=1,
                 date="2024-08-15T16:00:00+00:00", series="Standalone", index=1.0),
            book("Gideon the Ninth", "Tamsyn Muir"),
        ])

    def test_reads_only_a_copy_never_the_librarys_own_file(self):
        add_text_column(self.db, "ledger_status", 30, False, {1: ["read"]})
        add_text_column(self.db, "owned", 31, True, {1: ["physical", "audio"]})
        add_date_column(self.db, "listened_date", 7, {1: "2025-10-04T16:00:00+00:00"})
        opened = []
        real = sqlite3.connect

        def spy(target, *args, **kwargs):
            opened.append(str(target))
            return real(target, *args, **kwargs)

        with mock.patch("sqlite3.connect", spy):
            records, missing = cs.read_library(self.db, COLUMNS, LOOKUPS)
        self.assertEqual(len(opened), 1)
        self.assertTrue(opened[0].endswith("metadata.db?mode=ro"), opened[0])
        own = self.db.resolve().as_uri()
        self.assertNotIn(own, opened[0])
        self.assertNotIn(str(self.lib), opened[0])
        self.assertEqual(missing, [])
        self.assertEqual(records[0]["ledgerStatus"], "read")
        self.assertEqual(records[0]["owned"], ["audio", "physical"])

    def test_records_are_what_the_app_takes(self):
        records, missing = cs.read_library(self.db, COLUMNS, LOOKUPS)
        self.assertEqual(missing, ["#listened_date", "#ledger_status", "#owned"])
        piranesi, gideon = records
        self.assertEqual(piranesi, {
            "calibreId": 1, "title": "Piranesi", "authors": ["Susanna Clarke"],
            "series": "Standalone", "seriesIndex": 1.0, "subseries": None, "subseriesIndex": None,
            "superseries": None, "superseriesIndex": None, "genres": [], "tags": [], "isbn": "9781635575637",
            "words": 85000, "pages": None, "type": "Book", "read": True, "dateRead": "2024-08-15",
            "precision": "exact", "ledgerStatus": None, "owned": [],
            # Task 4.4c: the library has no #listened_date, so nothing to send.
            "dateListened": None, "listenedPrecision": None,
            # Task 3.5 (TASK-078): Calibre's comments (`<p>About Piranesi</p>`) as plain text.
            "summary": "About Piranesi",
        })
        self.assertEqual((gideon["read"], gideon["dateRead"], gideon["precision"], gideon["seriesIndex"]),
                         (None, None, None, None))
        json.dumps(records)  # the request body

    def test_a_renamed_date_column_is_read_and_named_for_the_write(self):
        build_library(self.lib, [book("Piranesi", "Susanna Clarke", date="2024-08-15T16:00:00+00:00")],
                      date=("read_date", 6))
        lookups = {**LOOKUPS, "#date_read": "#read_date"}
        records, missing = cs.read_library(self.db, {**COLUMNS, "date": "#read_date"}, lookups)
        self.assertEqual(records[0]["dateRead"], "2024-08-15")
        self.assertNotIn("#date_read", missing)
        args = self.write([{"calibreId": 1, "title": "Piranesi", "column": "#date_read", "to": "2024-06-01"}], lookups)
        self.assertIn("#read_date:2024-06-01T12:00:00-04:00", args[0])

    def test_the_listened_column_is_read_and_sent(self):
        # Task 4.4c: Calibre's #listened_date, its Eastern day, as #date_read is read.
        add_date_column(self.db, "listened_date", 7, {1: "2025-10-04T16:00:00+00:00"})
        records, missing = cs.read_library(self.db, COLUMNS, LOOKUPS)
        self.assertNotIn("#listened_date", missing)
        piranesi, gideon = records
        self.assertEqual((piranesi["dateListened"], piranesi["listenedPrecision"]), ("2025-10-04", "exact"))
        self.assertEqual((gideon["dateListened"], gideon["listenedPrecision"]), (None, None))

    def test_a_year_only_listened_column_is_its_year(self):
        add_date_column(self.db, "listened_date", 7, {1: "2025-10-04T16:00:00+00:00"}, date_format="yyyy")
        records, _ = cs.read_library(self.db, COLUMNS, LOOKUPS)
        self.assertEqual((records[0]["dateListened"], records[0]["listenedPrecision"]), ("2025", "approximate"))

    def test_a_renamed_listened_column_is_read_and_named_for_the_write(self):
        # AC-3: --listened-column '#my_listen'.
        add_date_column(self.db, "my_listen", 7, {1: "2025-10-04T16:00:00+00:00"})
        lookups = {**LOOKUPS, "#listened_date": "#my_listen"}
        records, missing = cs.read_library(self.db, COLUMNS, lookups)
        self.assertEqual(records[0]["dateListened"], "2025-10-04")
        self.assertNotIn("#listened_date", missing)
        args = self.write([{"calibreId": 1, "title": "Piranesi", "column": "#listened_date", "to": "2024-06-01"}], lookups)
        self.assertEqual(args[0][-2:], ["--field", "#my_listen:2024-06-01T12:00:00-04:00"])

    def write(self, out, lookups=LOOKUPS):
        with mock.patch("subprocess.run") as run:
            run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
            failed = cs.write_back(out, lookups, ["calibredb"], ["--library-path", str(self.lib)])
        self.assertEqual(failed, [])
        return [c.args[0] for c in run.call_args_list]


class Values(unittest.TestCase):
    def test_a_finish_is_its_day_at_noon_eastern_and_none_clears(self):
        self.assertEqual(cs.field_value("#date_read", "2023-10-10"), "2023-10-10T12:00:00-04:00")
        self.assertEqual(cs.field_value("#date_read", "2024-01-15"), "2024-01-15T12:00:00-05:00")
        # An approximate year is its July 1st, written as that day.
        self.assertEqual(cs.field_value("#date_read", "2019-07-01"), "2019-07-01T12:00:00-04:00")
        self.assertEqual(cs.field_value("#date_read", None), "")

    def test_a_listen_is_written_as_a_read_is(self):
        # Task 4.4c: #listened_date takes #date_read's form; no dated listen clears it.
        self.assertEqual(cs.field_value("#listened_date", "2026-05-02"), "2026-05-02T12:00:00-04:00")
        self.assertEqual(cs.field_value("#listened_date", "2026-01-15"), "2026-01-15T12:00:00-05:00")
        self.assertEqual(cs.field_value("#listened_date", None), "")

    def test_read_status_and_owned(self):
        self.assertEqual(cs.field_value("#read", True), "true")
        self.assertEqual(cs.field_value("#read", False), "false")
        self.assertEqual(cs.field_value("#ledger_status", "to_read"), "to_read")
        self.assertEqual(cs.field_value("#ledger_status", None), "")
        self.assertEqual(cs.field_value("#owned", ["audio", "physical"]), "audio,physical")
        self.assertEqual(cs.field_value("#owned", []), "")

    def test_one_calibredb_call_per_book(self):
        out = [{"calibreId": 4, "title": "Gideon", "column": "#read", "to": True},
               {"calibreId": 4, "title": "Gideon", "column": "#owned", "to": ["physical"]},
               {"calibreId": 1, "title": "Ancillary", "column": "#ledger_status", "to": "to_read"}]
        with mock.patch("subprocess.run") as run:
            run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
            cs.write_back(out, LOOKUPS, ["calibredb"], ["--library-path", "L"])
        self.assertEqual([c.args[0] for c in run.call_args_list], [
            ["calibredb", "set_metadata", "--library-path", "L", "4", "--field", "#read:true", "--field", "#owned:physical"],
            ["calibredb", "set_metadata", "--library-path", "L", "1", "--field", "#ledger_status:to_read"],
        ])

    def test_calibredb_output_is_read_as_utf8(self):
        # calibredb prints titles in UTF-8; read with Windows' cp1252, a curly quote (0x9d) broke the
        # reader thread and left a failure's message None (the first sync, 2026-12-01).
        with mock.patch("subprocess.run") as run:
            run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
            cs.write_back([{"calibreId": 1, "title": "T", "column": "#read", "to": True}], LOOKUPS, ["calibredb"], ["L"])
        self.assertEqual(run.call_args.kwargs.get("encoding"), "utf-8")
        self.assertEqual(run.call_args.kwargs.get("errors"), "replace")

    def test_a_failure_whose_message_is_utf8_is_reported(self):
        # A real child that fails, printing a curly-quoted title in UTF-8, as calibredb does.
        child = [sys.executable, "-c",
                 "import sys; sys.stderr.buffer.write(b'\\xe2\\x80\\x9cPiranesi\\xe2\\x80\\x9d not found'); sys.exit(1)"]
        failed = cs.write_back([{"calibreId": 1, "title": "Piranesi", "column": "#read", "to": True}], LOOKUPS, child, [])
        self.assertEqual(failed, ["Piranesi: calibredb exited 1: “Piranesi” not found"])


class Columns(unittest.TestCase):
    """Task 4.4c: #listened_date beside the others, held with the reads, and its flag."""

    def test_listened_date_is_a_write_back_column_and_a_read(self):
        self.assertIn("#listened_date", cs.COLUMNS)
        self.assertIn("#listened_date", cs.READ_COLUMNS)

    def test_held_until_the_books_cutover_with_the_other_reads(self):
        # AC-2: CALIBRE_SYNC_READS off holds it, as #date_read; a column the library lacks is skipped, not held.
        self.assertEqual(cs.held([], reads=False), ["#read", "#date_read", "#listened_date"])
        self.assertEqual(cs.held(["#listened_date"], reads=False), ["#read", "#date_read"])
        self.assertEqual(cs.held([], reads=True), [])

    def test_the_listened_column_flag(self):
        # AC-3: the default is #listened_date; --listened-column names another.
        with mock.patch.object(cs, "run", return_value=0) as run:
            cs.main([])
            cs.main(["--listened-column", "#my_listen"])
        self.assertEqual([c.args[0].listened_column for c in run.call_args_list], ["#listened_date", "#my_listen"])


class Writer(unittest.TestCase):
    def test_through_the_content_server_while_it_answers_else_the_folder(self):
        folder = Path("C:/Books/Calibre Library")
        with mock.patch.object(cs, "server_answers", return_value=True):
            self.assertEqual(cs.library_option("http://localhost:8080", folder),
                             ["--with-library", "http://localhost:8080/#Calibre_Library"])
            self.assertEqual(cs.library_option("http://localhost:8080/#Mine", folder),
                             ["--with-library", "http://localhost:8080/#Mine"])
        with mock.patch.object(cs, "server_answers", return_value=False):
            self.assertEqual(cs.library_option("http://localhost:8080", folder), ["--library-path", str(folder)])

    def test_empty_settings_are_the_defaults(self):
        # As .env.example ships them: load_env puts "" in the environment.
        empty = {"CALIBRE_SYNC_URL": "", "CALIBRE_SERVER_URL": "", "CALIBREDB": "", "CALIBRE_SYNC_READS": "false"}
        self.assertEqual(cs.settings(empty), {"url": "http://localhost:3000", "server": "http://localhost:8080",
                                              "calibredb": "", "reads": False})
        self.assertEqual(cs.settings({})["server"], "http://localhost:8080")
        self.assertEqual(cs.settings({"CALIBRE_SERVER_URL": " http://localhost:9090 ", "CALIBRE_SYNC_READS": "true"}),
                         {"url": "http://localhost:3000", "server": "http://localhost:9090", "calibredb": "",
                          "reads": True})

    def test_calibredb_gets_no_secrets(self):
        with mock.patch.dict("os.environ", {"DATABASE_URL": "postgres://x", "APP_PASSCODE": "p",
                                            "HARDCOVER_API_TOKEN": "t", "SESSION_SECRET": "s",
                                            "VERCEL_AUTOMATION_BYPASS_SECRET": "b", "PATH": "/bin"}):
            env = cs.child_env()
            with mock.patch("subprocess.run") as run:
                run.return_value = mock.Mock(returncode=0, stdout="", stderr="")
                cs.write_back([{"calibreId": 1, "title": "T", "column": "#read", "to": True}], LOOKUPS,
                              ["calibredb"], ["--library-path", "L"])
        for k in ("DATABASE_URL", "APP_PASSCODE", "HARDCOVER_API_TOKEN", "SESSION_SECRET", "VERCEL_AUTOMATION_BYPASS_SECRET"):
            self.assertNotIn(k, env)
            self.assertNotIn(k, run.call_args.kwargs["env"])
        self.assertEqual(env["PATH"], "/bin")

    def test_a_down_server_does_not_answer(self):
        self.assertFalse(cs.server_answers("http://127.0.0.1:9"))

    def test_calibredb_setting(self):
        self.assertEqual(cs.calibredb_command('"C:/node.exe" "C:/fake.mjs"'), ["C:/node.exe", "C:/fake.mjs"])
        with mock.patch("shutil.which", return_value="/usr/bin/calibredb"):
            self.assertEqual(cs.calibredb_command(""), ["/usr/bin/calibredb"])


class _Answer:
    """What `App._open` hands back: a status, headers with get_all, and a body."""

    def __init__(self, status, headers=(), body=b""):
        self.status = status
        self.headers = Message()
        for k, v in headers:
            self.headers[k] = v
        self._body = body

    def read(self):
        return self._body


SSO = ("Location", "https://vercel.com/sso-api?url=https%3A%2F%2Fledger.example%2Fapi%2Flogin&nonce=1")


class VercelAuthentication(unittest.TestCase):
    """Production sits behind Vercel Authentication (START-HERE 10e): the sync sends the project's
    Protection Bypass for Automation secret, as Release, backup and Lighthouse do (the owner's first
    sync against production, at the books cutover, 2026-12-01, stopped at Vercel's login wall)."""

    def app(self, bypass, answers):
        app = cs.App("https://ledger.example", "123456", bypass)
        app.opener = mock.Mock()
        app.opener.open.side_effect = answers
        return app

    def test_every_request_carries_the_bypass_secret(self):
        app = self.app("s3cret", [_Answer(303, [("Location", "https://ledger.example/"),
                                                ("Set-Cookie", "rt_session=abc; Path=/; HttpOnly")]),
                                  _Answer(200, body=b"{}")])
        app.sign_in()
        self.assertEqual(app.post("/api/calibre/sync", {}), (200, {}))
        sent = [c.args[0] for c in app.opener.open.call_args_list]
        self.assertEqual(len(sent), 2)
        for req in sent:
            self.assertEqual(req.get_header("X-vercel-protection-bypass"), "s3cret")

    def test_no_secret_sends_no_header(self):
        app = self.app("", [_Answer(303, [("Set-Cookie", "rt_session=abc; Path=/")])])
        app.sign_in()
        self.assertIsNone(app.opener.open.call_args.args[0].get_header("X-vercel-protection-bypass"))

    def test_the_login_wall_with_no_secret_names_the_setting(self):
        app = self.app("", [_Answer(302, [SSO])])
        with self.assertRaises(cs.Refused) as e:
            app.sign_in()
        self.assertIn("Vercel Authentication", str(e.exception))
        self.assertIn("VERCEL_AUTOMATION_BYPASS_SECRET", str(e.exception))
        self.assertNotIn("passcode", str(e.exception))

    def test_the_login_wall_with_a_secret_says_it_was_refused(self):
        app = self.app("stale", [_Answer(302, [SSO])])
        with self.assertRaises(cs.Refused) as e:
            app.sign_in()
        self.assertIn("refused the bypass secret", str(e.exception))

    def test_a_wrong_passcode_is_still_the_passcode(self):
        app = self.app("s3cret", [_Answer(303, [("Location", "https://ledger.example/login?error=1")])])
        with self.assertRaises(cs.Refused) as e:
            app.sign_in()
        self.assertIn("refused the passcode", str(e.exception))

    def test_the_sync_body_goes_gzipped_and_the_rest_plain(self):
        # 8.1 MB plain at the books cutover, past Vercel's 4.5 MB request limit (413); 2.5 MB gzipped.
        app = self.app("", [_Answer(200, body=b"{}"), _Answer(200, body=b"{}")])
        app.post("/api/calibre/sync", {"records": [{"summary": "x" * 1000}]}, compress=True)
        app.post("/api/books/backfill", {"dryRun": False})
        synced, backfill = [c.args[0] for c in app.opener.open.call_args_list]
        self.assertEqual(synced.get_header("Content-encoding"), "gzip")
        self.assertEqual(json.loads(gzip.decompress(synced.data)), {"records": [{"summary": "x" * 1000}]})
        self.assertLess(len(synced.data), 200)
        self.assertIsNone(backfill.get_header("Content-encoding"))
        self.assertEqual(json.loads(backfill.data), {"dryRun": False})

    def test_run_reads_the_secret_from_the_env_file(self):
        with mock.patch.dict("os.environ", {"VERCEL_AUTOMATION_BYPASS_SECRET": "s3cret"}):
            self.assertEqual(cs.bypass_secret(os.environ), "s3cret")
        self.assertEqual(cs.bypass_secret({"VERCEL_AUTOMATION_BYPASS_SECRET": "  "}), "")
        self.assertEqual(cs.bypass_secret({}), "")


class Backfill(unittest.TestCase):
    def setUp(self):
        quiet = io.StringIO()
        for stream in (redirect_stdout(quiet), redirect_stderr(quiet)):
            stream.__enter__()
            self.addCleanup(stream.__exit__, None, None, None)

    def test_follows_next_and_waits_out_a_stop(self):
        answers = iter([(200, {"status": "done", "looked": 100, "next": "b100"}),
                        (200, {"status": "stopped", "looked": 3, "next": "b103", "retryIn": 7}),
                        (200, {"status": "done", "looked": 20, "next": None})])
        app = mock.Mock()
        app.post.side_effect = lambda path, body: next(answers)
        slept = []
        self.assertEqual(cs.backfill(app, {"b1": "9781635575637"}, sleep=slept.append), 0)
        bodies = [c.args[1] for c in app.post.call_args_list]
        self.assertEqual([b.get("after") for b in bodies], [None, "b100", "b103"])
        self.assertTrue(all(b["dryRun"] is False and b["isbns"] == {"b1": "9781635575637"} for b in bodies))
        self.assertEqual(slept, [7])

    def test_gives_up_when_stopped_runs_get_nowhere(self):
        # Hardcover down: each run stops at its deadline having looked up nothing, and asking again would go on for hours.
        stopped = (200, {"status": "stopped", "looked": 0, "next": "b9", "retryIn": 1})
        moved = (200, {"status": "stopped", "looked": 25, "next": "b9", "retryIn": 1})
        app = mock.Mock()
        app.post.side_effect = [stopped, stopped, moved, stopped, stopped, stopped]
        self.assertEqual(cs.backfill(app, {}, sleep=lambda s: None), 1)
        self.assertEqual(app.post.call_count, 6)  # a run that moved starts the count again

    def test_no_hardcover_where_the_app_runs_is_not_a_failure(self):
        app = mock.Mock()
        app.post.return_value = (503, {"error": "HARDCOVER_API_TOKEN is not set"})
        self.assertEqual(cs.backfill(app, {}), 0)
        app.post.return_value = (500, {"error": "boom"})
        self.assertEqual(cs.backfill(app, {}), 1)

    def test_only_isbns_the_app_takes(self):
        self.assertTrue(cs.is_isbn("978-1-63557-563-7"))
        self.assertTrue(cs.is_isbn("080442957X"))
        self.assertFalse(cs.is_isbn("B00ABC1234"))
        self.assertFalse(cs.is_isbn(None))


if __name__ == "__main__":
    unittest.main()
