"""Tests for etl/extract.py: sidecar inputs, issues and placements, labels, credits.

    py -m unittest discover -s etl -p "test_*.py"
"""

import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import extract as ex  # noqa: E402


def write_csv(rows: list[dict]) -> Path:
    path = Path(tempfile.mkdtemp()) / "f.csv"
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    return path


class NormalizeDate(unittest.TestCase):
    def test_partial_dates_keep_their_year(self):
        self.assertEqual(ex.normalize_date("1987"), "1987-01-01")
        self.assertEqual(ex.normalize_date("1987-3"), "1987-03-01")
        self.assertEqual(ex.normalize_date("1987-03-15"), "1987-03-15")

    def test_garbage_is_rejected(self):
        for raw in ["", "March 1987", "1987-13", "2910", "87"]:
            self.assertIsNone(ex.normalize_date(raw), raw)


class CoverDates(unittest.TestCase):
    def setUp(self):
        ex.COVER_DATES.clear()
        ex.UNRESOLVED.clear()

    def test_dated_rows_load_and_undated_or_unsourced_rows_do_not(self):
        ex.load_cover_dates(write_csv([
            {"label": "Avengers (1998) #1", "cover_date": "1998-02-01", "source": "metron",
             "metron_issue_id": "701"},
            {"label": "Dark Reign: The Cabal", "cover_date": "2009-06", "source": "hand",
             "metron_issue_id": ""},
            {"label": "Mystery #1", "cover_date": "", "source": "", "metron_issue_id": ""},
            {"label": "Typo #1", "cover_date": "2001-01-01", "source": "", "metron_issue_id": ""},
        ]))
        self.assertEqual(ex.COVER_DATES["Avengers (1998) #1"], ("1998-02-01", "metron", 701))
        self.assertEqual(ex.COVER_DATES["Dark Reign: The Cabal"], ("2009-06-01", "hand", None))
        self.assertNotIn("Mystery #1", ex.COVER_DATES)
        self.assertNotIn("Typo #1", ex.COVER_DATES)
        self.assertTrue(any(u["reason"] == "date without a valid source" for u in ex.UNRESOLVED))


class WhyReview(unittest.TestCase):
    def setUp(self):
        ex.WHY_REVIEW.clear()
        ex.UNRESOLVED.clear()
        ex.load_why_review(write_csv([
            {"run_id": "a", "decision": "accept", "proposed_why": "Drafted.", "final_why": ""},
            {"run_id": "b", "decision": "edit", "proposed_why": "Drafted.", "final_why": "Mine."},
            {"run_id": "c", "decision": "keep", "proposed_why": "Drafted.", "final_why": ""},
            {"run_id": "d", "decision": "", "proposed_why": "Drafted.", "final_why": ""},
            {"run_id": "e", "decision": "edit", "proposed_why": "Drafted.", "final_why": ""},
        ]))

    def test_decisions(self):
        self.assertEqual(ex.resolve_why("a", "Old."), ("Drafted.", "claude"))
        self.assertEqual(ex.resolve_why("b", "Old."), ("Mine.", "hand"))
        self.assertEqual(ex.resolve_why("c", "Old."), ("Old.", "hand"))
        self.assertEqual(ex.resolve_why("d", "Old."), ("Old.", "hand"))   # unreviewed keeps
        self.assertEqual(ex.resolve_why("z", "Old."), ("Old.", "hand"))   # not in the file
        self.assertEqual(ex.resolve_why("e", "Old."), ("Old.", "hand"))   # edit with no text
        self.assertTrue(any(u["reason"] == "edit with no final_why" for u in ex.UNRESOLVED))



def build_workbook(reading_orders: list[tuple], runs: list[tuple],
                   prereqs: list[tuple] = ()) -> Path:
    """A minimal Comics.xlsx: RUNS, PREREQS, Reading Orders, EVENTS, Master."""
    import pandas as pd
    path = Path(tempfile.mkdtemp()) / "Comics.xlsx"
    with pd.ExcelWriter(path) as xw:
        pd.DataFrame(runs, columns=["Run ID", "Title", "Track", "Writer", "Artists"]) \
            .to_excel(xw, sheet_name="RUNS", index=False)
        pd.DataFrame(list(prereqs), columns=["Run ID", "Prereq Run ID", "Type"]) \
            .to_excel(xw, sheet_name="PREREQS", index=False)
        pd.DataFrame(reading_orders, columns=["Run ID", "Issue", "Completed", "Type", "Notes"]) \
            .to_excel(xw, sheet_name="Reading Orders", index=False)
        pd.DataFrame(columns=["Event", "Year", "Verdict", "Home", "Note", "Runs Touched"]) \
            .to_excel(xw, sheet_name="EVENTS", index=False)
        pd.DataFrame(columns=["Title"]).to_excel(xw, sheet_name="Master", index=False)
    return path


