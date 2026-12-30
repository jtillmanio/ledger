// The decisions behind a release, as pure functions: which files need a Vercel
// build, which migrations the live database is missing, what may be promoted.
// scripts/release.mjs feeds them the real inputs; test/release.test.ts feeds
// them fixtures.

/**
 * Paths that never change what Vercel builds. For a change to only these, nothing
 * asks Vercel for a deployment (preview.yml, Release; it makes none by itself,
 * D-292): the nightly backup, docs, design notes, the tests and their runners'
 * configs, CI and Claude config. A test-only push (a CI fix round) is
 * the common case: each preview build costs a Neon branch and a Lighthouse run
 * of every route against Vercel's Active CPU allowance, for an app that did not
 * change. etl/ is not here: etl/views.sql ships with a release. Of scripts/,
 * only what the build runs and scripts/perf/, which Lighthouse measures with,
 * need one; test/release.test.ts follows the build's imports, so a new one that
 * isn't named here fails there.
 */
const NO_BUILD = [
  /^backups\//, /^docs\//, /^design\//, /^test\//, /^(vitest|playwright)\.config\.ts$/,
  /^\.github\//, /^\.claude\//, /\.md$/i,
  /^scripts\/(?!perf\/|vercel-|sql\.mjs$|lib\/(preview|release|testdb)\.mjs$)/,
];

/** True when any of these changed files affects the deployed app. */
export function needsBuild(files) {
  return files.some((f) => !NO_BUILD.some((re) => re.test(f)));
}

/**
 * Which journal entries the database has not applied, by drizzle-kit migrate's
 * own rule: an entry runs when its `when` is later than the newest applied
 * `created_at`. `unknown` lists applied timestamps no journal entry has — the
 * database holds a migration this commit does not know about.
 */
export function pendingMigrations(entries, appliedCreatedAt) {
  const applied = appliedCreatedAt.map(Number);
  const last = applied.length ? Math.max(...applied) : -Infinity;
  const whens = new Set(entries.map((e) => e.when));
  return {
    pending: entries.filter((e) => e.when > last).map((e) => e.tag),
    unknown: applied.filter((a) => !whens.has(a)),
  };
}

/**
 * Why the nightly backup cannot re-apply the views of the commit production
 * serves to a dump of production's database, or null when the two agree. The
 * app (Vercel) and the database (Neon) move separately: Release migrates the
 * database first and promotes the app after, so one that stops in between
 * leaves the database ahead, and an Instant Rollback does too. Every backup
 * then fails on psql's "cannot drop columns from view".
 *   commit:   the commit production's /api/health names
 *   entries:  that commit's drizzle/meta/_journal.json entries
 *   applied:  created_at of every row in the dump's drizzle.__drizzle_migrations
 */
export function backupSkewProblem({ commit, entries, applied }) {
  const { pending, unknown } = pendingMigrations(entries, applied);
  const sha = commit.slice(0, 7);
  if (unknown.length) {
    return `Production's database is ahead of its app: it holds ${unknown.length} migration(s) that ${sha}, ` +
      `the commit production serves, does not list, so ${sha}'s views cannot be re-applied to it. ` +
      "A Release that migrated and then failed to promote, or an Instant Rollback after one, does this. " +
      "If you rolled back because the new code was broken, merge the fix first. " +
      "Run Release from main with Dry run unticked (START-HERE Step 13), then run this workflow again.";
  }
  if (pending.length) {
    return `Production's database is behind its app: ${sha}, the commit production serves, has ` +
      `${pending.length} migration(s) the database has not applied (${pending.join(", ")}), so ${sha}'s views ` +
      "cannot be re-applied to it. Run Release from main with Dry run unticked (START-HERE Step 13), which " +
      "migrates the database, then run this workflow again.";
  }
  return null;
}

/**
 * The line a dry run that would have released ends its summary with, or null.
 * Release defaults to a dry run, and a dry run that finds nothing wrong ends
 * green, which reads like a release: the 2026-11-04 run planned 391e506,
 * changed nothing, and production stayed on bba27cd for a week.
 *   dryRun:   the workflow's dry_run input
 *   target:   { sha } plan picked, or null
 *   problems: plan's refusals (a refused run fails, which says enough)
 */
export function dryRunNotice({ dryRun, target, problems }) {
  if (!dryRun || !target || problems.length) return null;
  return `Dry run: nothing was released, and production serves what it served before. ` +
    `To release ${target.sha.slice(0, 7)}, run Release again from main with Dry run unticked.`;
}

/** A Neon pooled URL made direct (`-pooler` dropped): migrations want a session. */
export function directUrl(url) {
  const u = new URL(url);
  u.hostname = u.hostname.replace(/^([^.]+)-pooler\./, "$1.");
  return u.toString();
}

/**
 * Why this run may not release from the ref it started on, or null. A real
 * release runs main's release code; any other ref (a branch testing a change
 * to Release, GIT-PR.md's `--ref`) may only dry-run.
 *   ref:     GITHUB_REF, e.g. "refs/heads/main"
 *   dryRun:  the workflow's dry_run input
 */
