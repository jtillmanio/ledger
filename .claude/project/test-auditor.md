# test-auditor: Ledger

## Reading this stack's output

`testAudit.run` is `node scripts/test-files.mjs {tests}`. It prints `> <command>` before each step: `npm run test:db:reset` first whenever a vitest or SQL file is in the list (so the test database matches the restored pre-task schema), then one `npx vitest run …`, then `npm run test:views`, then one `py -m unittest discover -s etl -p <file>` per Python file. Every test step runs even when an earlier one fails. Exit 2 with `no runner for <path>` means a changed file matched `testPathPatterns` but no runner: report it, don't guess a command. A failed reset stops the run before any test: that is **NOT RUN**, not a test result.

## Browser specs: w390-light and w360-light, only the tests that changed

A browser spec (`test/e2e/*.spec.ts`) is the slow part of an audit: the whole spec in the six core projects took TASK-064's audit past 30 minutes. What the audit asks, whether each new or changed test fails without the change, is answered once per test: in w390-light (behaviour, `@at-w390-light`) or w360-light (`@floor`, `@feel`; 0.17), which between them run each test once.

- `node scripts/test-files.mjs <spec>` runs specs in `w390-light` and `w360-light` (`DEFAULT_E2E_PROJECTS` in `scripts/lib/test-files.mjs`: behaviour and `@at-w390-light` tests in the first, `@floor` and `@feel` ones in the second, each test once, 0.17) and prints the `> node scripts/e2e.mjs … --project=w390-light --project=w360-light` command it runs. Don't add the other projects.
- Run only the tests the task added or changed, never the rest of a changed spec: everything after `--` goes to Playwright, so `node scripts/test-files.mjs test/e2e/status.spec.ts -- -g "Plan a book"`. `-g` is a regular expression over the test's full title; give a plain fragment of each title, and join several with `|` (`-g "Undo puts it back|No quarter yet"`). The script refuses a fragment holding `"`, `%`, `$`, a backtick or a trailing backslash (exit 2): pick a different fragment.
- A test tagged `@at-<project>` runs only in that project, so `-- --project=<project> -g "…"` for it, in a call of its own. `@at-w390-light` is the default already. Playwright exiting with `No tests found` means the fragment or the project missed: that is **NOT RUN**, not a pass or a fail.
- A spec's post-task result is CI's run on the pushed head (every project, D-141; `gh pr checks <n>`, or the Review log's `CI R… PASS`). Run browser specs only against the pre-task code. If that run hasn't finished or failed on the spec you're auditing, run the same `node scripts/test-files.mjs` command (w390-light and w360-light, so the spec's `@floor` and `@feel` tests run too) on the restored tree, and say which you relied on.
- Vitest, SQL and Python files are unchanged: run them as before (they take seconds).

`etl/data/*` sidecars and `seed/` are **other**, never implementation, even though `testAudit.implementationExtensions` lists `.py` and `.sql`.

Telling an assertion failure (**DISCRIMINATING**) from a load failure (**FAILS-TO-LOAD**):

- **vitest** (each `FAIL` line names the project first, `|database|` or `|no-database|`; task 0.20b): `FAIL  |database| test/x.test.ts > describe > test name` with `AssertionError: expected … to …` and `- Expected` / `+ Received` is an assertion. `FAIL  |database| test/x.test.ts [ test/x.test.ts ]` with no test name, from `Failed to resolve import`, `Cannot find module` or `does not provide an export named`, is a load failure. Location: `❯ test/x.test.ts:48:12`.
- **`etl/test_views.sql`** (through `scripts/sql.mjs`): `etl/test_views.sql: FAILED (test)` then one message. A `RAISE EXCEPTION` text (`run_span counts wrong: …`) is an assertion; `relation "…" does not exist`, `column "…" does not exist` or `function … does not exist` means the view or column the task adds is missing, which is a load failure. The file runs as one batch and stops at its first failure, so it is one test unit: find which `DO` block failed by searching the file for the message's fixed text.
- **Python `unittest`**: `FAIL: test_name (test_x.Class.test_name)` with `AssertionError` is an assertion. `ERROR:` with `ImportError`, `ModuleNotFoundError`, or `AttributeError: module '…' has no attribute`, often on `unittest.loader._FailedTest`, is a load failure. Summary: `Ran N tests`, then `OK` or `FAILED (failures=…, errors=…)`.
- **`check-tokens.mjs`, `check-migrations.mjs`**: these are gates in `verify.full`, not test files, and are never passed to `testAudit.run`. A task changing either script has its tests in `test/` (e.g. `test/migrations-check.test.ts`); audit those. Their own output is `test:tokens — N failure(s):` and `check:migrations found N problem(s):`, one line per problem; `note` lines are not failures.

## Findings from the test audit

A test that closes a finding in `docs/review/test-audit.md` covers code that already works, so it passes on the pre-task code. That is expected, not **NOT DISCRIMINATING**. Its pre-task code is the break: make the finding's edit from `docs/review/test-audit-breaks.md` (by ID), run the test, and undo that edit; `git diff` on the file must then be what it was before. Failing on an assertion is **DISCRIMINATING**; passing is a FAIL for that finding. For a break in `etl/views.sql`, run `npm run test:db:reset` after making it and after restoring it. Judge the task's other tests as usual.