def read(out: Path, name: str) -> list[dict]:
    with (out / f"{name}.csv").open(newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


class WorkbookCase(unittest.TestCase):
    RUNS = [("a", "Run A", "Avengers", "Kurt Busiek", "George Perez"),
            ("b", "Run B", "Avengers", "Stan Lee", None)]

    def setUp(self):
        for table in (ex.UNRESOLVED, ex.COVER_DATES, ex.STORE_DATES, ex.WHY_REVIEW, ex.LABEL_RENAMES,
                      ex.ISSUE_DETAILS, ex.ISSUE_CREDITS, ex.VOLUME_MAP, ex.VOLUME_RULES, ex.CREATOR_ALIASES):
            table.clear()
        ex.USED_RENAMES.clear()
        self.out = Path(tempfile.mkdtemp())

    def extract(self, rows):
        from unittest import mock
        with mock.patch("sys.stdout"):
            ex.extract_comics(build_workbook(rows, self.RUNS), self.out)

    def reasons(self):
        return [u["reason"] for u in ex.UNRESOLVED]


class VolumeRules(WorkbookCase):
    COLUMNS = ["series", "run_id", "issue_from", "issue_to", "proposed_year", "approved"]

    def rules(self, *rows):
        """Load a volume map of (series, run, from, to, year, approved) rows, extract, read the CSV."""
        from unittest import mock
        ex.load_volume_map(write_csv([dict(zip(self.COLUMNS, r)) for r in rows]))
        self.extract([("a", "Avengers (1998) #1", False, "Core", None)])
        with mock.patch("sys.stdout"):
            return read(self.out, "volume_rules")

    def test_writes_the_approved_rules_with_a_year(self):
        # AC-1: a run-scoped rule, an any-run rule, and an approved row with no year.
        rules = self.rules(("Avengers", "a", "", "", "1998", "yes"),
                           ("Captain America", "", "", "", "1968", "yes"),
                           ("Thor", "", "", "", "", "yes"),
                           ("Hulk", "", "", "", "1999", "no"))
        self.assertEqual([(r["series"], r["run_id"], r["year"]) for r in rules],
                         [("Avengers", "a", "1998"), ("Captain America", "", "1968")])
        self.assertIn("approved with no year", self.reasons())

    def test_header_and_nulls(self):
        # AC-2: the table's columns in order; a range keeps its bounds, any-issue is empty.
        self.rules(("Avengers", "a", "10", "20", "1998", "yes"),
                   ("Captain America", "", "", "", "1968", "yes"))
        header = (self.out / "volume_rules.csv").read_text(encoding="utf-8").splitlines()[0]
        self.assertEqual(header, "series,run_id,issue_from,issue_to,year")
        ranged, anywhere = read(self.out, "volume_rules")
        self.assertEqual((ranged["issue_from"], ranged["issue_to"]), ("10", "20"))
        self.assertEqual((anywhere["run_id"], anywhere["issue_from"], anywhere["issue_to"]),
                         ("", "", ""))

    def test_rule_for_unknown_run_is_flagged_not_written(self):
        rules = self.rules(("Avengers", "no-such-run", "", "", "1998", "yes"),
                           ("Captain America", "", "", "", "1968", "yes"))
        self.assertEqual([r["series"] for r in rules], ["Captain America"])
        self.assertIn("rule for unknown run", self.reasons())


class IssuesAndPlacements(WorkbookCase):
    def test_an_issue_in_two_runs_is_one_issue_with_two_placements(self):
        self.extract([("a", "Avengers (1998) #1", True, "Core", None),
                      ("a", "Avengers (1998) #2", False, "Core", None),
                      ("b", "Avengers (1998) #1", False, "Optional", "tie-in")])
        issues = read(self.out, "issues")
        placements = read(self.out, "run_issues")
        self.assertEqual([i["label"] for i in issues], ["Avengers (1998) #1", "Avengers (1998) #2"])
        self.assertEqual(issues[0]["id"], "avengers-1998-1")
        self.assertEqual([(p["id"], p["run_id"], p["sequence"], p["issue_id"], p["type"]) for p in placements],
                         [("1", "a", "1", "avengers-1998-1", "core"), ("2", "a", "2", "avengers-1998-2", "core"),
                          ("3", "b", "1", "avengers-1998-1", "optional")])
        # Read in run a, unread in run b (data model 2.14): one progress row, on
        # run a's placement, and no longer a disagreement to report (task 0.8a).
        self.assertEqual([p["placement_id"] for p in read(self.out, "issue_progress")], ["1"])
        self.assertNotIn("completed in one run, not another", self.reasons())

    def test_an_issue_read_in_two_runs_is_read_in_each(self):
        self.extract([("a", "Avengers (1998) #1", True, "Core", None),
                      ("b", "Avengers (1998) #2", False, "Core", None),
                      ("b", "Avengers (1998) #1", True, "Core", None)])
        self.assertEqual([p["placement_id"] for p in read(self.out, "issue_progress")], ["1", "3"])

    def test_placement_ids_follow_sheet_order_across_runs(self):
        # D-16: ids are sheet positions, interleaved runs included, and contiguous.
        self.extract([("a", "Avengers (1998) #1", False, "Core", None),
                      ("b", "Avengers (1998) #9", False, "Core", None),
                      ("a", "Avengers (1998) #2", False, "Core", None)])
        self.assertEqual([(p["id"], p["run_id"], p["sequence"]) for p in read(self.out, "run_issues")],
                         [("1", "a", "1"), ("2", "b", "1"), ("3", "a", "2")])

    def test_a_label_repeated_inside_a_run_keeps_one_placement(self):
        # D-R2-1: the repeat is dropped and reported, and later sequences stay contiguous.
        self.extract([("a", "X-Men (1991) #8", False, "Core", None),
                      ("a", "X-Men (1991) #8", False, "Optional", None),
                      ("a", "X-Men (1991) #9", False, "Core", None)])
        self.assertEqual(len(read(self.out, "issues")), 2)
        self.assertEqual([(p["sequence"], p["issue_id"]) for p in read(self.out, "run_issues")],
                         [("1", "x-men-1991-8"), ("2", "x-men-1991-9")])
        self.assertIn("repeat placement dropped", self.reasons())

    def test_a_read_repeat_marks_the_kept_placement_read(self):
        # Same run, same issue: the dropped repeat's tick lands on the kept placement.
        self.extract([("a", "X-Men (1991) #8", False, "Core", None),
                      ("a", "X-Men (1991) #8", True, "Core", None)])
        (placement,) = read(self.out, "run_issues")
        self.assertEqual([p["placement_id"] for p in read(self.out, "issue_progress")], [placement["id"]])

    def test_workbook_reads_load_undated_not_stamped_with_the_load_time(self):
        # D-R3-1 / R2-10: no date in the sheet means precision 'none' and a blank completed_at.
        self.extract([("a", "Avengers (1998) #1", True, "Core", None)])
        (row,) = read(self.out, "issue_progress")
        self.assertEqual((row["completed_at"], row["completed_at_precision"]), ("", "none"))

    def test_negative_issue_numbers_get_their_own_id(self):
        self.extract([("a", "Deadpool (1997) #1", False, "Core", None),
                      ("a", "Deadpool (1997) #-1", False, "Core", None)])
        self.assertEqual([i["id"] for i in read(self.out, "issues")],
                         ["deadpool-1997-1", "deadpool-1997-minus-1"])
        self.assertNotIn("labels share a slug", self.reasons())

    def test_runs_no_longer_carry_writer_or_artists(self):
        self.extract([("a", "Avengers (1998) #1", False, "Core", None)])
        self.assertNotIn("writer", read(self.out, "runs")[0])
        wf = {r["id"]: r for r in read(self.out, "workbook_run_fields")}
        self.assertEqual((wf["a"]["writer"], wf["a"]["artists"]), ("Kurt Busiek", "George Perez"))


class LabelReview(WorkbookCase):
    def test_only_accepted_renames_apply_and_stale_ones_are_reported(self):
        ex.load_label_review(write_csv([
            {"label": "Pulse #1", "proposed_label": "The Pulse (2004) #1", "category": "year_added",
             "decision": "accept"},
            {"label": "Pulse #2", "proposed_label": "The Pulse (2004) #2", "category": "year_added",
             "decision": "reject"},
            {"label": "Pulse #3", "proposed_label": "The Pulse (2004) #3", "category": "year_added",
             "decision": ""},
            {"label": "Gone #1", "proposed_label": "Gone (2001) #1", "category": "year_added",
             "decision": "accept"},
        ]))
        ex.COVER_DATES["Pulse #1"] = ("2004-04-01", "hand", None)   # not yet rekeyed
        self.extract([("a", "Pulse #1", False, "Core", None),
                      ("a", "Pulse #2", False, "Core", None),
                      ("b", "The Pulse (2004) #1", True, "Core", None),
                      ("a", "Pulse #3", False, "Core", None)])
        issues = {i["label"]: i for i in read(self.out, "issues")}
        self.assertEqual(sorted(issues), ["Pulse #2", "Pulse #3", "The Pulse (2004) #1"])
        # The renamed row and the already-canonical row are now one issue.
        self.assertEqual(len([p for p in read(self.out, "run_issues")
                              if p["issue_id"] == issues["The Pulse (2004) #1"]["id"]]), 2)
        # The hand date still sat under the old label: used, and reported.
        self.assertEqual(issues["The Pulse (2004) #1"]["cover_date"], "2004-04-01")
        self.assertIn("keyed by pre-rename label", self.reasons())
        self.assertIn("stale label review", self.reasons())


class FractionIssueNumbers(WorkbookCase):
    def test_a_half_issue_gets_its_own_id_not_a_collision_with_twelve(self):
        self.extract([("a", "Ultimate Spider-Man (2000) #12", False, "Core", None),
                      ("a", "Ultimate Spider-Man (2000) #1⁄2", False, "Core", None),
                      ("b", "Wizard (1991) #½", False, "Core", None)])
        ids = {i["id"]: i["label"] for i in read(self.out, "issues")}
        self.assertEqual(ids, {"ultimate-spider-man-2000-12": "Ultimate Spider-Man (2000) #12",
                               "ultimate-spider-man-2000-1-2": "Ultimate Spider-Man (2000) #½",
                               "wizard-1991-1-2": "Wizard (1991) #½"})
        self.assertNotIn("labels share a slug", self.reasons())

    def test_one_and_a_half_keeps_its_glyph_and_is_not_eleven_halves(self):
        self.extract([("a", "Avengers (1998) #1½", False, "Core", None),
                      ("a", "Avengers (1998) #11", False, "Core", None),
                      ("b", "Avengers (1998) #11⁄2", False, "Core", None)])
        ids = {i["id"]: i["label"] for i in read(self.out, "issues")}
        self.assertEqual(ids, {"avengers-1998-11-2": "Avengers (1998) #1½",
                               "avengers-1998-11": "Avengers (1998) #11"})

    def test_clean_puts_fraction_glyphs_back_after_nfkc(self):
        self.assertEqual(ex.clean("Avengers (1998) #1½"), "Avengers (1998) #1½")
        self.assertEqual(ex.clean("Avengers (1998) #11⁄2"), "Avengers (1998) #1½")
        self.assertEqual(ex.clean("Ultimate Spider-Man (2000) #1⁄2"), "Ultimate Spider-Man (2000) #½")
        self.assertEqual(ex.clean("Wizard #¾"), "Wizard #¾")
        self.assertEqual(ex.clean("X #1/2"), "X #1/2")          # ASCII is a label_review matter
        self.assertNotEqual(ex.issue_slug("Wizard #¾"), ex.issue_slug("Wizard #34"))


class SlugParity(unittest.TestCase):
    """Task 1.3c: the app mints an issue's id with a TypeScript twin of
    issue_slug (src/lib/issue-slug.ts). Both sides check this one fixture, so a
    label added in the app and the same label loaded by extract are one issue."""

    def test_clean_and_issue_slug_match_the_shared_fixture(self):
        path = Path(__file__).parent.parent / "test" / "fixtures" / "issue-slugs.json"
        cases = json.loads(path.read_text(encoding="utf-8"))["cases"]
        self.assertTrue(any("½" in c["label"] for c in cases))
        for c in cases:
            with self.subTest(typed=c["typed"]):
                self.assertEqual(ex.clean(c["typed"]), c["label"])
                self.assertEqual(ex.issue_slug(c["label"]), c["id"])

    def test_book_ids_match_the_shared_fixture(self):
        """Task 1.4: a book pasted in the app and the same book loaded by extract
        get one id; a slug another book holds gets `-x`, on both sides."""
        path = Path(__file__).parent.parent / "test" / "fixtures" / "book-ids.json"
        cases = json.loads(path.read_text(encoding="utf-8"))["cases"]
        self.assertTrue(any(c["id"].endswith("-x") for c in cases))
        idx = ex.BookIndex()
        for c in cases:
            with self.subTest(title=c["title"]):
                self.assertEqual(idx.upsert(c["title"], c["author"]), c["id"])


class OrphanedSidecarRows(WorkbookCase):
    def test_sidecar_rows_for_labels_gone_from_the_sheet_are_reported_not_used(self):
        ex.COVER_DATES["Avengers (1998) #1"] = ("1998-02-01", "metron", 1)
        ex.COVER_DATES["Gone (2001) #9"] = ("2001-09-01", "hand", None)
        ex.ISSUE_CREDITS["Gone (2001) #9"] = [("Someone", None, "writer", "metron")]
        self.extract([("a", "Avengers (1998) #1", False, "Core", None)])
        orphans = [u for u in ex.UNRESOLVED
                   if u["reason"] == "sidecar row for a label not in the sheet"]
        self.assertEqual(sorted((u["table"], u["detail"].split(":")[0]) for u in orphans),
                         [("cover_dates", "Gone (2001) #9 (hand-entered)"),
                          ("issue_credits", "Gone (2001) #9")])
        # The label still in the sheet is used and not reported.
        self.assertEqual(read(self.out, "issues")[0]["cover_date"], "1998-02-01")


class RenameKeepsHandValues(WorkbookCase):
    def test_hand_values_under_the_old_label_beat_metron_values_under_the_new(self):
        ex.load_label_review(write_csv([
            {"label": "Pulse #1", "proposed_label": "The Pulse (2004) #1", "category": "year_added",
             "decision": "accept"}]))
        ex.COVER_DATES["Pulse #1"] = ("2004-04-01", "hand", None)
        ex.COVER_DATES["The Pulse (2004) #1"] = ("2004-05-01", "metron", 1)
        ex.ISSUE_CREDITS["Pulse #1"] = [("Me", None, "writer", "hand")]
        ex.ISSUE_CREDITS["The Pulse (2004) #1"] = [("B. Bendis", 5, "writer", "metron"),
                                                   ("Mark Bagley", 6, "artist", "metron")]
        self.extract([("a", "Pulse #1", False, "Core", None)])
        issue = read(self.out, "issues")[0]
        self.assertEqual((issue["cover_date"], issue["cover_date_source"]), ("2004-04-01", "hand"))
        credits = {(c["creator_id"], c["role"]) for c in read(self.out, "issue_credits")}
        self.assertEqual(credits, {("me", "writer"), ("mark-bagley", "artist")})


class StoryArcAndStoreDate(WorkbookCase):
    """Task 3.5 (TASK-078): the arc and the on-sale date reach seed/issues.csv,
    in the columns load.ps1, load.sh and load-comics.ps1 / .sh name, in order."""

    def test_arc_and_store_date_ride_into_the_seed_issues(self):
        ex.load_cover_dates(write_csv([
            {"label": "Avengers (1998) #1", "cover_date": "1998-02-01", "source": "metron",
             "store_date": "1997-12-17", "store_date_source": "metron", "metron_issue_id": "701"},
            {"label": "Avengers (1998) #2", "cover_date": "", "source": "",
             "store_date": "1997-12-03", "store_date_source": "hand", "metron_issue_id": ""},
            {"label": "Avengers (1998) #3", "cover_date": "1998-04-01", "source": "metron",
             "store_date": "1998-02-11", "store_date_source": "", "metron_issue_id": ""},
            # An on-sale date typed without its day would load as a guessed 1st: it loads nothing.
            {"label": "Avengers (1998) #4", "cover_date": "", "source": "",
             "store_date": "1998-03", "store_date_source": "hand", "metron_issue_id": ""},
        ]))
        ex.load_issue_details(write_csv([
            {"label": "Avengers (1998) #1", "story_title": "Once an Avenger", "story_title_source": "metron",
             "story_arc": "Once an Avenger; Busiek Avengers", "story_arc_source": "metron",
             "cover_url": "", "metron_issue_id": "701"},
            {"label": "Avengers (1998) #2", "story_title": "", "story_title_source": "",
             "story_arc": "Mine", "story_arc_source": "hand", "cover_url": "", "metron_issue_id": ""},
            {"label": "Avengers (1998) #3", "story_title": "", "story_title_source": "",
             "story_arc": "Unsourced", "story_arc_source": "", "cover_url": "", "metron_issue_id": ""},
        ]))
        self.extract([("a", "Avengers (1998) #1", False, "Core", None),
                      ("a", "Avengers (1998) #2", False, "Core", None),
                      ("a", "Avengers (1998) #3", False, "Core", None),
                      ("a", "Avengers (1998) #4", False, "Core", None)])
        with (self.out / "issues.csv").open(newline="", encoding="utf-8") as fh:
            header = next(csv.reader(fh))
        self.assertEqual(header, ["id", "label", "cover_date", "cover_date_source", "story_title",
                                  "story_title_source", "cover_url", "metron_id",
                                  "story_arc", "story_arc_source", "store_date", "store_date_source"])
        issues = {i["label"]: i for i in read(self.out, "issues")}
        pick = lambda label: tuple(issues[label][c] for c in
                                   ("story_arc", "story_arc_source", "store_date", "store_date_source"))
        self.assertEqual(pick("Avengers (1998) #1"),
                         ("Once an Avenger; Busiek Avengers", "metron", "1997-12-17", "metron"))
        self.assertEqual(pick("Avengers (1998) #2"), ("Mine", "hand", "1997-12-03", "hand"))
        # A value with no source loads as nothing, and is reported (the CHECK would refuse it).
        self.assertEqual(pick("Avengers (1998) #3"), ("", "", "", ""))
        self.assertEqual(pick("Avengers (1998) #4"), ("", "", "", ""))
        self.assertIn("story arc without a valid source", self.reasons())
        self.assertIn("store date without a valid source", self.reasons())
        self.assertIn("store date is not a full day", self.reasons())

    def test_a_sidecar_row_with_only_a_hand_store_date_is_reported_hand_entered(self):
        ex.STORE_DATES["Gone (2001) #9"] = ("2001-07-11", "hand")
        ex.STORE_DATES["Gone (2001) #10"] = ("2001-08-08", "metron")
        ex.COVER_DATES["Gone (2001) #10"] = ("2001-10-01", "metron", 1)
        self.extract([("a", "Avengers (1998) #1", False, "Core", None)])
        orphans = sorted(u["detail"].split(":")[0] for u in ex.UNRESOLVED
                         if u["reason"] == "sidecar row for a label not in the sheet")
        self.assertEqual(orphans, ["Gone (2001) #10", "Gone (2001) #9 (hand-entered)"])

    def test_loaders_name_the_same_columns_in_the_same_order(self):
        root = Path(__file__).parent
        want = ("issues(id,label,cover_date,cover_date_source,story_title,story_title_source,cover_url,"
                "metron_id,story_arc,story_arc_source,store_date,store_date_source)")
        for name in ("load.ps1", "load.sh", "load-comics.ps1", "load-comics.sh"):
            self.assertIn(want, (root / name).read_text(encoding="utf-8"), name)

    def test_a_hand_arc_under_the_old_label_survives_a_rename(self):
        ex.load_label_review(write_csv([
            {"label": "Pulse #1", "proposed_label": "The Pulse (2004) #1", "category": "year_added",
             "decision": "accept"}]))
        ex.ISSUE_DETAILS["Pulse #1"] = {"story_arc": "Mine", "story_arc_source": "hand"}
        ex.ISSUE_DETAILS["The Pulse (2004) #1"] = {"story_arc": "Theirs", "story_arc_source": "metron"}
        ex.STORE_DATES["Pulse #1"] = ("2004-03-10", "hand")
        ex.STORE_DATES["The Pulse (2004) #1"] = ("2004-03-17", "metron")
        self.extract([("a", "Pulse #1", False, "Core", None)])
        issue = read(self.out, "issues")[0]
        self.assertEqual((issue["story_arc"], issue["store_date"]), ("Mine", "2004-03-10"))


class DetailsAndCredits(WorkbookCase):
    def test_titles_credits_and_creators(self):
        ex.load_issue_details(write_csv([
            {"label": "Avengers (1998) #1", "story_title": "Once an Avenger", "story_title_source": "metron",
             "cover_url": "https://static.metron.cloud/a1.jpg", "metron_issue_id": "701"},
            {"label": "Avengers (1998) #2", "story_title": "Unsourced", "story_title_source": "",
             "cover_url": "", "metron_issue_id": ""},
        ]))
        ex.load_issue_credits(write_csv([
            {"label": "Avengers (1998) #1", "creator": "Kurt Busiek", "metron_creator_id": "11", "role": "writer", "source": "metron"},
            {"label": "Avengers (1998) #1", "creator": "George Pérez", "metron_creator_id": "12", "role": "artist", "source": "metron"},
            {"label": "Avengers (1998) #1", "creator": "Kurt Busiek", "metron_creator_id": "11", "role": "writer", "source": "metron"},
            {"label": "Avengers (1998) #2", "creator": "Kurt Busiek", "metron_creator_id": "", "role": "writer", "source": "hand"},
            {"label": "Avengers (1998) #2", "creator": "Someone", "metron_creator_id": "", "role": "editor", "source": "metron"},
            {"label": "Old #1", "creator": "Stan Lee", "metron_creator_id": "13", "role": "writer", "source": "metron"},
        ]))
        self.extract([("a", "Avengers (1998) #1", False, "Core", None),
                      ("a", "Avengers (1998) #2", False, "Core", None),
                      ("b", "Old #1", False, "Core", None)])
        issues = {i["label"]: i for i in read(self.out, "issues")}
        a1 = issues["Avengers (1998) #1"]
        self.assertEqual((a1["story_title"], a1["story_title_source"], a1["metron_id"]),
                         ("Once an Avenger", "metron", "701"))
        self.assertEqual(issues["Avengers (1998) #2"]["story_title"], "")
        self.assertIn("story title without a valid source", self.reasons())
        self.assertIn("unknown role", self.reasons())

        creators = {c["id"]: c for c in read(self.out, "creators")}
        self.assertEqual(sorted(creators), ["george-perez", "kurt-busiek", "stan-lee"])
        self.assertEqual(creators["kurt-busiek"]["metron_id"], "11")
        credits = [(c["issue_id"], c["creator_id"], c["role"], c["source"])
                   for c in read(self.out, "issue_credits")]
        # Duplicate row collapsed; the hand credit resolves to the same creator.
        self.assertEqual(credits, [
            ("avengers-1998-1", "kurt-busiek", "writer", "metron"),
            ("avengers-1998-1", "george-perez", "artist", "metron"),
            ("avengers-1998-2", "kurt-busiek", "writer", "hand"),
            ("old-1", "stan-lee", "writer", "metron"),
        ])
        # Both sheet writers (Kurt Busiek, Stan Lee) appear in their runs' credits.
        self.assertNotIn("workbook writer not in credits", self.reasons())

    def test_workbook_writer_that_credits_contradict_is_reported(self):
        ex.load_issue_credits(write_csv([
            {"label": "Avengers (1998) #1", "creator": "Mark Waid", "metron_creator_id": "14",
             "role": "writer", "source": "metron"},
        ]))
        self.extract([("a", "Avengers (1998) #1", False, "Core", None)])
        self.assertIn("workbook writer not in credits", self.reasons())


class CreatorAliases(WorkbookCase):
    RUNS = [("a", "Run A", "Thor", "Walt Simonson", None)]

    def test_sheet_writer_under_another_spelling_matches_the_credits(self):
        ex.load_issue_credits(write_csv([
            {"label": "Thor #337", "creator": "Walter Simonson", "metron_creator_id": "15",
             "role": "writer", "source": "metron"},
        ]))
        ex.load_creator_aliases(write_csv([{"alias": "Walt Simonson", "creator": "Walter Simonson"}]))
        self.extract([("a", "Thor #337", False, "Core", None)])
        self.assertNotIn("workbook writer not in credits", self.reasons())

    def test_hand_credit_under_an_alias_is_the_same_creator(self):
        ex.load_issue_credits(write_csv([
            {"label": "Thor #337", "creator": "Walter Simonson", "metron_creator_id": "15",
             "role": "writer", "source": "metron"},
            {"label": "Thor #338", "creator": "walt simonson", "metron_creator_id": "",
             "role": "artist", "source": "hand"},
        ]))
        ex.load_creator_aliases(write_csv([{"alias": "Walt Simonson", "creator": "Walter Simonson"}]))
        self.extract([("a", "Thor #337", False, "Core", None),
                      ("a", "Thor #338", False, "Core", None)])
        creators = read(self.out, "creators")
        self.assertEqual([(c["id"], c["name"], c["metron_id"]) for c in creators],
                         [("walter-simonson", "Walter Simonson", "15")])
        credits = {(c["issue_id"], c["creator_id"], c["source"]) for c in read(self.out, "issue_credits")}
        self.assertEqual(credits, {("thor-337", "walter-simonson", "metron"),
                                   ("thor-338", "walter-simonson", "hand")})

    def test_without_the_alias_they_stay_apart_and_are_reported(self):
        ex.load_issue_credits(write_csv([
            {"label": "Thor #337", "creator": "Walter Simonson", "metron_creator_id": "15",
             "role": "writer", "source": "metron"},
        ]))
        self.extract([("a", "Thor #337", False, "Core", None)])
        self.assertIn("workbook writer not in credits", self.reasons())

    def test_only_accepted_review_rows_count_as_aliases(self):
        ex.load_creator_aliases(write_csv([
            {"alias": "Walt Simonson", "creator": "Walter Simonson", "metron_creator_id": "15",
             "decision": "yes"},
            {"alias": "Lou Simonson", "creator": "Louise Simonson", "metron_creator_id": "667",
             "decision": "reject"},
            {"alias": "Mike Allred", "creator": "Michael Allred", "metron_creator_id": "40",
             "decision": ""},
        ]))
        self.assertEqual(ex.canonical_creator("Walt Simonson"), "Walter Simonson")
        self.assertEqual(ex.canonical_creator("Lou Simonson"), "Lou Simonson")
        self.assertEqual(ex.canonical_creator("Mike Allred"), "Mike Allred")

    def test_an_alias_claimed_by_two_creators_keeps_the_first_and_is_reported(self):
        ex.load_creator_aliases(write_csv([
            {"alias": "J. Romita", "creator": "John Romita Sr."},
            {"alias": "J. Romita", "creator": "John Romita Jr."},
        ]))
        self.assertEqual(ex.canonical_creator("J. Romita"), "John Romita Sr.")
        self.assertIn("alias names two creators", self.reasons())


class ComicsOnly(WorkbookCase):
    """Task 1.29 (D-128): after the books cutover, `--comics-only` refreshes the
    comics seed from Comics.xlsx and neither reads nor writes a books file."""

    # Everything a full extract writes that isn't the comics seed: the books
    # seed, the not-loaded books lists, and the two reports.
    BOOKS_FILES = ["authors", "book_series", "book_universes", "book_subseries", "books", "book_genres",
                   "book_status", "read_events", "calibre_created", "held_books", "reading_plan",
                   "series_follows", "author_follows", "universe_follows", "releases", "external_lists",
                   "workbook_reads", "workbook_plans", "workbook_placeholders", "unresolved", "calibre_changes"]

    ROWS = [("a", "Avengers (1963) #1", None, "core", None)]

    def main(self, *args):
        from unittest import mock
        with mock.patch("sys.stdout"), mock.patch("sys.stderr"):
            return ex.main(list(args))

    def listing(self):
        return sorted(p.stem for p in self.out.glob("*.csv"))

    def test_extract_comics_writes_exactly_the_comics_seed(self):
        self.extract(self.ROWS)
        self.assertEqual(self.listing(), sorted(ex.COMICS_SEED))

    def test_runs_without_books_and_writes_only_comics_files(self):
        wb = build_workbook(self.ROWS, self.RUNS)
        self.assertEqual(self.main("--comics-only", "--comics", str(wb), "--out", str(self.out)), 0)
        self.assertEqual(self.listing(), sorted([*ex.COMICS_SEED, "comics_unresolved"]))
        self.assertEqual([r["label"] for r in read(self.out, "issues")], ["Avengers (1963) #1"])

    def test_leaves_every_books_file_as_it_was(self):
        import os
        stamp = 1_600_000_000
        for name in self.BOOKS_FILES:
            path = self.out / f"{name}.csv"
            path.write_bytes(f"planted {name}\r\n".encode())
            os.utime(path, (stamp, stamp))
        (self.out / "runs.csv").write_text("stale\n", encoding="utf-8")

        wb = build_workbook(self.ROWS, self.RUNS)
        self.assertEqual(self.main("--comics-only", "--comics", str(wb), "--out", str(self.out)), 0)

        for name in self.BOOKS_FILES:
            path = self.out / f"{name}.csv"
            self.assertEqual(path.read_bytes(), f"planted {name}\r\n".encode(), name)
            self.assertEqual(int(path.stat().st_mtime), stamp, name)
        self.assertEqual([r["id"] for r in read(self.out, "runs")], ["a", "b"])

    def test_books_or_a_books_flag_with_comics_only_is_an_error(self):
        import io
        from unittest import mock
        wb = build_workbook(self.ROWS, self.RUNS)
        for extra in (["--books", "Books.xlsx"], ["--book-review", "book_review.csv"],
                      ["--calibre-books", "calibre_books.csv"], ["--with-plan"]):
            err = io.StringIO()
            with self.subTest(extra=extra), mock.patch("sys.stdout"), mock.patch("sys.stderr", err), \
                    self.assertRaises(SystemExit) as raised:
                ex.main(["--comics-only", "--comics", str(wb), "--out", str(self.out), *extra])
            self.assertEqual(raised.exception.code, 2)
            self.assertIn(f"--comics-only reads no books: {extra[0]}", err.getvalue())
        self.assertEqual(self.listing(), [])

    def test_books_is_still_required_without_comics_only(self):
        wb = build_workbook(self.ROWS, self.RUNS)
        with self.assertRaises(SystemExit) as raised:
            self.main("--comics", str(wb), "--out", str(self.out))
        self.assertEqual(raised.exception.code, 2)


class BookWordCountSource(unittest.TestCase):
    """books_word_count_source_check: the source is null exactly when the count is."""

    def test_a_typed_count_is_stated_and_no_count_has_no_source(self):
        idx = ex.BookIndex()
        counted = idx.upsert("Piranesi", "Susanna Clarke", word_count=85000)
        bare = idx.upsert("The Way of Kings", "Brandon Sanderson")
        books = {b["id"]: b for b in idx.by_key.values()}
        self.assertEqual(books[counted]["word_count_source"], "stated")
        self.assertIsNone(books[bare]["word_count"])
        self.assertIsNone(books[bare]["word_count_source"])

    def test_a_count_found_on_a_later_tab_makes_the_book_stated(self):
        idx = ex.BookIndex()
        bid = idx.upsert("Piranesi", "Susanna Clarke")
        idx.upsert("Piranesi", word_count=85000)
        idx.finish()  # task 1.13: an authorless sighting joins its book here
        book = next(b for b in idx.by_key.values() if b["id"] == bid)
        self.assertEqual((book["word_count"], book["word_count_source"]), (85000, "stated"))


class BookStatusFinishDate(unittest.TestCase):
    """Task 1.5 (D-21): book_status.csv carries a finish date and its precision,
    never a year column. Task 1.13 (D-41): a Read tab loads no read state, so
    every workbook row is an undated to_read; the read is listed for hand entry."""

    def test_a_read_tab_loads_no_read_and_every_row_is_undated(self):
        import pandas as pd
        from unittest import mock
        path = Path(tempfile.mkdtemp()) / "Books.xlsx"
        with pd.ExcelWriter(path) as xw:
            pd.DataFrame([("Piranesi", "Susanna Clarke", None, "Fantasy", None),
                          ("The Way of Kings", "Brandon Sanderson", None, "Fantasy", None)],
                         columns=["Book", "Author", "Series", "Genre", "Words"]) \
                .to_excel(xw, sheet_name="To-Read Master List", index=False)
            pd.DataFrame({"Fantasy": ["Piranesi"]}).to_excel(xw, sheet_name="Read 2024", index=False)
            pd.DataFrame(columns=["Title", "Author", "Series", "Date"]) \
                .to_excel(xw, sheet_name="Coming Out", index=False)
            pd.DataFrame(columns=["Series", "Total Books"]).to_excel(xw, sheet_name="Series", index=False)
        out = Path(tempfile.mkdtemp())
        with mock.patch("sys.stdout"):
            ex.extract_books(path, out)

        with (out / "book_status.csv").open(newline="", encoding="utf-8") as fh:
            header = next(csv.reader(fh))
        # No year_rank: a rank belongs to a read, in read_events.csv (task 3.4b).
        self.assertEqual(header, ["user_id", "book_id", "status", "finished_on", "finished_on_precision", "rating"])
        rows = {r["book_id"].split("-")[0]: r for r in read(out, "book_status")}
        self.assertEqual((rows["piranesi"]["status"], rows["piranesi"]["finished_on"],
                          rows["piranesi"]["finished_on_precision"]), ("to_read", "", "none"))
        self.assertEqual((rows["the"]["status"], rows["the"]["finished_on"],
                          rows["the"]["finished_on_precision"]), ("to_read", "", "none"))
        self.assertEqual([(r["title"], r["year"], r["tab"]) for r in read(out, "workbook_reads")],
                         [("Piranesi", "2024", "Read 2024")])


class ReadingPlanPeriod(unittest.TestCase):
    """Task 1.7 (D-13, D-37): --with-plan writes the To-Read tabs as reading_plan
    rows with one period column and an ordinal; a To-Read tab is a bare year, so
    the ordinal is blank. Without the flag the plan starts empty."""

    def extract(self, with_plan: bool) -> Path:
        import pandas as pd
        from unittest import mock
        path = Path(tempfile.mkdtemp()) / "Books.xlsx"
        with pd.ExcelWriter(path) as xw:
            pd.DataFrame([("Piranesi", "Susanna Clarke", None, "Fantasy", None),
                          ("Light Bringer", "Pierce Brown", None, "Sci-Fi", None)],
                         columns=["Book", "Author", "Series", "Genre", "Words"]) \
                .to_excel(xw, sheet_name="To-Read Master List", index=False)
            # Light Bringer is planned in two years; Piranesi is listed twice in 2027.
            pd.DataFrame({"Fantasy": ["Light Bringer"]}).to_excel(xw, sheet_name="To-Read 2026", index=False)
            pd.DataFrame({"Fantasy": ["Piranesi", "Piranesi"], "Sci-Fi": ["Light Bringer", None]}) \
                .to_excel(xw, sheet_name="To-Read 2027", index=False)
            pd.DataFrame(columns=["Title", "Author", "Series", "Date"]) \
                .to_excel(xw, sheet_name="Coming Out", index=False)
            pd.DataFrame(columns=["Series", "Total Books"]).to_excel(xw, sheet_name="Series", index=False)
        out = Path(tempfile.mkdtemp())
        ex.UNRESOLVED.clear()
        with mock.patch("sys.stdout"):
            ex.extract_books(path, out, with_plan=with_plan)
        return out

    def header(self, out: Path) -> list[str]:
        with (out / "reading_plan.csv").open(newline="", encoding="utf-8") as fh:
            return next(csv.reader(fh))

    def test_with_plan_writes_a_period_and_a_blank_ordinal_per_year(self):
        out = self.extract(with_plan=True)
        self.assertEqual(self.header(out), ["user_id", "book_id", "period", "ordinal"])
        rows = sorted((r["book_id"], r["period"], r["ordinal"]) for r in read(out, "reading_plan"))
        self.assertEqual(rows, [("light-bringer-pierce-brown", "2026", ""),
                                ("light-bringer-pierce-brown", "2027", ""),
                                ("piranesi-susanna-clarke", "2027", "")])
        self.assertTrue(all(r["user_id"] == "$OWNER" for r in read(out, "reading_plan")))
        self.assertIn("duplicate book/period", [u["reason"] for u in ex.UNRESOLVED])

    def test_without_the_flag_no_plan_rows_are_written(self):
        out = self.extract(with_plan=False)
        self.assertEqual(self.header(out), ["user_id", "book_id", "period", "ordinal"])
        self.assertEqual(read(out, "reading_plan"), [])


MASTER_COLUMNS = ["Book", "Author", "Series", "Genre", "Words"]


def build_books(master: list[tuple], tabs: dict | None = None,
                coming_out: list[tuple] = (), series: list[tuple] = ()) -> Path:
    """A minimal Books.xlsx: the master list, Coming Out and Series, plus `tabs`
    (sheet name -> DataFrame)."""
    import pandas as pd
    path = Path(tempfile.mkdtemp()) / "Books.xlsx"
    with pd.ExcelWriter(path) as xw:
        pd.DataFrame(list(master), columns=MASTER_COLUMNS) \
            .to_excel(xw, sheet_name="To-Read Master List", index=False)
        for name, df in (tabs or {}).items():
            df.to_excel(xw, sheet_name=name, index=False)
        pd.DataFrame(list(coming_out), columns=["Title", "Author", "Series", "Date"]) \
            .to_excel(xw, sheet_name="Coming Out", index=False)
        if "Series" not in (tabs or {}):
            pd.DataFrame(list(series), columns=["Series", "Total Books"]) \
                .to_excel(xw, sheet_name="Series", index=False)
    return path


# Task 6.19 (TASK-131, D-94): sidecars as the owner's were before the ETL
# stopped carrying the retired lookup: book_details.csv with its old header and
# 1.14's rows, decided and undecided `open library` rows in book_review.csv,
# and a Calibre sidecar giving each book an id and #pages. Data, not code, so
# no etl/*.py names the lookup (6.19's Check). test/books-load.test.ts loads them.
BEFORE_6_19 = Path(__file__).parent / "testdata" / "before-6.19"
BEFORE_6_19_BOOKS = [("The Way of Kings", "Brandon Sanderson", None, None, None),
                     ("Elantris", "Brandon Sanderson", None, None, None),
                     ("Mistborn", "Brandon Sanderson", None, None, None),
                     ("Warbreaker", "Brandon Sanderson", None, None, None),
                     ("Edgedancer Novella", "Brandon Sanderson", None, None, None)]


def before_6_19(name: str) -> tuple[list[str], list[dict]]:
    """One of the fixture sidecars: its header, and its rows."""
    with (BEFORE_6_19 / f"{name}.csv").open(newline="", encoding="utf-8") as fh:
        r = csv.DictReader(fh)
        return list(r.fieldnames or []), list(r)


def before_6_19_workbooks() -> tuple[Path, Path]:
    """Comics.xlsx (one run, one issue) and Books.xlsx (BEFORE_6_19_BOOKS)."""
    comics = build_workbook([("a", "Avengers (1998) #1", False, "Core", None)],
                            [("a", "Run A", "Avengers", "Kurt Busiek", "George Perez")])
    return comics, build_books(BEFORE_6_19_BOOKS)


SERIES_COLUMNS = ["Series", "Author", "Percent Read", "Words", "Books Read", "Total Books", "Completed"]


def series_tab(*groups):
    """The workbook's Series tab (task 1.15): a group row (name, author, total
    books, ticked Completed), then one row per listed book (title, words)."""
    import pandas as pd
    rows = []
    for name, author, total, listed in groups:
        rows.append([name, author, 1.0, None, len(listed), total, True])
        rows += [[None, None, None, words, title, None, None] for title, words in listed]
    return pd.DataFrame(rows, columns=SERIES_COLUMNS)


def tab(*books, series=()):
    """An author or universe tab: Completed, Type, Book, Series, Published."""
    series = list(series) or [None] * len(books)
    return df({"Completed": [True] * len(books), "Type": ["Novel"] * len(books), "Book": list(books),
               "Series": series, "Published": [2010] * len(books)})


class BookCase(unittest.TestCase):
    def setUp(self):
        ex.UNRESOLVED.clear()
        self.out = Path(tempfile.mkdtemp())
        self.review = Path(tempfile.mkdtemp()) / "book_review.csv"
        self.printed = ""

    def extract(self, path: Path, with_plan: bool = False) -> None:
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        buf = io.StringIO()
        with redirect_stdout(buf):
            ex.extract_books(path, self.out, with_plan=with_plan, book_review=self.review)
        self.printed = buf.getvalue()

    def books(self) -> dict[str, dict]:
        return {b["id"]: b for b in read(self.out, "books")}

    def status(self) -> dict[str, str]:
        return {r["book_id"]: r["status"] for r in read(self.out, "book_status")}

    def review_rows(self) -> list[dict]:
        with self.review.open(newline="", encoding="utf-8") as fh:
            return list(csv.DictReader(fh))

    def decide(self, match, decision: str, keep: str = "") -> None:
        """Decide every review row `match` picks, as the owner would in Excel."""
        rows = self.review_rows()
        hit = [r for r in rows if match(r)]
        self.assertEqual(len(hit), 1, rows)
        hit[0].update(decision=decision, keep=keep)
        with self.review.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.BOOK_REVIEW_COLUMNS)
            w.writeheader()
            w.writerows(rows)

    def reasons(self) -> list[str]:
        return [u["reason"] for u in ex.UNRESOLVED]