export function refProblem(ref, dryRun) {
  if (dryRun || ref === "refs/heads/main") return null;
  return `A real release must run from main, not ${ref ?? "an unknown ref"}. Dry runs may run anywhere.`;
}

/**
 * Every reason not to release, or an empty list.
 *   live:             the repo variable LEDGER_LIVE is "true" (cutover done)
 *   target:           { sha } of the build to release (chooseBuild)
 *   tip:              main's newest commit. Its CI is the one judged: it ran on the
 *                     same app as the build, with the newest tests, so a test-only
 *                     fix to a red main can be released though it gets no build
 *   ci:               { status, conclusion } of CI's `check` job on tip, or null.
 *                     That job starts when the others end, so null is a CI that
 *                     still runs, or one that never started
 *   pending, unknown: from pendingMigrations
 */
export function releaseProblems({ live, target, tip, ci, pending, unknown }) {
  const problems = [];
  const sha = target.sha.slice(0, 7);
  const on = tip === target.sha
    ? sha
    : `${tip.slice(0, 7)} (main's tip; only tests, docs or config changed since ${sha}, whose build is released)`;
  if (ci?.status !== "completed") problems.push(`CI has not finished on ${on}. Run Release again when it is green.`);
  else if (ci.conclusion !== "success") problems.push(`CI ${ci.conclusion} on ${on}. Nothing that failed CI is released.`);
  if (unknown.length) {
    problems.push(
      `The live database has ${unknown.length} migration(s) that ${sha}'s drizzle/ does not list. ` +
        "It is ahead of this code: do not release an older build over it.",
    );
  }
  if (pending.length && !live) {
    problems.push(
      `${pending.length} migration(s) to apply (${pending.join(", ")}), and the repo variable LEDGER_LIVE is missing or wrong: ` +
        "it must be \"true\" for Release to migrate the live database. " +
        "Set it with `gh variable set LEDGER_LIVE --body true`, then run Release again.",
    );
  }
  return problems;
}

/**
 * Why a deployment (Vercel's GET /v13/deployments response) cannot be promoted,
 * or null when it can: it must be a finished production build.
 */
export function promoteProblem(deployment) {
  if (deployment.target !== "production") {
    return `${deployment.url} is a ${deployment.target ?? "preview"} build, not production. Release only promotes builds of main.`;
  }
  if (deployment.readyState !== "READY") return `${deployment.url} is ${deployment.readyState}, not READY.`;
  return null;
}

/**
 * True when Vercel refused a promote (its POST /v10/projects/:id/promote/:id
 * status and parsed body) because that build already serves production: every
 * merge since the last release was docs-only, so none got a build of its own
 * and plan picked the build already live. Nothing to promote, not a failure.
 */
export function alreadyProduction(status, body) {
  return status === 409 && /already the current production deployment/i.test(body?.error?.message ?? "");
}

/**
 * Why production's /api/health is not yet the release it should be, or null.
 *   status, body: the response (body null when it was not JSON)
 *   sha:          the commit Release promoted
 *   finalUrl:     where the request ended up after redirects
 *   bypass:       whether a protection-bypass secret was sent
 */
export function smokeProblem({ status, body, sha, finalUrl = "", bypass = false }) {
  // Vercel Authentication answers a signed-out request with a redirect to its
  // login page, which then says 200 in HTML: "without JSON" would send you
  // looking at the wrong thing.
  if (/^https:\/\/vercel\.com\/(sso-api|login)/.test(finalUrl)) {
    return bypass
      ? "Vercel Authentication refused the protection-bypass secret: VERCEL_AUTOMATION_BYPASS_SECRET " +
          "does not match the project's Protection Bypass for Automation secret."
      : "production is behind Vercel Authentication. Add the project's Protection Bypass for Automation " +
          "secret as the VERCEL_AUTOMATION_BYPASS_SECRET repository secret (START-HERE 10e).";
  }
  if (!body) return `/api/health answered ${status} without JSON. Is PRODUCTION_URL the app's address?`;
  if (!body.ok) return `/api/health answered ${status}: the ${body.failed ?? "unknown"} check failed.`;
  if (!body.commit) {
    return "/api/health reports no commit. Turn on Vercel's Settings → Environment Variables → " +
      "Automatically expose System Environment Variables.";
  }
  if (body.commit !== sha) {
    // A URL like ledger-abc123xyz-<team>.vercel.app is one deployment forever.
    return `Production still serves ${body.commit.slice(0, 7)}, not ${sha.slice(0, 7)}. ` +
      "If that never changes, PRODUCTION_URL may name one deployment rather than the production domain.";
  }
  return null;
}

/** Snapshot branches to delete so only the newest `keep` pre-release ones remain. */
export function snapshotsToPrune(branches, keep) {
  return branches
    .filter((b) => b.name.startsWith("pre-release/"))
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
    .slice(keep);
}
