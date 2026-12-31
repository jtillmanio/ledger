// What a pull request takes out of the tests, read from GitHub's list of its
// files (`pulls/<n>/files`). An upkeep job's PR and a fix for a red main may not
// (upkeep-jobs.mjs, scripts/merge-gate.mjs).

const TEST_FILE = /^test\/|^etl\/test_|\.test\.tsx?$/;
const CASE = /^\s*(?:(?:it|test|describe)(?:\.\w+)*\s*\(|(?:async )?def test_)/;
/** A test told not to run, or to be the only one that does. */
const LEFT_OUT = /\b(?:it|test|describe)(?:\.\w+)*\.(?:skip|skipIf|runIf|fixme|todo|only|fails)\b|\bskipTest\(|@(?:unittest\.)?skip/;
const ASSERTION = /\bexpect(?:\.\w+)*\(|\bself\.assert\w+\(/;

/** The lines a file's patch takes out (`-`) or puts in (`+`). */
export const patchLines = (file, sign) => (file.patch ?? "").split("\n").filter((l) => l.startsWith(sign)).map((l) => l.slice(1));

const count = (file, sign, re) => patchLines(file, sign).filter((l) => re.test(l)).length;
const was = (file) => file.previous_filename ?? file.filename;

/** The test files a PR deletes tests from. A patch too big for GitHub to show counts. */
export function testsTaken(files) {
  return files.filter((f) => {
    if (!TEST_FILE.test(was(f))) return false;
    if (f.status === "removed" || !TEST_FILE.test(f.filename)) return true;
    return f.patch === undefined ? f.deletions > 0 : count(f, "-", CASE) > count(f, "+", CASE);
  }).map(was);
}

/** The same, and the ones it makes check less: a test left out, or fewer assertions than before. */
export function testsWeakened(files) {
  const less = files.filter((f) => TEST_FILE.test(f.filename) && (
    f.patch === undefined
      ? f.status !== "renamed"
      : count(f, "+", LEFT_OUT) > count(f, "-", LEFT_OUT) || count(f, "-", ASSERTION) > count(f, "+", ASSERTION)));
  return [...new Set([...testsTaken(files), ...less.map(was)])];
}