def df(columns: dict):
    """A tab of ragged columns, padded with blanks."""
    import pandas as pd
    n = max(len(v) for v in columns.values())
    return pd.DataFrame({k: list(v) + [None] * (n - len(v)) for k, v in columns.items()})


class BookReview(BookCase):
    """Task 1.13 (D-25a, D-41, D-68): one book per title and author, a merge
    review extract proposes and the owner decides, and no reads from the workbook."""

    def test_two_books_sharing_a_title_load_as_two_rows_with_one_same_title_row(self):
        self.extract(build_books([("Red Queen", "Victoria Aveyard", None, "Fantasy", None),
                                  ("Red Queen", "Christina Henry", None, "Fantasy", None)]))
        self.assertEqual(set(self.books()), {"red-queen-victoria-aveyard", "red-queen-christina-henry"})
        same = [r for r in self.review_rows() if r["reason"] == "same title"]
        self.assertEqual(len(same), 1)
        self.assertEqual((same[0]["kind"], same[0]["a"], same[0]["b"], same[0]["decision"]),
                         ("book", "Red Queen", "Red Queen", ""))
        self.assertEqual({same[0]["a_author"], same[0]["b_author"]}, {"Victoria Aveyard", "Christina Henry"})
        self.assertIn("1 book pairs await review", self.printed)

    def test_an_authorless_to_read_sighting_joins_its_one_authored_match(self):
        self.extract(build_books([("Piranesi", "Susanna Clarke", None, None, None)],
                                 {"To-Read 2027": df({"Fantasy": ["Piranesi"]})}), with_plan=True)
        self.assertEqual(list(self.books()), ["piranesi-susanna-clarke"])
        self.assertEqual(self.status(), {"piranesi-susanna-clarke": "to_read"})
        self.assertEqual([r["book_id"] for r in read(self.out, "reading_plan")], ["piranesi-susanna-clarke"])
        self.assertEqual(self.review_rows(), [])

    def test_books_csv_has_no_genre_and_the_listings_keep_theirs(self):
        """Task 4.5, TASK-089 (D-98), AC-4: a book's genres are Calibre's
        (book_genres.csv), so books.csv has no genre column, whichever tab named
        one: the master list's Genre, a To-Read genre column, a Read tab's.
        workbook_reads.csv and workbook_plans.csv still list the workbook's."""
        read_tab = df({"Fantasy": ["Piranesi", 1], "Unnamed: 1": [None, None]})
        self.extract(build_books([("Piranesi", "Susanna Clarke", None, "Fantasy", None)],
                                 {"To-Read 2027": df({"Horror": ["Piranesi"]}),
                                  "To-Read 2030": df({"Mystery": ["Someday Book"]}),
                                  "Read 2024": read_tab}), with_plan=True)
        with (self.out / "books.csv").open(newline="", encoding="utf-8") as fh:
            header = next(csv.reader(fh))
        self.assertEqual(header, ex.BOOK_COLUMNS)
        self.assertNotIn("genre", header)
        self.assertEqual(list(self.books()), ["piranesi-susanna-clarke"])
        self.assertEqual([(r["title"], r["genre"]) for r in read(self.out, "workbook_reads")],
                         [("Piranesi", "Fantasy")])
        self.assertEqual([(r["title"], r["genre"]) for r in read(self.out, "workbook_plans")],
                         [("Someday Book", "Mystery")])

    def test_a_one_letter_typo_is_proposed_not_merged_then_merged_under_keep(self):
        path = build_books([("The Lightning Theif", "Rick Riordan", None, "Fantasy", None),
                            ("The Lightning Thief", "Rick Riordan", None, "Fantasy", None),
                            ("The Sea of Monsters", "Rick Riordan", None, "Fantasy", None)])
        self.extract(path)
        self.assertEqual(set(self.books()), {"the-lightning-theif-rick-riordan",
                                             "the-lightning-thief-rick-riordan",
                                             "the-sea-of-monsters-rick-riordan"})
        typo = [r for r in self.review_rows() if r["kind"] == "book"]
        self.assertEqual(len(typo), 1, typo)
        self.assertEqual(({typo[0]["a"], typo[0]["b"]}, typo[0]["reason"]),
                         ({"The Lightning Theif", "The Lightning Thief"}, "similar"))
        self.assertGreaterEqual(float(typo[0]["similarity"]), 0.4)

        self.decide(lambda r: r["kind"] == "book", "merge", keep="The Lightning Thief")
        self.extract(path)
        self.assertEqual(set(self.books()), {"the-lightning-thief-rick-riordan",
                                             "the-sea-of-monsters-rick-riordan"})
        self.assertEqual(self.books()["the-lightning-thief-rick-riordan"]["title"], "The Lightning Thief")
        self.assertEqual(self.status(), {"the-lightning-thief-rick-riordan": "to_read",
                                         "the-sea-of-monsters-rick-riordan": "to_read"})

    def test_a_series_pattern_under_half_is_not_proposed(self):
        """D-92: Artemis Fowl's own titles score 0.41 to 0.46 against each
        other, and are two books each. They are not worth a review row."""
        titles = ["Artemis Fowl", "Artemis Fowl: The Lost Colony", "Artemis Fowl: The Time Paradox"]
        self.assertTrue(all(ex.SIMILAR_AT <= ex.trgm_similarity(a, b) < ex.PAIR_SIMILAR_AT
                            for a, b in (titles[0:2], titles[1:3])))
        self.extract(build_books([(t, "Eoin Colfer", None, None, None) for t in titles]))
        self.assertEqual(len(self.books()), 3)
        self.assertEqual(self.review_rows(), [])

    def test_names_that_differ_only_by_a_number_are_not_proposed(self):
        self.extract(build_books([("Saga Vol 1", "Brian K. Vaughan", None, None, None),
                                  ("Saga Vol 2", "Brian K. Vaughan", None, None, None),
                                  ("The Dark Tower II", "Stephen King", None, None, None),
                                  ("The Dark Tower III", "Stephen King", None, None, None)]))
        self.assertEqual(len(self.books()), 4)
        self.assertEqual(self.review_rows(), [])

    def test_a_decision_survives_a_second_extract(self):
        path = build_books([("Red Queen", "Victoria Aveyard", None, None, None),
                            ("Red Queen", "Christina Henry", None, None, None)])
        self.extract(path)
        self.decide(lambda r: r["reason"] == "same title", "separate")
        self.extract(path)
        rows = self.review_rows()
        self.assertEqual([(r["reason"], r["decision"]) for r in rows], [("same title", "separate")])
        self.assertIn("0 book pairs await review", self.printed)
        self.assertEqual(len(self.books()), 2)

    def test_reads_in_the_workbook_create_no_book_and_no_read_row(self):
        read_tab = df({"Fantasy": ["The Way of Kings", "Words of Radiance", None, 2, None, "Cosmere"],
                       "Horror": [None, None, None, 0, None, "Brom"],
                       "Unnamed: 2": [None, None, "Books", 2, None, None]})
        top = df({"Unnamed: 0": [1, 2], "2024": ["The Way of Kings", "Dune"]})
        king = df({"Completed": [True, False], "Type": ["Novel", "Novel"], "Book": ["Carrie", "It"],
                   "Series": [None, None], "Word Count": [64000, 444000], "Published": [1974, 1986]})
        self.extract(build_books([("Piranesi", "Susanna Clarke", None, None, None)],
                                 {"Read 2024": read_tab, "Top Books": top, "Stephen King": king}))
        # The Stephen King tab loads no book, and its Completed tick lists no read
        # (owner, 2026-12-01).
        self.assertEqual(set(self.books()), {"piranesi-susanna-clarke"})
        self.assertEqual(self.status(), {"piranesi-susanna-clarke": "to_read"})
        reads = [(r["title"], r["year"], r["genre"], r["tab"], r["rank"]) for r in read(self.out, "workbook_reads")]
        self.assertEqual(sorted(reads), sorted([
            ("The Way of Kings", "2024", "Fantasy", "Read 2024", ""),
            ("Words of Radiance", "2024", "Fantasy", "Read 2024", ""),
            ("The Way of Kings", "2024", "", "Top Books", "1"),
            ("Dune", "2024", "", "Top Books", "2"),
        ]))

    def test_a_completion_tab_loads_no_book(self):
        """Owner, 2026-12-01, at the books cutover: the Stephen King, Dresden,
        Cosmere and Riordanverse tabs load no books. A book one of them lists
        loads from another tab, with that tab's values, or not at all: the
        Dresden short story only the tab lists is no book."""
        king = df({"Completed": [True], "Type": ["Novel"], "Book": ["Carrie"], "Series": [None],
                   "Word Count": [64000], "Published": [1974]})
        dresden = tab("Storm Front", "Backup", series=["The Dresden Files #1", "The Dresden Files #10.5"])
        self.extract(build_books([("Carrie", "Stephen King", None, "Horror", None),
                                  ("Storm Front", "Jim Butcher", "The Dresden Files #1", "Fantasy", None)],
                                 {"Stephen King": king, "Dresden": dresden}))
        books = self.books()
        self.assertEqual(set(books), {"carrie-stephen-king", "storm-front-jim-butcher"})
        carrie = books["carrie-stephen-king"]
        self.assertEqual((carrie["word_count"], carrie["published_year"]), ("", ""))
        self.assertEqual(self.status(), {"carrie-stephen-king": "to_read", "storm-front-jim-butcher": "to_read"})
        self.assertEqual(read(self.out, "workbook_reads"), [])

    def test_year_tabs_are_found_by_name(self):
        self.extract(build_books([], {"Read 2031": df({"Fantasy": ["Dune", 1]}),
                                      "To-Read 2025": df({"Fantasy": ["Mort"]}),
                                      "To-Read 2031": df({"Fantasy": ["Sourcery"]})}), with_plan=True)
        self.assertEqual([(r["title"], r["year"]) for r in read(self.out, "workbook_reads")], [("Dune", "2031")])
        self.assertEqual(self.status(), {"mort": "to_read"})
        self.assertEqual([(r["book_id"], r["period"]) for r in read(self.out, "reading_plan")], [("mort", "2025")])
        self.assertEqual([(r["title"], r["year"]) for r in read(self.out, "workbook_plans")], [("Sourcery", "2031")])

    def test_a_to_read_tab_from_2028_on_loads_nothing_and_is_listed(self):
        """Owner, 2026-10-19: plans from 2028 on are speculative. Their tabs make
        no book, status or plan row; a title also on the master list still loads
        from there, with no plan (Someday)."""
        self.extract(build_books([("Piranesi", "Susanna Clarke", None, "Fantasy", None)],
                                 {"To-Read 2027": df({"Fantasy": ["Mort"]}),
                                  "To-Read 2028": df({"Fantasy": ["Piranesi", "Sourcery"],
                                                      "Horror": ["The Troop"]})}), with_plan=True)
        self.assertEqual(set(self.books()), {"piranesi-susanna-clarke", "mort"})
        self.assertEqual(self.status(), {"piranesi-susanna-clarke": "to_read", "mort": "to_read"})
        self.assertEqual([(r["book_id"], r["period"]) for r in read(self.out, "reading_plan")], [("mort", "2027")])
        self.assertEqual(sorted((r["title"], r["year"], r["genre"], r["tab"]) for r in read(self.out, "workbook_plans")),
                         [("Piranesi", "2028", "Fantasy", "To-Read 2028"), ("Sourcery", "2028", "Fantasy", "To-Read 2028"),
                          ("The Troop", "2028", "Horror", "To-Read 2028")])

    def test_a_merged_and_a_folded_sighting_of_one_book_in_one_tab_are_one_plan_row(self):
        """1.7's duplicate check runs on the final id: `Piranisi` reaches the
        book through a merge, `Piranesi` through the authorless fold."""
        path = build_books([("Piranesi", "Susanna Clarke", None, None, None)],
                           {"To-Read 2027": df({"Fantasy": ["Piranesi", "Piranisi"]})})
        self.extract(path, with_plan=True)
        self.decide(lambda r: r["kind"] == "book", "merge", keep="Piranesi")
        self.extract(path, with_plan=True)
        self.assertEqual(list(self.books()), ["piranesi-susanna-clarke"])
        self.assertEqual([(r["book_id"], r["period"]) for r in read(self.out, "reading_plan")],
                         [("piranesi-susanna-clarke", "2027")])
        self.assertIn("duplicate book/period", self.reasons())

    def test_trigram_similarity_is_pg_trgms(self):
        self.assertAlmostEqual(ex.trgm_similarity("word", "words"), 4 / 7)
        self.assertAlmostEqual(ex.trgm_similarity("word", "two words"), 4 / 11)


