// Which vitest project a test file runs in (task 0.20b). vitest.config.ts runs
// `no-database` in parallel, then `database` one file at a time, because its
// files share one database. test/test-projects.test.ts holds the split to account.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const TEST_FILE = /\.test\.tsx?$/;

/**
 * Whether a test file's text says it opens the test database. A file that only
 * mentions one of these names lands in `database` too: slower, never unsafe.
 */
export function usesDatabase(text) {
  return /requireTestUrl|testSql|TEST_DATABASE_URL/.test(text);
}

/** Every vitest file under test/ and src/, sorted, as paths from the root with forward slashes. */
export function splitTestFiles(root = ROOT) {
  const database = [];
  const noDatabase = [];
  const files = ["test", "src"].flatMap((dir) =>
    readdirSync(`${root}/${dir}`, { recursive: true })
      .map((f) => `${dir}/${f.replace(/\\/g, "/")}`)
      .filter((f) => TEST_FILE.test(f)));
  for (const f of files.sort()) {
    (usesDatabase(readFileSync(`${root}/${f}`, "utf8")) ? database : noDatabase).push(f);
  }
  return { database, noDatabase };
}

/**
 * Both database URLs, for the files that need neither: a host that can't exist
 * (`.invalid` is reserved), so a file sorted into the wrong project fails with
 * this name in its error instead of reaching the test database, or the
 * development one .env's DATABASE_URL names. Two databases, because
 * checkTestUrl refuses one URL for both.
 */
const NOWHERE = "postgres://nobody@this-file-runs-in-the-no-database-project.invalid";
export const NO_DATABASE_ENV = {
  DATABASE_URL: `${NOWHERE}/development`,
  TEST_DATABASE_URL: `${NOWHERE}/test`,
};