class BookReviewMerge(BookCase):
    """Task 1.13 AC-2: a merge moves every reference to the kept spelling."""

    def test_merging_two_author_and_series_spellings_moves_every_reference(self):
        path = build_books(
            [("The Hobbit", "J.R.R. Tolkien", "Middle-earth #1", None, None),
             ("The Children of Hurin", "J.R.R. Tolkein", "Middle-earh #3", None, None)],
            coming_out=[("The Silmarillion", "J.R.R. Tolkein", "Middle-earh #2", "2027-09-01")],
            series=[("Middle-earh", 5)])
        self.extract(path)
        self.assertEqual(len(read(self.out, "authors")), 2)
        self.decide(lambda r: r["kind"] == "author", "merge", keep="J.R.R. Tolkien")
        self.decide(lambda r: r["kind"] == "series", "merge", keep="Middle-earth")
        self.extract(path)

        self.assertEqual(read(self.out, "authors"), [{"id": "j-r-r-tolkien", "name": "J.R.R. Tolkien"}])
        books = self.books()
        self.assertEqual(set(books), {"the-hobbit-j-r-r-tolkien", "the-children-of-hurin-j-r-r-tolkien",
                                      "the-silmarillion-j-r-r-tolkien"})
        self.assertEqual({b["author_id"] for b in books.values()}, {"j-r-r-tolkien"})
        self.assertEqual({b["series_id"] for b in books.values()}, {"middle-earth"})
        self.assertEqual([(s["id"], s["name"], s["author_id"], s["total_books"])
                          for s in read(self.out, "book_series")],
                         [("middle-earth", "Middle-earth", "j-r-r-tolkien", "5")])
        self.assertEqual(self.status(), {"the-hobbit-j-r-r-tolkien": "to_read",
                                         "the-children-of-hurin-j-r-r-tolkien": "to_read"})
        self.assertEqual([r["book_id"] for r in read(self.out, "releases")], ["the-silmarillion-j-r-r-tolkien"])

    def test_two_release_dates_that_become_one_book_keep_the_first(self):
        """releases.book_id is the table's key: a merge that joins two dated
        releases keeps the first date and reports the other."""
        path = build_books([], coming_out=[("Wind and Truth", "Brandon Sanderson", None, "2024-12-06"),
                                           ("Wind and Truht", "Brandon Sanderson", None, "2024-12-10")])
        self.extract(path)
        self.decide(lambda r: r["kind"] == "book", "merge", keep="Wind and Truth")
        self.extract(path)
        self.assertEqual(read(self.out, "releases"),
                         [{"book_id": "wind-and-truth-brandon-sanderson", "release_date": "2024-12-06"}])
        self.assertIn("two release dates for one book", self.reasons())


class BookReviewLeftovers(BookCase):
    """Task 1.13 AC-3: a stale decision is kept and reported; an authorless
    title that matches two books joins neither and is reported."""

    def test_a_decided_row_whose_names_are_gone_stays_and_is_reported_stale(self):
        gone = {"kind": "book", "a": "Pet Semetary", "b": "Pet Sematary", "a_author": "Stephen King",
                "b_author": "Stephen King", "a_tabs": "Stephen King", "b_tabs": "To-Read Master List",
                "reason": "similar", "similarity": "0.6", "keep": "Pet Sematary", "decision": "merge"}
        undecided = {**gone, "a": "Gone Titel", "b": "Gone Title", "keep": "", "decision": ""}
        with self.review.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.BOOK_REVIEW_COLUMNS)
            w.writeheader()
            w.writerows([gone, undecided])
        self.extract(build_books([("Carrie", "Stephen King", None, None, None)]))
        self.assertEqual([(r["a"], r["decision"]) for r in self.review_rows()], [("Pet Semetary", "merge")])
        self.assertIn("stale review", self.reasons())

    def test_an_authorless_title_matching_two_books_joins_neither(self):
        self.extract(build_books([("Red Queen", "Victoria Aveyard", None, None, None),
                                  ("Red Queen", "Christina Henry", None, None, None)],
                                 {"To-Read 2027": df({"Fantasy": ["Red Queen"]})}), with_plan=True)
        self.assertEqual(set(self.books()), {"red-queen-victoria-aveyard", "red-queen-christina-henry"})
        # UNRESOLVED is what main writes to unresolved.csv.
        flagged = [u for u in ex.UNRESOLVED if u["reason"] == "authorless title matches several books"]
        self.assertEqual(len(flagged), 1)
        self.assertIn("Red Queen", flagged[0]["detail"])
        self.assertEqual(read(self.out, "reading_plan"), [])
        self.assertEqual(set(self.status()), {"red-queen-victoria-aveyard", "red-queen-christina-henry"})


class BookDetails(BookCase):
    """Task 1.14 (D-44): book_details.csv folds into books, the workbook's year
    wins, no word count comes from pages. Since 6.19 (TASK-131, D-94) 1.14's
    rows, from the retired lookup, still give their cover and year but no id
    and no page count; a decided review row of its reason still applies, and
    an undecided one goes."""

    # 1.14's row for Elantris, as the fixture sidecar has it: the retired
    # lookup's source and its id column, which extract no longer reads.
    RETIRED = next(r for r in before_6_19("book_details")[1] if r["title"] == "Elantris")
    WOK = {**RETIRED, "title": "The Way of Kings"}
    # A near spelling 1.14 proposed: reason `open library`, undecided.
    PROPOSAL = {**next(r for r in before_6_19("book_review")[1] if r["a"] == "Edgedancer Novella"),
                "decision": ""}

    def setUp(self):
        super().setUp()
        self.details = Path(tempfile.mkdtemp()) / "book_details.csv"

    def extract(self, path: Path, with_plan: bool = False) -> None:
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        with redirect_stdout(io.StringIO()):
            ex.extract_books(path, self.out, book_review=self.review, book_details=self.details)

    def write_details(self, rows):
        """The sidecar as enrich writes it now: a fixture row's old id column is left out."""
        with self.details.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.BOOK_DETAILS_COLUMNS, extrasaction="ignore")
            w.writeheader()
            w.writerows(rows)

    def write_review(self, rows):
        with self.review.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.BOOK_REVIEW_COLUMNS)
            w.writeheader()
            w.writerows(rows)

    def test_details_fold_into_books(self):
        self.write_details([self.WOK])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, "Fantasy", None),
                                  ("Mistborn", "Brandon Sanderson", None, "Fantasy", 214000)]))
        books = self.books()
        wok = books["the-way-of-kings-brandon-sanderson"]
        # A retired row's page count is no source since 1.14c (D-130); its
        # cover and year still fold, and its id goes nowhere (6.19).
        self.assertEqual({k: wok[k] for k in ("hardcover_id", "page_count", "cover_url", "published_year")},
                         {"hardcover_id": "", "page_count": "", "cover_url": self.RETIRED["cover_url"],
                          "published_year": "2005"})
        mistborn = books["mistborn-brandon-sanderson"]
        self.assertEqual((mistborn["hardcover_id"], mistborn["page_count"], mistborn["cover_url"]), ("", "", ""))

    # Task 5.43 (TASK-251 AC-4, D-224): a `hardcover` row's series columns,
    # as enrich:books writes them for a book in a series.
    @staticmethod
    def hc_row(title, hid, series="", main="", complete=""):
        return {"title": title, "author": "Brandon Sanderson", "hardcover_id": str(hid), "page_count": "",
                "edition_page_count": "", "cover_url": "", "published_year": "", "source": "hardcover",
                "hardcover_series": series, "hardcover_main_books": main, "hardcover_complete": complete}

    def test_each_series_takes_hardcovers_main_books_and_completion_and_one_without_gets_empty_cells(self):
        self.write_details([
            self.hc_row("The Way of Kings", 1, "The Stormlight Archive", "10", "false"),
            self.hc_row("Words of Radiance", 2, "The Stormlight Archive", "10", "false"),
            self.hc_row("The Final Empire", 3, "The Mistborn Saga: The Original Trilogy", "3", "true"),
            # Elantris's series found no Hardcover series of its name: no columns.
            self.hc_row("Elantris", 4)])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", "The Stormlight Archive", None, None),
                                  ("Words of Radiance", "Brandon Sanderson", "The Stormlight Archive", None, None),
                                  ("The Final Empire", "Brandon Sanderson", "Mistborn", None, None),
                                  ("Elantris", "Brandon Sanderson", "Elantris", None, None),
                                  ("Warbreaker", "Brandon Sanderson", "Nightblood", None, None)],
                                 series=[("Elantris", 3)]))
        with (self.out / "book_series.csv").open(newline="", encoding="utf-8") as fh:
            header = next(csv.reader(fh))
        # The table's column order: load's \copy reads the file by position.
        self.assertEqual(header, ["id", "name", "author_id", "total_books", "hardcover_main_books", "hardcover_complete"])
        got = {s["name"]: (s["total_books"], s["hardcover_main_books"], s["hardcover_complete"])
               for s in read(self.out, "book_series")}
        self.assertEqual(got, {
            "The Stormlight Archive": ("", "10", "false"),
            "Mistborn": ("", "3", "true"),
            # The stated total stays the fallback, untouched.
            "Elantris": ("3", "", ""),
            "Nightblood": ("", "", ""),
        })

    def test_a_series_takes_its_books_majority_and_a_tie_takes_none(self):
        self.write_details([
            self.hc_row("The Way of Kings", 1, "The Stormlight Archive", "10", "false"),
            self.hc_row("Words of Radiance", 2, "The Stormlight Archive", "10", "false"),
            self.hc_row("Oathbringer", 3, "Stormlight Archive (Collector's)", "4", "true"),
            self.hc_row("Mistborn", 4, "The Mistborn Saga", "10", "false"),
            self.hc_row("The Well of Ascension", 5, "Mistborn Era One", "3", "true")])
        self.extract(build_books([(t, "Brandon Sanderson", s, None, None) for t, s in (
            ("The Way of Kings", "The Stormlight Archive"), ("Words of Radiance", "The Stormlight Archive"),
            ("Oathbringer", "The Stormlight Archive"), ("Mistborn", "Mistborn"),
            ("The Well of Ascension", "Mistborn"))]))
        got = {s["name"]: (s["hardcover_main_books"], s["hardcover_complete"]) for s in read(self.out, "book_series")}
        self.assertEqual(got, {"The Stormlight Archive": ("10", "false"), "Mistborn": ("", "")})

    def test_one_hardcover_series_cached_on_two_days_is_still_one_vote(self):
        """Two books of The Stormlight Archive cached a week apart give it 10
        and 11 main books: one series by name (as the app counts by series),
        not a tie with the third book's other series."""
        self.write_details([
            self.hc_row("The Way of Kings", 1, "The Stormlight Archive", "10", "false"),
            self.hc_row("Words of Radiance", 2, "The Stormlight Archive", "11", "false"),
            self.hc_row("Oathbringer", 3, "The Stormlight Archive", "11", "false"),
            self.hc_row("Rhythm of War", 4, "Stormlight (Collector's)", "4", "true"),
            self.hc_row("Dawnshard", 5, "Stormlight (Collector's)", "4", "true")])
        self.extract(build_books([(t, "Brandon Sanderson", "The Stormlight Archive", None, None) for t in (
            "The Way of Kings", "Words of Radiance", "Oathbringer", "Rhythm of War", "Dawnshard")]))
        self.assertEqual([(s["hardcover_main_books"], s["hardcover_complete"]) for s in read(self.out, "book_series")],
                         [("11", "false")])

    def test_a_sidecar_without_the_series_columns_gives_every_series_empty_cells(self):
        self.write_details([self.WOK])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", "The Stormlight Archive", None, None)]))
        self.assertEqual([(s["hardcover_main_books"], s["hardcover_complete"]) for s in read(self.out, "book_series")],
                         [("", "")])

    def test_no_word_count_from_page_count(self):
        self.write_details([self.WOK])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None)]))
        wok = self.books()["the-way-of-kings-brandon-sanderson"]
        self.assertEqual((wok["word_count"], wok["word_count_source"]), ("", ""))

    def test_a_completion_tabs_published_year_no_longer_loads(self):
        """The Cosmere tab was the workbook's only published year. Since it loads
        no book (owner, 2026-12-01), the details row's year fills."""
        cosmere = df({"Completed": [False, False], "Type": ["Novel", "Novel"],
                      "Book": ["The Way of Kings", "Elantris"], "Series": [None, None],
                      "Word Count": [None, None], "Published": [2011, None]})
        self.write_details([self.WOK, self.RETIRED])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None),
                                  ("Elantris", "Brandon Sanderson", None, None, None)], {"Cosmere": cosmere}))
        books = self.books()
        self.assertEqual(books["the-way-of-kings-brandon-sanderson"]["published_year"], "2005")
        self.assertEqual(books["elantris-brandon-sanderson"]["published_year"], "2005")

    def test_a_hand_row_folds_in_like_any_other(self):
        self.write_details([{**self.WOK, "page_count": "1001", "source": "hand"}])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None)]))
        self.assertEqual(self.books()["the-way-of-kings-brandon-sanderson"]["page_count"], "1001")

    def test_a_details_row_matching_no_book_is_reported(self):
        self.write_details([{**self.WOK, "title": "Words of Radiance"}])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None)]))
        flagged = [u for u in ex.UNRESOLVED if (u["table"], u["reason"]) == ("book_details", "no such book")]
        self.assertEqual(len(flagged), 1)
        self.assertIn("Words of Radiance", flagged[0]["detail"])

    def test_an_undecided_retired_review_row_is_dropped(self):
        """6.19 AC-3: the lookup that proposed it is gone (D-94), so extract
        drops it even while the workbook still has its spelling; the book
        keeps the workbook's title."""
        gone = {**self.PROPOSAL, "a": "Not In The Workbook", "b": "Not in the Workbook!"}
        self.write_review([self.PROPOSAL, gone])
        self.extract(build_books([("Edgedancer Novella", "Brandon Sanderson", None, None, None)]))
        self.assertEqual(self.review_rows(), [])
        self.assertEqual([b["title"] for b in self.books().values()], ["Edgedancer Novella"])
        self.assertNotIn("stale review", self.reasons())

    def test_a_decided_retired_review_row_still_renames_the_book_and_details_follow(self):
        """6.19 AC-3: a decided row is the owner's decision about the workbook's
        title, so it stays and applies, with no false stale review."""
        self.write_review([{**self.PROPOSAL, "decision": "merge"}])
        edgedancer = next(r for r in before_6_19("book_details")[1] if r["title"] == "Edgedancer")
        self.write_details([edgedancer])
        self.extract(build_books([("Edgedancer Novella", "Brandon Sanderson", None, None, None)]))
        books = self.books()
        self.assertEqual(list(books), ["edgedancer-brandon-sanderson"])
        self.assertEqual((books["edgedancer-brandon-sanderson"]["title"],
                          books["edgedancer-brandon-sanderson"]["cover_url"]),
                         ("Edgedancer", edgedancer["cover_url"]))
        self.assertEqual([(r["reason"], r["decision"]) for r in self.review_rows()], [("open library", "merge")])
        self.assertNotIn("stale review", self.reasons())

    def test_the_sidecars_from_before_6_19_extract_as_before(self):
        """6.19 AC-1, AC-2, AC-3 on the fixture sidecars (etl/testdata/before-6.19):
        book_details.csv still has its old header and 1.14's rows. Extract reads
        it; every book gets the id, page count and cover the extract before
        the change gave it (test/books-load.test.ts loads the same values), and
        seed/books.csv has no old id column. The undecided review row goes;
        the decided ones stay, and the merge renames its book."""
        import io
        import shutil
        from contextlib import redirect_stdout
        for name in ("book_details", "book_review", "calibre_books"):
            shutil.copy(BEFORE_6_19 / f"{name}.csv", self.details.parent / f"{name}.csv")
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        with redirect_stdout(io.StringIO()):
            ex.extract_books(before_6_19_workbooks()[1], self.out,
                             book_review=self.details.parent / "book_review.csv", book_details=self.details,
                             calibre_books=self.details.parent / "calibre_books.csv")
        books = self.books()
        # Each retired row's cover is the fixture's, on 1.14's lookup's CDN.
        cover = {r["title"]: r["cover_url"] for r in before_6_19("book_details")[1]}
        self.assertEqual({i: (b["hardcover_id"], b["page_count"], b["cover_url"]) for i, b in books.items()}, {
            "the-way-of-kings-brandon-sanderson": ("386446", "1007", "https://assets.hardcover.app/wok.jpg"),
            "elantris-brandon-sanderson": ("", "650", cover["Elantris"]),
            "mistborn-brandon-sanderson": ("", "700", cover["Mistborn"]),
            "warbreaker-brandon-sanderson": ("", "600", ""),
            "edgedancer-brandon-sanderson": ("", "300", cover["Edgedancer"]),
        })
        self.assertTrue(all(cover[t] for t in ("Elantris", "Mistborn", "Edgedancer")))
        # seed/books.csv's header, spelled out: the old id column is gone.
        with (self.out / "books.csv").open(encoding="utf-8") as fh:
            self.assertEqual(next(csv.reader(fh)), [
                "id", "title", "author_id", "series_id", "series_position", "book_type", "word_count",
                "word_count_source", "published_year", "page_count", "cover_url", "hardcover_id", "universe_id",
                "universe_position", "subseries_id", "subseries_position", "calibre_id"])
        with (self.details.parent / "book_review.csv").open(newline="", encoding="utf-8") as fh:
            self.assertEqual([(r["a"], r["reason"], r["decision"]) for r in csv.DictReader(fh)],
                             [("Edgedancer Novella", "open library", "merge"), ("Mistborn", "open library", "separate")])
        self.assertNotIn("stale review", self.reasons())

    # Task 1.14b (D-94): Hardcover's rows and proposals, the same way.

    HARDCOVER = {"title": "The Way of Kings", "author": "Brandon Sanderson",
                 "hardcover_id": "386446", "page_count": "1007",
                 "cover_url": "https://assets.hardcover.app/wok.jpg", "published_year": "2010",
                 "source": "hardcover"}

    def test_a_hardcover_row_loads_its_id_into_books(self):
        self.write_details([self.HARDCOVER])
        self.extract(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None),
                                  ("Mistborn", "Brandon Sanderson", None, None, None)]))
        books = self.books()
        wok = books["the-way-of-kings-brandon-sanderson"]
        self.assertEqual({k: wok[k] for k in ("hardcover_id", "page_count", "cover_url", "published_year")},
                         {"hardcover_id": "386446", "page_count": "1007",
                          "cover_url": "https://assets.hardcover.app/wok.jpg", "published_year": "2010"})
        self.assertEqual(books["mistborn-brandon-sanderson"]["hardcover_id"], "")

    def test_a_hardcover_proposal_survives_extract_until_decided(self):
        proposal = {**self.PROPOSAL, "b_tabs": "Hardcover", "reason": "hardcover"}
        gone = {**proposal, "a": "Not In The Workbook", "b": "Not in the Workbook!"}
        self.write_review([proposal, gone])
        self.extract(build_books([("Edgedancer Novella", "Brandon Sanderson", None, None, None)]))
        self.assertEqual([(r["a"], r["reason"], r["decision"]) for r in self.review_rows()],
                         [("Edgedancer Novella", "hardcover", "")])

    def test_sidecars_written_before_hardcover_still_load(self):
        """book_details.csv with 1.14's header (no hardcover_id column), and
        calibre_books.csv with 1.18's header (the retired lookup's series
        column where `hardcover` is now; the fixture calibre_books_1_18.csv),
        load until their next runs."""
        header, _ = before_6_19("book_details")
        with self.details.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=[c for c in header if c != "hardcover_id"], extrasaction="ignore")
            w.writeheader()
            w.writerow(self.WOK)
        calibre = self.details.parent / "calibre_books.csv"
        old, _ = before_6_19("calibre_books_1_18")
        lookup = next(c for c in old if c not in ex.CALIBRE_BOOKS_COLUMNS)
        self.assertEqual(old.index(lookup), ex.CALIBRE_BOOKS_COLUMNS.index("hardcover"))
        with calibre.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=old, restval="")
            w.writeheader()
            w.writerow({"title": "The Way of Kings", "author": "Brandon Sanderson", "series": "Stormlight",
                        "series_index": "1", lookup: "The Stormlight Archive #1", "calibre_id": "7"})
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        with redirect_stdout(io.StringIO()):
            ex.extract_books(build_books([("The Way of Kings", "Brandon Sanderson", None, None, None)]),
                             self.out, book_review=self.review, book_details=self.details, calibre_books=calibre)
        wok = self.books()["the-way-of-kings-brandon-sanderson"]
        self.assertEqual((wok["hardcover_id"], wok["cover_url"], wok["calibre_id"]),
                         ("", self.RETIRED["cover_url"], "7"))
        self.assertNotIn("hardcover series differs", {c["reason"] for c in ex.CHANGES})

    # Task 1.14c (D-130): the page count is a hand row's, else Hardcover's
    # book-level count, else the matched edition's, else Calibre's #pages.

    def extract_with_calibre(self, titles: list[str], pages: dict[str, str]) -> dict[str, dict]:
        """Extract the books `titles` (all Brandon Sanderson's) with Calibre
        giving each title in `pages` its #pages; books by title."""
        calibre = self.details.parent / "calibre_books.csv"
        with calibre.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=ex.CALIBRE_BOOKS_COLUMNS, restval="")
            w.writeheader()
            for n, title in enumerate(titles, start=1):
                w.writerow({"title": title, "author": "Brandon Sanderson", "calibre_id": str(n),
                            "pages": pages.get(title, "")})
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        with redirect_stdout(io.StringIO()):
            ex.extract_books(build_books([(t, "Brandon Sanderson", None, None, None) for t in titles]),
                             self.out, book_review=self.review, book_details=self.details, calibre_books=calibre)
        return {b["title"]: b for b in self.books().values()}

    def test_the_page_count_order(self):
        hc = {**self.HARDCOVER, "edition_page_count": ""}
        self.write_details([
            {**hc, "title": "Book And Edition", "page_count": "1001", "edition_page_count": "1007"},
            {**hc, "title": "Edition Only", "page_count": "", "edition_page_count": "410"},
            {**hc, "title": "Neither", "page_count": "", "edition_page_count": ""},
            {**hc, "title": "Hand", "page_count": "900", "source": "hand", "hardcover_id": ""},
            {**hc, "title": "Hand Without", "page_count": "", "source": "hand", "hardcover_id": ""},
        ])
        titles = ["Book And Edition", "Edition Only", "Neither", "Hand", "Hand Without", "No Row"]
        books = self.extract_with_calibre(titles, {t: "1258" for t in titles})
        self.assertEqual({t: books[t]["page_count"] for t in titles},
                         {"Book And Edition": "1001", "Edition Only": "410", "Neither": "1258",
                          "Hand": "900", "Hand Without": "1258", "No Row": "1258"})

    def test_hardcovers_count_beats_calibres_whichever_is_larger(self):
        """AC-3: Calibre's 600 is the ebook's estimate; Hardcover's 320 is print."""
        self.write_details([{**self.HARDCOVER, "title": "Short", "page_count": "320", "edition_page_count": ""},
                            {**self.HARDCOVER, "title": "Tiny", "page_count": "40", "edition_page_count": ""}])
        books = self.extract_with_calibre(["Short", "Tiny"], {"Short": "600", "Tiny": "600"})
        self.assertEqual((books["Short"]["page_count"], books["Tiny"]["page_count"]), ("320", "40"))
        # A page count never becomes a word count: the view estimates (D-130 keeps D-87).
        self.assertEqual((books["Short"]["word_count"], books["Short"]["word_count_source"]), ("", ""))

    def test_a_retired_rows_count_is_no_source(self):
        """1.14's lookup is gone (D-94; owner, 2026-11-09): Calibre's #pages
        fills, and with none the book has no count. Its cover still folds."""
        self.write_details([{**self.WOK, "title": "With Calibre"}, {**self.WOK, "title": "Without"}])
        books = self.extract_with_calibre(["With Calibre", "Without"], {"With Calibre": "600"})
        self.assertEqual((books["With Calibre"]["page_count"], books["Without"]["page_count"]), ("600", ""))
        self.assertEqual(books["Without"]["cover_url"], self.RETIRED["cover_url"])

    def test_a_details_file_without_edition_page_count_still_loads(self):
        """A sidecar written before 1.14c: its page_count is the count."""
        with self.details.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=[c for c in ex.BOOK_DETAILS_COLUMNS if c != "edition_page_count"],
                               extrasaction="ignore")
            w.writeheader()
            w.writerow({**self.HARDCOVER, "title": "Old"})
        books = self.extract_with_calibre(["Old"], {"Old": "1258"})
        self.assertEqual(books["Old"]["page_count"], "1007")

    def test_an_accepted_hardcover_row_renames_the_book_and_details_follow(self):
        self.write_review([{**self.PROPOSAL, "b_tabs": "Hardcover", "reason": "hardcover", "decision": "merge"}])
        self.write_details([{**self.HARDCOVER, "title": "Edgedancer", "hardcover_id": "31582"}])
        self.extract(build_books([("Edgedancer Novella", "Brandon Sanderson", None, None, None)]))
        books = self.books()
        self.assertEqual(list(books), ["edgedancer-brandon-sanderson"])
        self.assertEqual(books["edgedancer-brandon-sanderson"]["hardcover_id"], "31582")
        self.assertNotIn("stale review", self.reasons())


class BookHold(BookCase):
    """Task 1.20 (D-94): a workbook book Hardcover doesn't know (no `hardcover`
    or `hand` row in book_details.csv) and Calibre doesn't have is held out of
    seed/ with every row that points at it, and listed in book_hold.csv until
    the owner writes `keep`. A book Calibre created is never held (TASK-030)."""

    KNOWN = {"title": "The Way of Kings", "author": "Brandon Sanderson",
             "hardcover_id": "386446", "page_count": "1007", "cover_url": "", "published_year": "2010",
             "source": "hardcover"}
    WOK = "the-way-of-kings-brandon-sanderson"
    HELD = "the-hollow-crown-ada-unknown"

    def setUp(self):
        super().setUp()
        data = Path(tempfile.mkdtemp())
        self.details = data / "book_details.csv"
        self.hold = data / "book_hold.csv"
        self.calibre = data / "calibre_books.csv"
        self.missing = data / "calibre_missing.csv"
        self.write(self.details, ex.BOOK_DETAILS_COLUMNS, [self.KNOWN])

    @staticmethod
    def write(path: Path, columns: list[str], rows: list[dict]) -> None:
        with path.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=columns, restval="")
            w.writeheader()
            w.writerows(rows)

    def extract(self, path: Path, with_plan: bool = True, calibre: bool = False, hold: bool = True) -> None:
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        extra = {"book_hold": self.hold} if hold else {}
        if calibre:
            extra.update(calibre_books=self.calibre, calibre_missing=self.missing)
        buf = io.StringIO()
        with redirect_stdout(buf):
            ex.extract_books(path, self.out, with_plan=with_plan, book_review=self.review,
                             book_details=self.details, **extra)
        self.printed = buf.getvalue()

    def workbook(self, master=None, series=None, to_read=("The Hollow Crown",),
                 coming_out=(("The Hollow Crown", "Ada Unknown", None, "2027-03-02"),)):
        """The Way of Kings, which Hardcover knows, and The Hollow Crown, which
        nothing does: on the master list, a To-Read tab, Coming Out and the
        old To-Read tab."""
        tabs = {"To-Read 2027": df({"Fantasy": list(to_read) or [None]}),
                "To-Read": df({"Fantasy": ["The Hollow Crown"]})}
        if series is not None:
            tabs["Series"] = series
        return build_books(
            master if master is not None else
            [("The Way of Kings", "Brandon Sanderson", "The Stormlight Archive #1", "Fantasy", None),
             ("The Hollow Crown", "Ada Unknown", "Hollow #1", "Fantasy", None)],
            tabs, coming_out=list(coming_out))

    def hold_rows(self) -> list[dict]:
        with self.hold.open(newline="", encoding="utf-8") as fh:
            return list(csv.DictReader(fh))

    def decide(self, title: str, decision: str) -> None:
        rows = self.hold_rows()
        hit = [r for r in rows if r["title"] == title]
        self.assertEqual(len(hit), 1, rows)
        hit[0]["decision"] = decision
        self.write(self.hold, ex.BOOK_HOLD_COLUMNS, rows)

    def ids(self, name: str) -> list[str]:
        return [r["book_id"] for r in read(self.out, name)]

    # -- AC-1: the roadmap Check --------------------------------------------

    def test_a_book_with_no_details_row_is_held_and_listed_undecided(self):
        self.extract(self.workbook())
        self.assertEqual(list(self.books()), [self.WOK])
        self.assertEqual(self.hold_rows(), [{
            "title": "The Hollow Crown", "author": "Ada Unknown",
            "tabs": "To-Read Master List; Coming Out; To-Read 2027",
            "lookup": 'title search: "The Hollow Crown Ada Unknown"', "decision": ""}])
        self.assertEqual(self.ids("book_status"), [self.WOK])
        self.assertEqual(self.ids("reading_plan"), [])
        self.assertEqual(self.ids("releases"), [])

    def test_keep_loads_it_on_the_next_extract_with_its_status(self):
        self.extract(self.workbook())
        self.decide("The Hollow Crown", "keep")
        self.extract(self.workbook())
        self.assertEqual(sorted(self.books()), [self.HELD, self.WOK])
        self.assertEqual(self.status()[self.HELD], "to_read")
        self.assertEqual(self.ids("reading_plan"), [self.HELD])
        self.assertEqual(read(self.out, "releases"), [{"book_id": self.HELD, "release_date": "2027-03-02"}])
        self.assertEqual([(r["title"], r["decision"]) for r in self.hold_rows()], [("The Hollow Crown", "keep")])
        self.assertRegex(self.printed, r"\b0 books held for review\b")

    def test_a_book_with_a_hardcover_row_loads_unchanged(self):
        self.extract(self.workbook(), hold=False)
        before = (self.books()[self.WOK], self.status()[self.WOK])
        self.extract(self.workbook())
        self.assertEqual((self.books()[self.WOK], self.status()[self.WOK]), before)

    def test_extract_prints_how_many_are_held(self):
        self.extract(self.workbook(master=[
            ("The Way of Kings", "Brandon Sanderson", None, None, None),
            ("The Hollow Crown", "Ada Unknown", None, None, None),
            ("Quiet Rooms", "Ada Unknown", None, None, None)]))
        self.assertRegex(self.printed, r"\b2 books held for review\b")

    # -- AC-2: nothing in seed/ names a held book ---------------------------

    def test_no_seed_csv_names_a_held_book(self):
        self.extract(self.workbook())
        checked = []
        for path in sorted(self.out.glob("*.csv")):
            with path.open(newline="", encoding="utf-8") as fh:
                reader = csv.DictReader(fh)
                rows = list(reader)
            column = "id" if path.stem == "books" else "book_id"
            if column in (reader.fieldnames or []):
                checked.append(path.stem)
                self.assertNotIn(self.HELD, [r[column] for r in rows], path.name)
        self.assertTrue({"books", "book_status", "reading_plan", "releases", "read_events", "book_genres",
                         "external_lists"} <= set(checked), checked)

    def test_an_author_and_series_only_held_books_use_wait_unless_followed(self):
        self.extract(self.workbook())
        self.assertNotIn("ada-unknown", [a["id"] for a in read(self.out, "authors")])
        self.assertNotIn("hollow", [s["id"] for s in read(self.out, "book_series")])
        self.extract(self.workbook(series=series_tab(("Hollow", "Ada Unknown", 3, []))))
        self.assertEqual([(s["id"], s["author_id"]) for s in read(self.out, "book_series") if s["id"] == "hollow"],
                         [("hollow", "ada-unknown")])
        self.assertIn("ada-unknown", [a["id"] for a in read(self.out, "authors")])
        self.assertIn("hollow", [r["series_id"] for r in read(self.out, "series_follows")])

    def test_held_books_csv_lists_each_held_book_for_enrich_and_calibre(self):
        self.extract(self.workbook())
        self.assertEqual(read(self.out, "held_books"),
                         [{"title": "The Hollow Crown", "author": "Ada Unknown", "series": "Hollow"}])

    def test_without_book_hold_nothing_is_held(self):
        self.extract(self.workbook(), hold=False)
        self.assertEqual(sorted(self.books()), [self.HELD, self.WOK])
        self.assertFalse(self.hold.exists())
        self.assertEqual(read(self.out, "held_books"), [])

    # -- AC-3: the review file across runs ----------------------------------

    def test_a_decision_survives_a_second_extract(self):
        self.extract(self.workbook())
        self.decide("The Hollow Crown", "keep")
        self.extract(self.workbook())
        self.extract(self.workbook())
        self.assertEqual([r["decision"] for r in self.hold_rows()], ["keep"])
        self.assertIn(self.HELD, self.books())

    def test_an_undecided_book_that_gains_a_details_row_drops_off_and_loads(self):
        self.extract(self.workbook())
        self.write(self.details, ex.BOOK_DETAILS_COLUMNS,
                   [self.KNOWN, {**self.KNOWN, "title": "The Hollow Crown", "author": "Ada Unknown",
                                 "hardcover_id": "77"}])
        self.extract(self.workbook())
        self.assertEqual(self.hold_rows(), [])
        self.assertEqual(self.books()[self.HELD]["hardcover_id"], "77")

    def test_each_row_names_title_author_tabs_and_lookup(self):
        """An authorless To-Read title no authored book has is no Hardcover
        lookup at all: enrich:books never searches a book with no author."""
        self.extract(self.workbook(to_read=("The Hollow Crown", "Nameless Sea")))
        self.assertEqual(self.hold.read_text(encoding="utf-8").splitlines()[0], "title,author,tabs,lookup,decision")
        self.assertEqual([(r["title"], r["author"], r["tabs"], r["lookup"]) for r in self.hold_rows()][1:],
                         [("Nameless Sea", "", "To-Read 2027", "not looked up: no author")])

    def test_a_kept_book_gone_from_the_workbook_stays_and_is_reported_stale(self):
        self.extract(self.workbook())
        self.decide("The Hollow Crown", "keep")
        self.extract(self.workbook(master=[("The Way of Kings", "Brandon Sanderson", None, None, None)],
                                   to_read=(), coming_out=()))
        self.assertEqual([(r["title"], r["decision"]) for r in self.hold_rows()], [("The Hollow Crown", "keep")])
        self.assertIn("stale review", [u["reason"] for u in ex.UNRESOLVED if u["table"] == "book_hold"])

    def test_an_unknown_decision_is_reported_and_the_book_stays_held(self):
        self.extract(self.workbook())
        self.decide("The Hollow Crown", "yes")
        self.extract(self.workbook())
        self.assertNotIn(self.HELD, self.books())
        self.assertEqual([r["decision"] for r in self.hold_rows()], ["yes"])
        self.assertIn("unknown decision", [u["reason"] for u in ex.UNRESOLVED if u["table"] == "book_hold"])

    def test_a_book_listed_twice_keeps_its_decided_row(self):
        """A `keep` under a blank copy of its row is never lost."""
        self.extract(self.workbook())
        row = self.hold_rows()[0]
        self.write(self.hold, ex.BOOK_HOLD_COLUMNS, [row, {**row, "decision": "keep"}])
        self.extract(self.workbook())
        self.assertIn(self.HELD, self.books())
        self.assertEqual([r["decision"] for r in self.hold_rows()], ["keep"])
        self.assertIn("duplicate row", [u["reason"] for u in ex.UNRESOLVED if u["table"] == "book_hold"])

    def test_an_unknown_decision_on_a_book_since_matched_is_not_reported(self):
        self.extract(self.workbook())
        self.decide("The Hollow Crown", "yes")
        self.write(self.details, ex.BOOK_DETAILS_COLUMNS,
                   [self.KNOWN, {**self.KNOWN, "title": "The Hollow Crown", "author": "Ada Unknown"}])
        self.extract(self.workbook())
        self.assertIn(self.HELD, self.books())
        self.assertNotIn("unknown decision", [u["reason"] for u in ex.UNRESOLVED if u["table"] == "book_hold"])

    # -- AC-4: the plan-gate answers, one fixture each ----------------------

    def test_a_hand_row_is_a_match(self):
        self.write(self.details, ex.BOOK_DETAILS_COLUMNS,
                   [self.KNOWN, {**self.KNOWN, "title": "The Hollow Crown", "author": "Ada Unknown",
                                 "hardcover_id": "", "page_count": "310", "source": "hand"}])
        self.extract(self.workbook())
        self.assertEqual(self.books()[self.HELD]["page_count"], "310")
        self.assertEqual(self.hold_rows(), [])

    def test_a_retired_row_is_no_match(self):
        """D-94: a match is Hardcover's (or hand); 1.14's rows, from the
        retired lookup (the fixture's source), are none."""
        retired = next(r for r in before_6_19("book_details")[1] if r["title"] == "Elantris")
        header, _ = before_6_19("book_details")
        self.write(self.details, header,
                   [self.KNOWN, {**retired, "title": "The Hollow Crown", "author": "Ada Unknown"}])
        self.extract(self.workbook())
        self.assertNotIn(self.HELD, self.books())
        self.assertEqual([r["title"] for r in self.hold_rows()], ["The Hollow Crown"])

    def test_a_book_calibre_matched_is_not_held(self):
        self.write(self.calibre, ex.CALIBRE_BOOKS_COLUMNS,
                   [{"title": "The Hollow Crown", "author": "Ada Unknown", "calibre_id": "9"}])
        self.extract(self.workbook(), calibre=True)
        self.assertEqual(self.books()[self.HELD]["calibre_id"], "9")
        self.assertEqual(self.hold_rows(), [])

    def test_a_calibre_created_book_is_not_held(self):
        self.write(self.calibre, ex.CALIBRE_BOOKS_COLUMNS,
                   [{"title": "Only In Calibre", "author": "Cal Ibre", "calibre_id": "10"}])
        self.extract(self.workbook(), calibre=True)
        created = "only-in-calibre-cal-ibre"
        self.assertIn(created, self.books())
        self.assertEqual(self.status()[created], "unlisted")
        self.assertEqual([r["title"] for r in self.hold_rows()], ["The Hollow Crown"])

    def test_a_held_to_read_book_has_no_status_or_plan_row(self):
        """to_read_level reads book_status and reading_plan alone, so a book
        with neither row is on no level, Someday included, until it is kept."""
        self.extract(self.workbook(), with_plan=True)
        self.assertEqual(self.status(), {self.WOK: "to_read"})
        self.assertNotIn(self.HELD, self.ids("reading_plan"))
        self.assertNotIn(self.HELD, self.books())

    def test_calibre_missing_leaves_held_books_out(self):
        """A held book is decided in book_hold.csv, not twice (task 1.20)."""
        self.write(self.calibre, ex.CALIBRE_BOOKS_COLUMNS,
                   [{"title": "Only In Calibre", "author": "Cal Ibre", "calibre_id": "10"}])
        self.extract(self.workbook(), calibre=True)
        self.assertEqual([r["title"] for r in read(self.missing.parent, "calibre_missing")], ["The Way of Kings"])
        self.assertEqual([r["title"] for r in self.hold_rows()], ["The Hollow Crown"])


class TopBooksRanks(BookCase):
    """Task 3.4b (D-101), AC-5: the workbook's Top Books tab ranks a title in a
    year, with no author. Each rank goes onto that book's read in that year in
    seed/read_events.csv (Calibre's reads, D-87), the year's landed ranks
    renumbered 1…N in the workbook's order. A ranked title with no read that
    year, or one naming two books read that year, is reported, never dropped."""

    def extract_top(self) -> None:
        import io
        from contextlib import redirect_stdout
        calibre = Path(tempfile.mkdtemp()) / "calibre_books.csv"
        BookHold.write(calibre, ex.CALIBRE_BOOKS_COLUMNS, [
            {"title": t, "author": a, "calibre_id": str(n), "read": "true", "date_read": d, "precision": "exact"}
            for n, (t, a, d) in enumerate([
                ("Piranesi", "Susanna Clarke", "2023-03-04"),
                ("Dune", "Frank Herbert", "2023-06-01"),
                ("Emma", "Jane Austen", "2022-05-05"),
                ("Red Queen", "Victoria Aveyard", "2023-02-02"),
                ("Red Queen", "Christina Henry", "2023-09-09"),
            ], start=1)])
        top = df({"Unnamed: 0": [1, 2, 3, 4, 5],
                  "2023": ["Dune", "Emma", "Piranesi", "Red Queen", "A Book Nobody Has"]})
        path = build_books([("Piranesi", "Susanna Clarke", None, None, None),
                            ("Dune", "Frank Herbert", None, None, None),
                            ("Emma", "Jane Austen", None, None, None),
                            ("Red Queen", "Victoria Aveyard", None, None, None),
                            ("Red Queen", "Christina Henry", None, None, None)], {"Top Books": top})
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        with redirect_stdout(io.StringIO()):
            ex.extract_books(path, self.out, book_review=self.review, calibre_books=calibre)

    def test_each_rank_lands_on_its_books_read_in_that_year(self):
        self.extract_top()
        ranks = {r["book_id"]: (r["finished_on"], r["year_rank"]) for r in read(self.out, "read_events")}
        self.assertEqual(ranks, {
            "dune-frank-herbert": ("2023-06-01", "1"),
            "piranesi-susanna-clarke": ("2023-03-04", "2"),  # the workbook's 3, after Emma's 2 found no read
            "emma-jane-austen": ("2022-05-05", ""),
            "red-queen-victoria-aveyard": ("2023-02-02", ""),
            "red-queen-christina-henry": ("2023-09-09", ""),
        })
        with (self.out / "read_events.csv").open(newline="", encoding="utf-8") as fh:
            self.assertEqual(next(csv.reader(fh)), ex.READ_EVENTS_COLUMNS)
        self.assertIn("year_rank", ex.READ_EVENTS_COLUMNS)

    def test_a_rank_with_no_read_that_year_or_two_is_reported_never_dropped(self):
        self.extract_top()
        reported = {(u["reason"], u["detail"].split(":")[0]) for u in ex.UNRESOLVED if u["table"] == "read_events"}
        self.assertEqual(reported, {
            ("top books rank has no read", "Emma (Top Books 2023, rank 2)"),
            ("top books rank names several books", "Red Queen (Top Books 2023, rank 4)"),
            ("top books rank names no book", "A Book Nobody Has (Top Books 2023, rank 5)"),
        })
        # Still listed for the owner, as every workbook read is.
        listed = [(r["title"], r["rank"]) for r in read(self.out, "workbook_reads") if r["tab"] == "Top Books"]
        self.assertEqual(len(listed), 5)

    def test_one_book_read_twice_in_the_year_or_one_read_ranked_twice_is_reported(self):
        """Calibre logs one read per book today (second_read, D-87), so extract
        can't build these yet: rank_reads is given the reads directly. A book
        with two 2023 reads takes no rank on either; a second rank naming a read
        already ranked is reported and the first rank stands."""

        class Index:  # the two lookups rank_reads makes of a BookIndex
            by_key = {("dune", "frank herbert"): {"id": "dune", "title": "Dune"},
                      ("emma", "jane austen"): {"id": "emma", "title": "Emma"}}

            def find_book(self, title):
                return {"Dune": self.by_key[("dune", "frank herbert")],
                        "Emma": self.by_key[("emma", "jane austen")]}.get(title)

        events = [{"book_id": "dune", "finished_on": "2023-02-01", "year_rank": None},
                  {"book_id": "dune", "finished_on": "2023-11-01", "year_rank": None},
                  {"book_id": "emma", "finished_on": "2023-05-05", "year_rank": None}]
        reads = [{"title": t, "year": 2023, "genre": None, "tab": "Top Books", "rank": r}
                 for t, r in [("Dune", 1), ("Emma", 2), ("Emma", 3)]]
        ex.UNRESOLVED.clear()
        ex.rank_reads(reads, events, Index())
        self.assertEqual([e["year_rank"] for e in events], [None, None, 1])
        self.assertEqual({(u["reason"], u["detail"].split(":")[0]) for u in ex.UNRESOLVED}, {
            ("top books rank matches two reads", "Dune (Top Books 2023, rank 1)"),
            ("top books ranks one read twice", "Emma (Top Books 2023, rank 3)"),
        })


class WishlistReview(BookCase):
    """Task 1.27 (D-111, amending D-39): extract settles the old To-Read tab.
    A line naming a seed book by its title and author is that book (an
    Unlisted or statusless one loads at to_read, any other status stays);
    every other line is a row of wishlist_review.csv, decided create, link or
    drop, and kept across runs as book_review.csv's are (D-68)."""

    WOK = "the-way-of-kings-brandon-sanderson"
    MISTBORN = "mistborn-the-final-empire-brandon-sanderson"
    CALIBRE_ONLY = "only-in-calibre-cal-ibre"
    LINES = ["Top", "The Way of Kings - Brandon Sanderson", "Only In Calibre - Cal Ibre",
             "Mistborn: Final Empire - Brandon Sanderson", "The Licanius Trilogy - James Islington",
             "Hierarchy"]

    def setUp(self):
        super().setUp()
        data = Path(tempfile.mkdtemp())
        self.calibre = data / "calibre_books.csv"
        self.wishlist = data / "wishlist_review.csv"
        # The Way of Kings: on the list, planned in 2027, and read in Calibre.
        # Only In Calibre: a book only Calibre has, so Unlisted.
        BookHold.write(self.calibre, ex.CALIBRE_BOOKS_COLUMNS, [
            {"title": "The Way of Kings", "author": "Brandon Sanderson", "calibre_id": "1",
             "read": "true", "date_read": "2024-05-01", "precision": "exact"},
            {"title": "Only In Calibre", "author": "Cal Ibre", "calibre_id": "10"}])

    def extract(self, path: Path, with_plan: bool = True, hold: bool = False) -> None:
        """With `hold`, a book Hardcover doesn't know and Calibre doesn't have
        is held (task 1.20): book_details.csv is empty, so every workbook book
        but The Way of Kings, which Calibre has."""
        import io
        from contextlib import redirect_stdout
        ex.UNRESOLVED.clear()
        ex.CHANGES.clear()
        extra = {}
        if hold:
            data = self.wishlist.parent
            extra = {"book_hold": data / "book_hold.csv", "calibre_missing": data / "calibre_missing.csv"}
        buf = io.StringIO()
        with redirect_stdout(buf):
            ex.extract_books(path, self.out, with_plan=with_plan, book_review=self.review,
                             calibre_books=self.calibre, wishlist_review=self.wishlist, **extra)
        self.printed = buf.getvalue()

    def workbook(self, lines=None, master=(), **columns) -> Path:
        """The Way of Kings on the master list and To-Read 2027; Mistborn on
        Coming Out alone, so it has no status; the To-Read tab's Fantasy
        column holds `lines`, beside a Goals column extract skips. `master`
        adds rows to the master list."""
        to_read = {"Fantasy": list(self.LINES if lines is None else lines), "Goals": ["50 books"], **columns}
        return build_books(
            [("The Way of Kings", "Brandon Sanderson", "The Stormlight Archive #1", "Fantasy", None), *master],
            {"To-Read 2027": df({"Fantasy": ["The Way of Kings"]}), "To-Read": df(to_read)},
            coming_out=[("Mistborn: The Final Empire", "Brandon Sanderson", None, "2027-01-05")])

    def rows(self) -> list[dict]:
        with self.wishlist.open(newline="", encoding="utf-8") as fh:
            return list(csv.DictReader(fh))

    def row(self, raw: str) -> dict:
        hit = [r for r in self.rows() if r["raw_entry"] == raw]
        self.assertEqual(len(hit), 1, self.rows())
        return hit[0]

    def decide(self, raw: str, decision: str, **edits) -> None:
        """Write a decision on one row, as the owner would in Excel."""
        rows = self.rows()
        hit = [r for r in rows if r["raw_entry"] == raw]
        self.assertEqual(len(hit), 1, rows)
        hit[0].update(decision=decision, **edits)
        BookHold.write(self.wishlist, ex.WISHLIST_REVIEW_COLUMNS, rows)

    def flagged(self) -> list[tuple[str, str]]:
        return [(u["table"], u["reason"]) for u in ex.UNRESOLVED if u["table"] == "wishlist_review"]

    # -- AC-1: the roadmap Check --------------------------------------------

    def test_exact_matches_write_no_row_and_every_other_line_does(self):
        self.extract(self.workbook())
        self.assertEqual([r["raw_entry"] for r in self.rows()],
                         ["Mistborn: Final Empire - Brandon Sanderson",
                          "The Licanius Trilogy - James Islington", "Hierarchy"])

    def test_the_calibre_only_book_loads_at_to_read_with_no_plan_row(self):
        self.extract(self.workbook(lines=[]))
        self.assertEqual(self.status()[self.CALIBRE_ONLY], "unlisted")
        self.extract(self.workbook())
        self.assertEqual(self.status()[self.CALIBRE_ONLY], "to_read")
        self.assertNotIn(self.CALIBRE_ONLY, [r["book_id"] for r in read(self.out, "reading_plan")])

    def test_an_exact_match_to_a_statusless_book_loads_it_at_to_read(self):
        """Owner, at the plan gate: a line naming a book with no status is
        Someday, as a `link` to one is."""
        lines = ["Mistborn: The Final Empire - Brandon Sanderson"]
        self.extract(self.workbook(lines=[]))
        self.assertNotIn(self.MISTBORN, self.status())
        self.extract(self.workbook(lines))
        self.assertEqual(self.status()[self.MISTBORN], "to_read")
        self.assertEqual(self.rows(), [])

    def test_the_matched_book_keeps_its_status_and_its_plan_row(self):
        self.extract(self.workbook())
        self.assertEqual(self.status()[self.WOK], "read")
        self.assertEqual([r["book_id"] for r in read(self.out, "reading_plan")], [self.WOK])

    def test_create_link_and_drop_load_a_new_book_the_near_book_and_nothing(self):
        lines = self.LINES + ["Quiet Rooms - Ada Unknown"]
        self.extract(self.workbook(lines))
        self.assertNotIn(self.MISTBORN, self.status())
        before = set(self.books())
        self.decide("Quiet Rooms - Ada Unknown", "create")
        self.decide("Mistborn: Final Empire - Brandon Sanderson", "link")
        self.decide("The Licanius Trilogy - James Islington", "drop")
        self.extract(self.workbook(lines))
        self.assertEqual(set(self.books()) - before, {"quiet-rooms-ada-unknown"})
        self.assertEqual(self.status()["quiet-rooms-ada-unknown"], "to_read")
        self.assertEqual(self.status()[self.MISTBORN], "to_read")
        self.assertEqual(sorted(r["book_id"] for r in read(self.out, "reading_plan")), [self.WOK])
        self.assertNotIn("the-licanius-trilogy-james-islington", self.books())
        self.assertEqual(self.flagged(), [])

    def test_a_second_run_keeps_every_decision_and_leaves_the_file_byte_for_byte(self):
        lines = self.LINES + ["Quiet Rooms - Ada Unknown"]
        self.extract(self.workbook(lines))
        self.decide("Quiet Rooms - Ada Unknown", "create")
        self.decide("Mistborn: Final Empire - Brandon Sanderson", "link")
        self.decide("The Licanius Trilogy - James Islington", "drop")
        self.extract(self.workbook(lines))
        first = self.wishlist.read_bytes()
        self.extract(self.workbook(lines))
        self.assertEqual(self.wishlist.read_bytes(), first)
        self.assertEqual({r["raw_entry"]: r["decision"] for r in self.rows()}, {
            "Mistborn: Final Empire - Brandon Sanderson": "link",
            "The Licanius Trilogy - James Islington": "drop",
            "Hierarchy": "",
            "Quiet Rooms - Ada Unknown": "create"})

    def test_no_wishlist_csv_is_written_to_seed(self):
        self.extract(self.workbook())
        self.assertFalse((self.out / "wishlist.csv").exists())

    # -- AC-2: the sidecar's columns and reasons ------------------------------

    def test_each_row_says_why_it_needs_a_decision(self):
        self.extract(self.workbook(self.LINES + ["Quiet Rooms - Ada Unknown",
                                                 "The Stormlight Archive - Brandon Sanderson"]))
        with self.wishlist.open(newline="", encoding="utf-8") as fh:
            self.assertEqual(next(csv.reader(fh)), ["genre", "raw_entry", "title", "author", "reason",
                                                    "near", "similarity", "decision"])
        near = self.row("Mistborn: Final Empire - Brandon Sanderson")
        self.assertEqual((near["title"], near["author"], near["reason"], near["near"]),
                         ("Mistborn: Final Empire", "Brandon Sanderson", "similar",
                          "Mistborn: The Final Empire - Brandon Sanderson"))
        self.assertGreaterEqual(float(near["similarity"]), 0.5)
        self.assertEqual(self.row("The Licanius Trilogy - James Islington")["reason"], "series")
        self.assertEqual(self.row("The Stormlight Archive - Brandon Sanderson")["reason"], "series")
        bare = self.row("Hierarchy")
        self.assertEqual((bare["reason"], bare["title"], bare["author"]), ("no author", "Hierarchy", ""))
        new = self.row("Quiet Rooms - Ada Unknown")
        self.assertEqual((new["reason"], new["near"], new["similarity"]), ("new", "", ""))
        self.assertEqual({r["decision"] for r in self.rows()}, {""})
        self.assertEqual({r["genre"] for r in self.rows()}, {"Fantasy"})
        self.assertNotIn("Top", [r["raw_entry"] for r in self.rows()])
        self.assertNotIn("50 books", [r["raw_entry"] for r in self.rows()])

    def test_the_series_guess_is_the_one_the_screen_made(self):
        """1.4d's seriesLike cases, moved with the guess."""
        for title in ("The Warlord Chronicles", "The Licanius Trilogy", "Bloodsworn Saga", "The Riftwar Cycle",
                      "The Long Price Quartet", "Chronicles of Thomas Covenant",
                      "Malazan: Book of the Fallen Series"):
            self.assertTrue(ex.SERIES_WORD_RE.search(title), title)
        for title in ("The Blade Itself", "Piranesi", "Dune", "A Memory Called Empire", "The Cycle of Time",
                      "Sagan's Contact"):
            self.assertFalse(ex.SERIES_WORD_RE.search(title), title)

    def test_a_line_in_two_columns_is_one_row_naming_both(self):
        self.extract(self.workbook(["Quiet Rooms - Ada Unknown"],
                                   **{"Science Fiction": ["Quiet Rooms - Ada Unknown"]}))
        self.assertEqual([(r["raw_entry"], r["genre"]) for r in self.rows()],
                         [("Quiet Rooms - Ada Unknown", "Fantasy; Science Fiction")])

    # -- AC-3: stale rows, unknown decisions, the count, what a decision keeps --

    def test_a_decided_row_whose_line_left_the_workbook_is_kept_and_reported_stale(self):
        self.extract(self.workbook())
        self.decide("Hierarchy", "create", author="James Islington")
        self.extract(self.workbook([line for line in self.LINES if line != "Hierarchy"]))
        self.assertEqual(self.row("Hierarchy")["decision"], "create")
        self.assertIn(("wishlist_review", "stale review"), self.flagged())
        self.assertNotIn("hierarchy-james-islington", self.books())

    def test_an_undecided_row_whose_line_left_the_workbook_goes(self):
        self.extract(self.workbook())
        self.extract(self.workbook([line for line in self.LINES if line != "Hierarchy"]))
        self.assertNotIn("Hierarchy", [r["raw_entry"] for r in self.rows()])

    def test_an_unknown_decision_is_reported_and_counted_undecided(self):
        self.extract(self.workbook())
        self.assertRegex(self.printed, r"\b3 undecided\b")
        self.decide("Hierarchy", "maybe")
        self.extract(self.workbook())
        self.assertIn(("wishlist_review", "unknown decision"), self.flagged())
        self.assertRegex(self.printed, r"\b3 undecided\b")
        self.assertEqual(self.row("Hierarchy")["decision"], "maybe")
        self.decide("Hierarchy", "drop")
        self.extract(self.workbook())
        self.assertRegex(self.printed, r"\b2 undecided\b")

    def test_a_link_to_a_read_book_keeps_it_read(self):
        lines = ["The Way of Kingz - Brandon Sanderson"]
        self.extract(self.workbook(lines))
        self.assertEqual(self.row(lines[0])["near"], "The Way of Kings - Brandon Sanderson")
        self.decide(lines[0], "link")
        self.extract(self.workbook(lines))
        self.assertEqual(self.status()[self.WOK], "read")

    def test_create_uses_the_title_the_owner_edited(self):
        lines = ["Quiet Rooms - Ada Unknown"]
        self.extract(self.workbook(lines))
        self.decide(lines[0], "create", title="Quiet Room")
        self.extract(self.workbook(lines))
        self.assertIn("quiet-room-ada-unknown", self.books())
        self.assertNotIn("quiet-rooms-ada-unknown", self.books())
        self.assertEqual(self.status()["quiet-room-ada-unknown"], "to_read")

    def test_create_with_no_author_is_the_one_book_with_that_title(self):
        """A title with no author joins the one book with that title, as
        every authorless sighting does (D-61, D-68): never a second book."""
        lines = ["The Way of Kings"]
        self.extract(self.workbook(lines))
        self.assertEqual(self.row(lines[0])["reason"], "no author")
        before = set(self.books())
        self.decide(lines[0], "create")
        self.extract(self.workbook(lines))
        self.assertEqual(set(self.books()), before)
        self.assertEqual(self.status()[self.WOK], "read")
        self.assertEqual(self.flagged(), [])

    def test_create_with_no_author_beside_two_books_of_that_title_loads_nothing(self):
        two = [("Red Queen", "Victoria Aveyard", None, "Fantasy", None),
               ("Red Queen", "Christina Henry", None, "Fantasy", None)]
        lines = ["Red Queen"]
        self.extract(self.workbook(lines, master=two))
        before = set(self.books())
        self.decide(lines[0], "create")
        self.extract(self.workbook(lines, master=two))
        self.assertEqual(set(self.books()), before)
        self.assertIn(("wishlist_review", "create with no author matches several books"), self.flagged())

    def test_a_decision_naming_a_held_book_says_so_and_a_created_book_is_never_held(self):
        """Task 1.20: a held book loads nothing until kept, so a link to one
        is reported; a book `create` makes is the owner's say-so, like a book
        Calibre created, so it is never held and its author stays though the
        author's other book is held."""
        crown = [("The Hollow Crown", "Ada Unknown", None, "Fantasy", None)]
        lines = ["Hollow Crown - Ada Unknown", "Second Crown - Ada Unknown"]
        self.extract(self.workbook(lines, master=crown), hold=True)
        self.assertEqual(self.row(lines[0])["near"], "", "a held book is never offered as `near`")
        self.decide(lines[0], "link", near="The Hollow Crown - Ada Unknown")
        self.decide(lines[1], "create")
        self.extract(self.workbook(lines, master=crown), hold=True)
        self.assertIn(("wishlist_review", "decision names a held book"), self.flagged())
        self.assertNotIn("the-hollow-crown-ada-unknown", self.books())
        self.assertEqual(self.status()["second-crown-ada-unknown"], "to_read")
        self.assertIn("ada-unknown", [a["id"] for a in read(self.out, "authors")])
        data = self.wishlist.parent
        self.assertNotIn("Second Crown", [r["title"] for r in read(data, "book_hold")])
        self.assertNotIn("Second Crown", [r["title"] for r in read(data, "calibre_missing")])

    def test_a_link_naming_no_book_is_reported_and_loads_nothing(self):
        lines = ["Quiet Rooms - Ada Unknown"]
        self.extract(self.workbook(lines))
        before = self.books()
        self.decide(lines[0], "link", near="Nothing Like It - Nobody")
        self.extract(self.workbook(lines))
        self.assertIn(("wishlist_review", "link names no book"), self.flagged())
        self.assertEqual(self.books(), before)


class SeriesFollows(BookCase):
    """Task 1.15 (D-42, D-43): the Series tab and the author tabs become follows
    at `tracking`; Cosmere, the Riordanverse and the UNIVERSE_GROUPS are
    universes; a group that names nothing is reported, never guessed."""

    def follows(self) -> list[tuple[str, str, str]]:
        out = []
        for kind, column in (("series", "series_id"), ("author", "author_id"), ("universe", "universe_id")):
            for r in read(self.out, f"{kind}_follows"):
                self.assertEqual((r["user_id"], r["state"]), ("$OWNER", "tracking"))
                out.append((kind, r[column]))
        return out

    def unmatched(self) -> list[str]:
        return [u["detail"] for u in ex.UNRESOLVED if u["table"] == "follows"]

    def test_roadmap_fixture_seeds_three_follows_and_one_unresolved(self):
        """The roadmap Check: one series, one author, one universe group and one
        unmatched name. Since 1.18b (D-90) the Cosmere tab only follows: Calibre's
        #superseries says which books are in it, so with no Calibre none is."""
        self.extract(build_books(
            [("Red Rising", "Pierce Brown", "Red Rising #1", "Sci-fi", None),
             ("Sphere", "Michael Crichton", None, "Sci-fi", None),
             ("The Final Empire", "Brandon Sanderson", "Mistborn #1", "Fantasy", None),
             ("Warbreaker", "Brandon Sanderson", None, "Fantasy", None)],
            {"Cosmere": tab("The Final Empire", "Warbreaker", series=["Mistborn #1", None]),
             "Series": series_tab(("Red Rising", "Pierce Brown", 7, [("Red Rising", None)]),
                                  ("Michael Crichton", "Michael Crichton", 19, [("Sphere", None)]),
                                  ("Cosmere", "Brandon Sanderson", 27, [("Warbreaker", None)]),
                                  ("Zz Nothing", "Nobody", 3, []))}))
        self.assertEqual(self.follows(), [("series", "red-rising"), ("author", "michael-crichton"),
                                          ("universe", "cosmere")])
        self.assertEqual(len(self.unmatched()), 1)
        self.assertIn("Zz Nothing", self.unmatched()[0])
        self.assertEqual(read(self.out, "book_universes"), [{"id": "cosmere", "name": "Cosmere"}])
        universe = {b["id"]: b["universe_id"] for b in self.books().values()}
        self.assertEqual(universe, {"red-rising-pierce-brown": "", "sphere-michael-crichton": "",
                                    "the-final-empire-brandon-sanderson": "",
                                    "warbreaker-brandon-sanderson": ""})
        self.assertNotIn("Series-tab book matches no book", self.reasons())
        # The ticked Completed column is not read (D-41): no status but to_read.
        self.assertEqual(set(self.status().values()), {"to_read"})
        self.assertNotIn("Series", {r["tab"] for r in read(self.out, "workbook_reads")})

    def test_seed_headers_are_the_tables_columns(self):
        self.extract(build_books([]))
        for name, header in (("book_universes", "id,name"), ("series_follows", "user_id,series_id,state"),
                             ("author_follows", "user_id,author_id,state"),
                             ("universe_follows", "user_id,universe_id,state")):
            self.assertEqual((self.out / f"{name}.csv").read_text(encoding="utf-8").splitlines()[0], header)
        self.assertTrue((self.out / "books.csv").read_text(encoding="utf-8").splitlines()[0]
                        .endswith(",cover_url,hardcover_id,universe_id,universe_position,subseries_id,"
                                  "subseries_position,calibre_id"))
        self.assertEqual((self.out / "book_subseries.csv").read_text(encoding="utf-8").splitlines()[0],
                         "id,name,series_id")

    def test_a_group_on_the_hand_list_is_a_universe_of_its_listed_books(self):
        """Owner, 2026-10-26: Grishaverse is a universe because UNIVERSE_GROUPS
        says so, and followed. A group named nowhere is reported. Since 1.18b
        (D-90) a group moves no book into its universe: Calibre does."""
        self.extract(build_books(
            [("Shadow and Bone", "Leigh Bardugo", None, None, None),
             ("Six of Crows", "Leigh Bardugo", "Six of Crows #1", None, None),
             ("Ninth House", "Leigh Bardugo", None, None, None)],
            {"Series": series_tab(("Grishaverse", "Leigh Bardugo", 8,
                                   [("Shadow and Bone", None), ("Six of Crows", None)]),
                                  ("The Themis Files", "Sylvain Neuvel", 3, [("Ninth House", None)]))}))
        self.assertIn("Grishaverse", ex.UNIVERSE_GROUPS)
        self.assertEqual(self.follows(), [("universe", "grishaverse")])
        universe = {b["id"]: b["universe_id"] for b in self.books().values()}
        self.assertEqual(read(self.out, "book_universes"), [{"id": "grishaverse", "name": "Grishaverse"}])
        self.assertEqual(universe, {"shadow-and-bone-leigh-bardugo": "",
                                    "six-of-crows-leigh-bardugo": "",
                                    "ninth-house-leigh-bardugo": ""})
        self.assertEqual(len(self.unmatched()), 1)
        self.assertIn("The Themis Files", self.unmatched()[0])

    def test_an_unmatched_group_is_offered_for_review_and_a_merge_makes_it_a_follow(self):
        path = build_books([("Origin", "Dan Brown", "Robert Langdon #5", None, None)],
                           {"Series": series_tab(("Robert Langdom", "Dan Brown", 6, [("Origin", None)]))})
        self.extract(path)
        self.assertEqual(self.follows(), [])
        self.assertEqual(len(self.unmatched()), 1)
        pairs = [{r["a"], r["b"]} for r in self.review_rows() if r["kind"] == "series"]
        self.assertEqual(pairs, [{"Robert Langdom", "Robert Langdon"}])
        self.decide(lambda r: r["kind"] == "series", "merge", keep="Robert Langdon")
        self.extract(path)
        self.assertEqual(self.follows(), [("series", "robert-langdon")])
        self.assertEqual(self.unmatched(), [])
        self.assertNotIn("stale review", self.reasons())

    def test_listed_word_counts_fill_only_empty_counts(self):
        """Owner, 2026-10-26: a listed book's count fills a missing word_count,
        stated, and never replaces one."""
        self.extract(build_books(
            [("Sphere", "Michael Crichton", None, None, None),
             ("Congo", "Michael Crichton", None, None, 90000)],
            {"Series": series_tab(("Michael Crichton", "Michael Crichton", 19,
                                   [("Sphere", 120000), ("Congo", 95000)]))}))
        books = self.books()
        self.assertEqual((books["sphere-michael-crichton"]["word_count"],
                          books["sphere-michael-crichton"]["word_count_source"]), ("120000", "stated"))
        self.assertEqual(books["congo-michael-crichton"]["word_count"], "90000")

    def test_a_listed_book_matching_nothing_is_reported_not_created(self):
        self.extract(build_books([("Sphere", "Michael Crichton", None, None, None)],
                                 {"Series": series_tab(("Michael Crichton", "Michael Crichton", 19,
                                                        [("Sphere", None), ("Zz Missing", 1000)]))}))
        self.assertEqual(list(self.books()), ["sphere-michael-crichton"])
        details = [u["detail"] for u in ex.UNRESOLVED if u["reason"] == "Series-tab book matches no book"]
        self.assertEqual(len(details), 1)
        self.assertIn("Zz Missing", details[0])

    def test_the_author_tabs_follow_what_they_are(self):
        """Each tab loads no book (owner, 2026-12-01) and still follows what it
        is: the series and the author come from the master list here."""
        self.extract(build_books([
            ("Carrie", "Stephen King", None, None, None),
            ("Storm Front", "Jim Butcher", "The Dresden Files #1", None, None),
            ("The Lightning Thief", "Rick Riordan", "Percy Jackson and the Olympians #1", None, None)], {
            "Stephen King": tab("Carrie"),
            "Dresden": tab("Storm Front", "Backup", series=["The Dresden Files #1", "The Dresden Files #10.5"]),
            "Riordanverse": tab("The Lightning Thief", series=["Percy Jackson and the Olympians #1"])}))
        self.assertEqual(self.follows(), [("series", "the-dresden-files"), ("author", "stephen-king"),
                                          ("universe", "riordanverse")])
        self.assertEqual(self.unmatched(), [])
        self.assertEqual(read(self.out, "book_universes"), [{"id": "riordanverse", "name": "Riordanverse"}])
        self.assertNotIn("backup-jim-butcher", self.books())
        # The tab follows; membership is Calibre's (1.18b, D-90).
        self.assertEqual(self.books()["the-lightning-thief-rick-riordan"]["universe_id"], "")
        self.assertEqual(self.books()["carrie-stephen-king"]["universe_id"], "")

    def test_two_spellings_with_one_key_are_one_author_and_one_series(self):
        """TASK-021's note: `J.R.R. Tolkien` and `JRR Tolkien` slug apart but
        share a key, so they are one author, and a follow sees both books."""
        self.extract(build_books(
            [("The Hobbit", "J.R.R. Tolkien", "D.C. Middle Earth #1", None, None),
             ("The Silmarillion", "JRR Tolkien", "DC Middle Earth #2", None, None)],
            {"Series": series_tab(("JRR Tolkien", "JRR Tolkien", 2, [("The Hobbit", None)]))}))
        self.assertEqual(read(self.out, "authors"), [{"id": "j-r-r-tolkien", "name": "J.R.R. Tolkien"}])
        self.assertEqual([s["id"] for s in read(self.out, "book_series")], ["d-c-middle-earth"])
        self.assertEqual({(b["author_id"], b["series_id"]) for b in self.books().values()},
                         {("j-r-r-tolkien", "d-c-middle-earth")})
        self.assertEqual(self.follows(), [("author", "j-r-r-tolkien")])


class PlaceholderTitles(BookCase):
    """Owner, 2026-10-26: a placeholder title (Untitled, Untitled 2, TBA, TBD)
    is not a book yet. It loads no book, status, plan, release or universe
    row, and seed/workbook_placeholders.csv lists every sighting instead."""

    def test_untitled_rows_load_no_book_and_are_each_listed(self):
        self.extract(build_books(
            [("TBA", "Brandon Sanderson", None, "Fantasy", None),
             ("Untitled Book", "Brandon Sanderson", None, "Fantasy", None),
             ("Warbreaker", "Brandon Sanderson", None, "Fantasy", None),
             ("Untitled", "Brandon Sanderson", "Mistborn: Ghostbloods #1", "Fantasy", None),
             ("untitled", "Brandon Sanderson", "Elantris #2", "Fantasy", None),
             ("Untitled #2", "Brandon Sanderson", "Elantris #3", "Fantasy", None)],
            {"To-Read 2027": df({"Fantasy": ["TBD"]})},
            coming_out=[("Untitled", "Jim Butcher", "The Dresden Files #19", "2027-03-01")]), with_plan=True)
        # "Untitled Book" names something; only a bare placeholder is skipped.
        self.assertEqual(set(self.books()), {"warbreaker-brandon-sanderson", "untitled-book-brandon-sanderson"})
        self.assertEqual(self.status(), {"untitled-book-brandon-sanderson": "to_read",
                                         "warbreaker-brandon-sanderson": "to_read"})
        self.assertEqual(read(self.out, "reading_plan"), [])
        self.assertEqual(read(self.out, "releases"), [])
        # A series named only by placeholders is not made either.
        self.assertEqual(read(self.out, "book_series"), [])
        self.assertEqual(
            sorted((r["title"], r["author"], r["series"], r["tab"]) for r in read(self.out, "workbook_placeholders")),
            sorted([("TBA", "Brandon Sanderson", "", "To-Read Master List"),
                    ("Untitled", "Brandon Sanderson", "Mistborn: Ghostbloods #1", "To-Read Master List"),
                    ("untitled", "Brandon Sanderson", "Elantris #2", "To-Read Master List"),
                    ("Untitled #2", "Brandon Sanderson", "Elantris #3", "To-Read Master List"),
                    ("TBD", "", "", "To-Read 2027"),
                    ("Untitled", "Jim Butcher", "The Dresden Files #19", "Coming Out")]))
        self.assertEqual(self.review_rows(), [])

    def test_is_placeholder(self):
        for title in ("Untitled", "untitled", "UNTITLED", "Untitled 2", "Untitled #3", "TBA", "tbd"):
            self.assertTrue(ex.is_placeholder(title), title)
        for title in ("Untitled Book", "The Untitled", "TBA: A Novel", "Untold", None):
            self.assertFalse(ex.is_placeholder(title), title)


class TitlesAreText(BookCase):
    """Task 1.14 (owner, at the plan gate): a title cell is read as the text
    the owner typed. Excel stores 11/22/63 as a date and 1984 as a number."""

    def test_date_typed_title_reads_as_typed(self):
        import datetime
        self.extract(build_books([(datetime.datetime(1963, 11, 22), "Stephen King", None, None, None),
                                  ("Carrie", "Stephen King", None, None, None)]))
        books = self.books()
        self.assertIn("11-22-63-stephen-king", books)
        self.assertEqual(books["11-22-63-stephen-king"]["title"], "11/22/63")

    def test_a_to_read_column_stops_at_its_count_row(self):
        """Each To-Read genre column ends in a count of the titles above it
        (owner, task 1.14): it is not a book, and neither is anything below it.
        A title Excel stored as a number is still a book."""
        tabs = {"To-Read 2027": df({"Fantasy": ["Mistborn", 1984, "Dune", 3, None, "Notes"],
                                   "Classics": [0.0]}),
                "To-Read 2028": df({"Fantasy": ["Elantris", 1.0]})}
        self.extract(build_books([], tabs))
        self.assertEqual(sorted(b["title"] for b in self.books().values()), ["1984", "Dune", "Mistborn"])
        self.assertEqual([r["title"] for r in read(self.out, "workbook_plans")], ["Elantris"])

    def test_a_read_column_keeps_a_number_title_and_stops_at_its_count_row(self):
        """The Read tabs too (owner, task 1.14): 1984 is a read, 3 is the count,
        and the summary below it is not a read."""
        tabs = {"Read 2025": df({"Classics": ["Dune", 1984, None, "Emma", 3, None, "Cosmere"]})}
        self.extract(build_books([], tabs))
        self.assertEqual([r["title"] for r in read(self.out, "workbook_reads")], ["Dune", "1984", "Emma"])

    def test_title_text(self):
        import datetime
        import pandas as pd
        self.assertEqual(ex.title_text(pd.Timestamp("1963-11-22")), "11/22/63")
        self.assertEqual(ex.title_text(datetime.datetime(2001, 1, 5)), "1/5/01")
        self.assertEqual(ex.title_text(1984.0), "1984")
        self.assertEqual(ex.title_text(1984), "1984")
        self.assertEqual(ex.title_text("  The   Stand "), "The Stand")
        self.assertIsNone(ex.title_text(float("nan")))


class PrereqCycles(WorkbookCase):
    """Task 2.11a (D-2, D-7, R0-01): every loop in the prereq graph, hard and
    soft edges alike, is one `prereqs,prereq cycle` row naming its runs, hard
    edges first. Extract carries on by default; --fail-on-cycle exits non-zero."""

    RUNS = [(r, f"Run {r}", "Avengers", None, None)
            for r in ("x", "y", "z", "p", "q", "c1", "c2", "c3", "s")]
    # x, y, z mix hard and soft; p, q are soft only; c1 -> c2 -> c3 is a chain.
    PREREQS = [("x", "y", "hard"), ("y", "z", "soft"), ("z", "x", "hard"),
               ("p", "q", "soft"), ("q", "p", "soft"),
               ("c1", "c2", "hard"), ("c2", "c3", "soft")]
    ORDERS = [("x", "Avengers (1998) #1", False, "Core", None)]

    def extract_prereqs(self, prereqs):
        from unittest import mock
        with mock.patch("sys.stdout"):
            ex.extract_comics(build_workbook(self.ORDERS, self.RUNS, prereqs), self.out)

    def cycles(self) -> list[str]:
        return [u["detail"] for u in ex.UNRESOLVED
                if (u["table"], u["reason"]) == ("prereqs", "prereq cycle")]

    def test_each_component_is_one_row_naming_its_runs_hard_edges_first(self):
        self.extract_prereqs(self.PREREQS)
        self.assertEqual(self.cycles(), [
            "2 runs: p, q | soft: p -> q, q -> p",
            "3 runs: x, y, z | hard: x -> y, z -> x | soft: y -> z",
        ])
        self.assertFalse(any("c1" in d or "c2" in d or "c3" in d for d in self.cycles()))
        # The edges themselves still load: the check reports, it doesn't drop.
        self.assertEqual(len(read(self.out, "prereqs")), len(self.PREREQS))

    def test_a_run_listed_as_its_own_prereq_is_a_component(self):
        self.extract_prereqs([("s", "s", "soft"), ("c1", "c2", "hard")])
        self.assertEqual(self.cycles(), ["1 run: s | soft: s -> s"])

    def test_an_acyclic_graph_has_no_cycle_rows(self):
        self.extract_prereqs(self.PREREQS[5:])
        self.assertEqual(self.cycles(), [])

    def main(self, prereqs, *flags) -> tuple[int, str]:
        import io
        from contextlib import redirect_stderr
        from unittest import mock
        comics = build_workbook(self.ORDERS, self.RUNS, prereqs)
        err = io.StringIO()
        with mock.patch("sys.stdout"), redirect_stderr(err):
            code = ex.main(["--comics", str(comics), "--books", str(build_books([])),
                            "--out", str(self.out), *flags])
        return code, err.getvalue()

    def test_by_default_extract_writes_the_rows_and_exits_zero(self):
        code, _ = self.main(self.PREREQS)
        self.assertEqual(code, 0)
        rows = [r for r in read(self.out, "unresolved")
                if (r["table"], r["reason"]) == ("prereqs", "prereq cycle")]
        self.assertEqual([r["detail"] for r in rows], self.cycles())
        self.assertEqual(len(rows), 2)

    def test_calibre_overrides_are_written_apart_from_unresolved(self):
        """D-93: calibre_changes.csv holds what note() collected; unresolved.csv
        does not."""
        ex.CHANGES.clear()
        self.addCleanup(ex.CHANGES.clear)
        ex.note("calibre_books", "calibre replaced a series", "Mistborn: A #1 -> Calibre's B #1")
        self.main(self.PREREQS[5:])
        self.assertEqual(read(self.out, "calibre_changes"),
                         [{"table": "calibre_books", "reason": "calibre replaced a series",
                           "detail": "Mistborn: A #1 -> Calibre's B #1"}])
        self.assertNotIn("calibre replaced a series", [r["reason"] for r in read(self.out, "unresolved")])

    def test_fail_on_cycle_exits_non_zero_naming_the_runs(self):
        code, err = self.main(self.PREREQS, "--fail-on-cycle")
        self.assertNotEqual(code, 0)
        for run in ("x", "y", "z", "p", "q"):
            self.assertRegex(err, rf"\b{run}\b")
        # The chain is no cycle. A word match, as above: stderr also carries
        # warnings naming random temp files (/tmp/tmpz5vf8fc1/Comics.xlsx).
        self.assertNotRegex(err, r"\bc1\b")
        # Every CSV is still written, the cycle rows included.
        self.assertEqual(len([r for r in read(self.out, "unresolved")
                              if r["reason"] == "prereq cycle"]), 2)

    def test_fail_on_cycle_passes_an_acyclic_graph(self):
        code, err = self.main(self.PREREQS[5:], "--fail-on-cycle")
        self.assertEqual(code, 0)
        self.assertNotIn("--fail-on-cycle", err)


if __name__ == "__main__":
    unittest.main()
