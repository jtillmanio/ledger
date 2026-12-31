// Whether a pull request may merge itself, as pure functions (D-287). The rules
// are docs/AUTO-MERGE.md; this is their code. scripts/merge-gate.mjs feeds it
// the real pull request; test/merge-gate.test.ts feeds it fixtures.
//
// Everything fails toward the owner: a path no rule names, a file that can't be
// read and a check that can't be found all mean "not by itself".
import { dependencyChange, notDependabots, releaseProblems } from "./dependency-gate.mjs";
import { FIX_MAIN, FULL_E2E_LABEL, coveredAreas } from "./ci-scope.mjs";
import { PREVIEW_CONTEXT, waitsForRoom } from "./preview-deploy.mjs";

/** How many self-merged pull requests may wait for the owner's look. */
export const UNREVIEWED_LIMIT = 8;
export const LABELS = { hold: "hold", unreviewed: "unreviewed" };
/** The gate's own check run, which never counts as one that has to pass. */
export const GATE_CHECK = "merge-gate";

const OWNER = "owner";

/** First match wins. A level, or "owner" with the reason the owner is told. */
const PATHS = [
  // The rules, and what decides a merge.
  [/^(CLAUDE\.md|\.claude\/.*)$/, OWNER, "the rules Claude works by"],
  [/^docs\/(AUTO-MERGE|GIT-PR)\.md$/, OWNER, "the merge rules"],
  [/^docs\/review\/decisions\.md$/, OWNER, "the decisions log"],
  [/^\.github\//, OWNER, "a workflow"],
  // Sign-in.
  [/^src\/(proxy|lib\/auth)\.ts$/, OWNER, "sign-in"],
  [/^src\/app\/(api\/)?login\//, OWNER, "sign-in"],
  // The database. Before src/db/ and etl/.
  [/^drizzle\/down\//, OWNER, "a migration that drops or retypes something"],
  [/^drizzle\//, 4],
  [/^src\/db\/schema\.ts$/, 4],
  [/^etl\/views\.sql$/, 4],
  [/^etl\/test_[^/]+$/, 1],
  [/^etl\//, OWNER, "the ETL"],
  [/^(seed|backups)\//, OWNER, "data"],
  // Tests and docs.
  [/^test\//, 1],
  [/^docs\//, 1],
  // Screens and code.
  [/^src\/app\/api\//, 2],
  [/^src\/(lib|db)\//, 2],
  [/^src\/(app|components)\//, 3],
  [/^public\//, 3],
  [/^design\/mockups(\.html|-index\.md)$/, 3],
  // The scripts that only print something for a session. Every other script builds, migrates, releases, backs up,
  // tests or decides a merge.
  [/^scripts\/((screen|task)\.(sh|ps1)|(lib\/)?mockups-index(\.d)?\.m[jt]s)$/, 2],
  [/^scripts\//, OWNER, "a script that builds, tests, migrates or releases"],
];

/** `{ level, why }` for one path: 1 to 4, or "owner" and why. */
export function pathLevel(path) {
  const hit = PATHS.find(([re]) => re.test(path));
  if (hit) return { level: hit[1], why: hit[2] ?? null };
  return { level: OWNER, why: path.includes("/") ? "a path the levels don't name" : "a dependency or config file" };
}

/** The pull request's level: the highest of its paths, and the paths only the owner merges. */
export function filesLevel(files) {
  const all = files.map((path) => ({ path, ...pathLevel(path) }));
  return {
    level: all.reduce((max, f) => (f.level === OWNER ? max : Math.max(max, f.level)), 0),
    owner: all.filter((f) => f.level === OWNER).map(({ path, why }) => ({ path, why })),
  };
}

/**
 * The statements of an SQL file, comments taken out. One pass, so a `--` or a
 * `;` inside a string, a quoted name or a function's $$ body is only text.
 */
export function sqlStatements(sql) {
  const statements = [""];
  for (const [t] of sql.matchAll(/--[^\n]*|\/\*[\s\S]*?\*\/|\$([A-Za-z_]*)\$[\s\S]*?\$\1\$|'(?:[^']|'')*'|"[^"]*"|[\s\S]/g)) {
    if (t.startsWith("--") || t.startsWith("/*")) statements[statements.length - 1] += " ";
    else if (t === ";") statements.push("");
    else statements[statements.length - 1] += t;
  }
  return statements.map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}
/** A string with backslash escapes ends where this reader can't tell, so a statement that has one is the owner's. */
const UNREADABLE = /\b(E|U&)'/i;

/** Statements that only add to the database. Anything else is the owner's, a backfill included. */
const ADDS = [
  /^CREATE TABLE\b/i,
  /^CREATE (UNIQUE )?INDEX\b/i,
  /^CREATE (TYPE|SEQUENCE)\b/i,
  /^ALTER TYPE \S+ ADD VALUE\b/i,
  /^ALTER TABLE (ONLY )?\S+ ADD (COLUMN|CONSTRAINT)\b/i,
  /^COMMENT ON\b/i,
];

/** What a statement does, without what it says in strings and parentheses: `ALTER TABLE a ADD CONSTRAINT b CHECK`. */
function actions(statement) {
  let s = statement.replace(/'(?:[^']|'')*'/g, "''");
  for (let was = ""; was !== s; ) {
    was = s;
    s = s.replace(/\([^()]*\)/g, "");
  }
  return s;
}

/** The statements of a migration that do more than add. An ALTER TABLE with several actions has to add in each. */
export function notAdditive(sql) {
  return sqlStatements(sql).filter(
    (s) => UNREADABLE.test(s) || !ADDS.some((re) => re.test(s)) || (/^ALTER TABLE/i.test(s) && /,(?!\s*ADD (COLUMN|CONSTRAINT)\b)/i.test(actions(s))) || /\bAS SELECT\b/i.test(s),
  );
}

/** What etl/views.sql may gain: things that hold no data. Release runs the whole file on the live database. */
const VIEW_STATEMENTS = [
  /^CREATE OR REPLACE (VIEW|FUNCTION)\b/i,
  /^DROP (VIEW|FUNCTION) IF EXISTS\b/i,
  /^CREATE INDEX IF NOT EXISTS\b/i,
  /^COMMENT ON (VIEW|FUNCTION|COLUMN)\b/i,
];
const WRITES = /\b(INSERT|UPDATE|DELETE|TRUNCATE|MERGE|DROP|ALTER|EXECUTE|COPY|GRANT|REVOKE)\b/i;

/**
 * The statements etl/views.sql gains between two versions that could touch
 * data: anything but a view, a function, an index or a comment, and a function
 * whose body writes. A changed statement counts as gained.
 */
export function viewsBeyond(before, after) {
  const had = new Set(sqlStatements(before));
  return sqlStatements(after).filter(
    (s) => !had.has(s) && (UNREADABLE.test(s) || !VIEW_STATEMENTS.some((re) => re.test(s)) || (/^CREATE OR REPLACE FUNCTION/i.test(s) && WRITES.test(s))),
  );
}

const unix = (text) => text.replaceAll("\r\n", "\n");

/** A task file's front matter, comments stripped as lib-tasks.ps1 strips them. */
export function frontMatter(text) {
  const block = /^---\n([\s\S]*?)\n---/.exec(unix(text))?.[1] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/^([A-Za-z_]+)[ \t]*:[ \t]*(.*)$/gm)].map((m) => [m[1], m[2].replace(/(^|\s+)#\s.*$/, "").trim()]),
  );
}

/** A task's acceptance criteria with the ticks taken out, so ticking one is not a change. */
export function criteria(text) {
  const section = /^## Acceptance criteria\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(unix(text))?.[1] ?? "";
  return section.replace(/^(\s*- )\[[ xX]\]/gm, "$1[ ]").trim();
}

/** Every **Check:** of the roadmap, each to the blank line that ends it. */
export function checks(text) {
  return [...unix(text).matchAll(/^.*\*\*Check:\*\*[\s\S]*?(?=\n\s*\n|(?![\s\S]))/gm)].map((m) => m[0].replace(/\s+/g, " ").trim());
}

const TASK_FILE = /^docs\/tasks\/(?:archive\/)?(TASK-\d+[^/]*\.md)$/;
/** The task file a path names, without its folder, or null: archiving a task moves it. */
export function taskFile(path) {
  return TASK_FILE.exec(path)?.[1] ?? null;
}

/** The roadmap ID a task title or a pull request title starts with. */
const roadmapId = (title) => /^(?:task\s+)?["']?(\d+\.\d+[a-z]?)\b/i.exec(title ?? "")?.[1] ?? null;

/**
 * What a pull request's task files say. `tasks` holds each task file it
 * changes as `{ name, before, after, main }`: its text at the branch point, at
 * the head and on main now, null where it doesn't exist. Returns `finishes`
 * (the tasks it sets to Done) and `owner` (changes only the owner makes).
 */
export function readTasks(tasks) {
  const finishes = [];
  const owner = [];
  for (const { name, before, after, main } of tasks) {
    if (after === null) {
      owner.push(`deletes ${name}`);
      continue;
    }
    const now = frontMatter(after);
    if (before === null) {
      if (now.lane || (now.merge || OWNER) !== OWNER) owner.push(`gives the new ${name} a lane or merge level`);
      if (now.plan_status === "approved") owner.push(`approves the plan of the new ${name}`);
      if (now.status !== "Draft") owner.push(`adds ${name} as ${now.status || "no status"}, not Draft`);
      continue;
    }
    const was = frontMatter(before);
    if ((now.lane ?? "") !== (was.lane ?? "") || (now.merge || OWNER) !== (was.merge || OWNER)) owner.push(`changes the lane or merge level of ${name}`);
    if (now.plan_status === "approved" && was.plan_status !== "approved") owner.push(`approves the plan of ${name}`);
    if (criteria(after) !== criteria(before)) owner.push(`changes the acceptance criteria of ${name}`);
    if (now.status !== was.status) {
      if (now.status === "Done") finishes.push({ name, id: now.id, ...pick(frontMatter(main ?? before)) });
      else owner.push(`sets ${name} to ${now.status}`);
    }
  }
  return { finishes, owner };
}
const pick = (fm) => ({ title: fm.title ?? "", lane: fm.lane ?? "", merge: fm.merge || OWNER, planStatus: fm.plan_status ?? "none", status: fm.status ?? "" });

/**
 * The check runs that count, of those on a commit: only each workflow's newest
 * run's. Adding a label starts CI again on the same commit and cancels the run
 * before it, whose red marks stay there for good. A run that skipped itself
 * replaces nothing. A push and a label at the same moment start two runs, and
 * GitHub may cancel the one with the higher number (PR #693): the other counts.
 * Not with the label e2e:full: a run reads its labels as it starts, so the one
 * left may be the push's, without the full browser suite the label asked for.
 *   checkRuns  GitHub's check runs; workflowRuns  its workflow runs on the commit
 *   labels     the pull request's label names
 */
export function currentChecks(checkRuns, workflowRuns, labels = []) {
  const key = (r) => `${r.workflow_id} ${r.event}`;
  const together = (a, b) => Math.abs(Date.parse(a.created_at) - Date.parse(b.created_at)) < 60_000;
  const lostToTwin = (r) => !labels.includes(FULL_E2E_LABEL) && r.conclusion === "cancelled" && workflowRuns.some((o) => key(o) === key(r) && !["skipped", "cancelled"].includes(o.conclusion) && together(o, r));
  const newest = new Map();
  for (const r of workflowRuns) {
    if (r.conclusion !== "skipped" && !lostToTwin(r) && !(newest.get(key(r))?.id > r.id)) newest.set(key(r), r);
  }
  const replaced = new Set(workflowRuns.filter((r) => newest.has(key(r)) && newest.get(key(r)) !== r).map((r) => r.check_suite_id));
  return checkRuns.filter((c) => !replaced.has(c.check_suite?.id));
}

// GitHub finds a workflow's runs by branch name, and a fork may name its branch
// `main` or after a task. The next two keep only this repository's own runs.
/**
 * Main's newest CI run that says something, or null. One that a newer push
 * overtook is cancelled and says nothing, and one still on its first try doesn't
 * yet. One that is run again counts from the start: it had failed, and an older
 * green run mustn't speak for main meanwhile.
 */
export function mainRun(runs, repo) {
  const own = runs.filter((r) => ["push", "schedule"].includes(r.event) && r.head_repository?.full_name === repo);
  const says = own.filter((r) => r.run_attempt > 1 || (r.status === "completed" && r.conclusion !== "cancelled"));
  return says.sort((a, b) => b.id - a.id)[0] ?? null;
}
/** What that run came to: GitHub's conclusion, "running again", or null without one. */
export function mainConclusion(runs, repo) {
  const run = mainRun(runs, repo);
  if (!run) return null;
  return run.status === "completed" ? run.conclusion : "running again";
}
/** The newest run of Claude's review on a branch, or null. One that a label made skip itself is no review. */
export function newestReview(runs, repo) {
  const own = runs.filter((r) => r.event === "pull_request" && r.head_repository?.full_name === repo && !["skipped", "cancelled"].includes(r.conclusion));
  return own.sort((a, b) => b.id - a.id)[0] ?? null;
}

/** Git's arguments for a patch's id: line numbers are ignored, so a clean rebase keeps it, and spaces count (--stable drops them). */
export const PATCH_ID = ["patch-id", "--verbatim"];

/** The review workflow's step that fails unless Claude read the change. Without the Claude token the job skips it and is green. */
export const REVIEW_STEP = "Check the review ran";
/** Whether a review run's jobs show that Claude reviewed. */
export function reviewRan(jobs) {
  return jobs.some((j) => j.name === "review" && (j.steps ?? []).some((s) => s.name === REVIEW_STEP && s.conclusion === "success"));
}

/** Why a pull request, read again just before its merge, is no longer the one that was judged; null when it is. */
export function changedSince(judged, now) {
  if (now.state !== "open") return "it was closed";
  if (now.head.sha !== judged.head.sha) return "it got a new push";
  if (now.base.ref !== judged.base.ref) return "its base changed";
  if (now.title !== judged.title) return "its title changed";
  if (now.draft) return "it became a draft";
  if (now.labels.some((l) => l.name === LABELS.hold)) return "it got the label hold";
  return null;
}

/**
 * A commit status as a check. Vercel's free plan makes 100 deployments a day.
 * Past that, `Preview` waits with no link to a build (preview-deploy.mjs), and
 * that is "limited", not "pending": it can take hours, and nothing is running.
 *
 * Vercel's own status doesn't count, either way. `Preview` follows the same
 * build to its end, and a refusal from before Vercel stopped deploying branches
 * by itself stays red on its head for good.
 */
export function statusCheck({ context, state, target_url: url = null }) {
  if (context === "Vercel") return { name: context, state: "skipped" };
  return { name: context, state: context === PREVIEW_CONTEXT && waitsForRoom({ state, url }) ? "limited" : state };
}

/** The highest level at which a fix for a red main merges itself (D-298). */
const FIX_LEVEL = 2;

/** Checks that must be there and green, by name. `review` is judged on its own. */
const REQUIRED = ["check", PREVIEW_CONTEXT];
const GREEN = new Set(["success", "neutral", "skipped"]);

/**
 * The verdict on one pull request: `{ merge, level, reasons }`, each reason
 * `{ kind, text }`. Kind "owner" means it never merges by itself as it is;
 * "wait" means it may, once that has passed or been fixed.
 *   pr          { title, draft, base, sameRepo, labels, branch }
 *   files       paths changed since the branch point, both names of a move
 *   migrations  { path, status, sql } for each drizzle/*.sql it touches
 *   views       etl/views.sql as { before, after }, or null when it isn't touched
 *   roadmap     the same for the roadmap
 *   tasks       see readTasks
 *   checks      { name, state } for each check run and status on the head:
 *               "success", "neutral", "skipped", "pending", "limited" (see
 *               statusCheck) or anything else
 *   review      { state: "covers" | "running" | "failed" | "stale" | "none" }
 *   openThreads review threads not resolved
 *   drift       { update, reasons } from branch-drift.mjs and `behind`, how many
 *               commits main has that it doesn't, or null if unknown
 *   mainCi      what main's newest CI run came to (mainConclusion)
 *   weakened    for a fix of a red main: the tests it takes out or weakens
 *   unreviewed  self-merged pull requests waiting for the owner's look
 *   dependabot  null, or for a pull request Dependabot opened (D-289):
 *               { on, commits, manifest, lock, published, now }. `on` is
 *               whether UPKEEP is on; the rest is dependency-gate.mjs's. It
 *               finishes no task and Claude can't review it (GitHub gives its
 *               runs no secret), so its own rules stand in for both.
 *
 * Green main or not (D-298): a pull request that holds main's tip and passed
 * every area of the browser suite on it has shown that main is green with it.
 * So a red main doesn't hold it up, and the one that fixes main can merge.
 * `full` in the verdict: every area passed on this head.
 */
export function verdict({ pr, files, migrations, views, roadmap, tasks, checks: ran, review, openThreads, drift, mainCi, unreviewed, weakened = [], dependabot = null }) {
  const reasons = [];
  // `code` is for the lane script, which acts on it (scripts/lib/lane.mjs prStep).
  const owner = (text) => reasons.push({ kind: "owner", code: "owner", text });
  const wait = (code, text) => reasons.push({ kind: "wait", code, text });

  if (!pr.sameRepo) owner("it comes from a fork");
  if (pr.base !== "main") owner(`it merges into ${pr.base}, not main`);
  if (pr.labels.includes(LABELS.hold)) owner("it has the label hold");
  if (files.length === 0) owner("it changes no file the gate can see");

  const { level, owner: ownerPaths } = dependabot ? { level: 0, owner: [] } : filesLevel(files);
  for (const { path, why } of ownerPaths) owner(`\`${path}\` is ${why}`);
  for (const m of migrations) {
    if (m.status !== "A") owner(`\`${m.path}\` is a migration main already has`);
    else for (const s of notAdditive(m.sql).slice(0, 3)) owner(`\`${m.path}\` does more than add: \`${s.slice(0, 80)}\``);
  }
  if (views) for (const s of viewsBeyond(views.before, views.after).slice(0, 3)) owner(`\`etl/views.sql\` gains more than a view: \`${s.slice(0, 80)}\``);
  if (roadmap && checks(roadmap.before).join("\n") !== checks(roadmap.after).join("\n")) owner("it changes a **Check:** in the roadmap");

  const { finishes, owner: taskChanges } = readTasks(tasks);
  taskChanges.forEach((t) => owner(`it ${t}`));
  if (dependabot) {
    if (!dependabot.on) owner("the repo variable UPKEEP isn't `on`");
    notDependabots(dependabot.commits).forEach(owner);
    const { problems, releases } = dependencyChange({ files, manifest: dependabot.manifest, lock: dependabot.lock });
    problems.forEach(owner);
    const said = releaseProblems(releases, dependabot.published, dependabot.now);
    said.owner.forEach(owner);
    // The registry is only asked about a pull request that has passed the rest.
    if (reasons.length === 0) said.wait.forEach((text) => wait("release-age", text));
  } else if (finishes.length === 0 && FIX_MAIN.test(pr.branch ?? "") && mainCi !== "success") {
    // It finishes no task, so nobody approved a level for it: this one stands in.
    const no = (text) => reasons.push({ kind: "owner", code: "no-task", text });
    if (level > FIX_LEVEL) no(`it fixes main and is level ${level}; a fix merges itself up to level ${FIX_LEVEL}`);
    for (const path of weakened) no(`it takes a test out of \`${path}\`, or makes one check less`);
  } else if (finishes.length === 0) {
    reasons.push({ kind: "owner", code: "no-task", text: "it finishes no task, so no merge level was approved for it" });
  } else if (finishes.length > 1) {
    owner(`it finishes ${finishes.length} tasks; a lane does one at a time`);
  } else {
    const [task] = finishes;
    if (!["Ready", "In progress"].includes(task.status)) owner(`${task.id} is ${task.status || "without a status"} on main, not Ready`);
    if (task.merge === OWNER || !/^[1-4]$/.test(task.merge)) owner(`${task.id} is \`merge: ${task.merge}\` on main`);
    else if (level > Number(task.merge)) owner(`it is level ${level}, and ${task.id} may merge itself up to level ${task.merge}`);
    if (!task.lane) owner(`${task.id} is in no lane`);
    const wanted = roadmapId(task.title);
    if (!wanted || roadmapId(pr.title) !== wanted) owner(`its title doesn't name ${task.id}'s roadmap entry`);
    if (level === 4 && task.planStatus !== "approved") owner(`it is level 4, and you haven't approved ${task.id}'s plan on main`);
  }

  if (pr.draft) wait("draft", "it is a draft");
  const byName = ran.filter((c) => c.name !== GATE_CHECK);
  for (const name of REQUIRED) if (!byName.some((c) => c.name === name && c.state !== "skipped")) wait("missing", `\`${name}\` hasn't reported`);
  const pending = byName.filter((c) => c.state === "pending").map((c) => c.name);
  const red = byName.filter((c) => !["pending", "limited"].includes(c.state) && !GREEN.has(c.state)).map((c) => c.name);
  if (pending.length) wait("pending", `still running: ${[...new Set(pending)].join(", ")}`);
  if (byName.some((c) => c.state === "limited")) wait("preview-limit", "Vercel has reached its daily limit of deployments");
  if (red.length) wait("red", `failed: ${[...new Set(red)].join(", ")}`);
  if (!dependabot && review.state !== "covers") {
    wait(
      `review-${["running", "failed", "stale"].includes(review.state) ? review.state : "none"}`,
      {
        running: "Claude's review is still running",
        failed: "Claude's review failed; run the job again",
        stale: "the code changed after Claude's review; add `review:again`",
      }[review.state] ?? "Claude's review hasn't run",
    );
  }
  if (openThreads > 0) wait("threads", `${openThreads} review thread${openThreads === 1 ? " is" : "s are"} open`);
  if (!drift) wait("no-drift", "the gate couldn't compare it with main");
  else if (drift.update) wait("drift", `it needs main first: ${drift.reasons.join("; ")}`);
  const full = !red.length && !pending.length && coveredAreas(byName.map((c) => ({ name: c.name, conclusion: c.state }))) === "every";
  if (mainCi !== "success" && !(full && drift?.behind === 0)) wait("main", `main's newest finished CI run is ${mainCi ?? "unknown"}`);
  if (unreviewed >= UNREVIEWED_LIMIT) wait("unreviewed", `${unreviewed} merged pull requests are waiting for your look (limit ${UNREVIEWED_LIMIT})`);

  return { merge: reasons.length === 0, level, reasons, ...(full && { full }), ...(dependabot && { dependencies: true }) };
}

/** The verdict in words: a check run's title and summary. */
export function describe({ merge, level, reasons, dependencies = false }, mode) {
  const what = dependencies ? "small dependency updates" : `level ${level}`;
  const owner = reasons.filter((r) => r.kind === "owner");
  const wait = reasons.filter((r) => r.kind === "wait");
  let title;
  if (merge) title = `${mode === "on" ? "Merging" : "Would merge"} (${what})`;
  else if (owner.length) title = "You merge this one";
  else title = `Waiting (${what}): ${wait[0].text}`;
  const list = (rs) => rs.map((r) => `- ${r.text}`);
  const summary = [
    dependencies ? "Judged as a dependency update by Dependabot." : `Level by its paths: ${level || "none"}.`,
    ...(owner.length ? ["", "**Why it doesn't merge itself:**", ...list(owner)] : []),
    ...(wait.length ? ["", "**Not passed yet:**", ...list(wait)] : []),
    "",
    `The gate is ${mode === "on" ? "on" : "only reporting: it merges nothing"}. The rules: docs/AUTO-MERGE.md.`,
  ].join("\n");
  return { title: title.length > 200 ? `${title.slice(0, 197)}...` : title, summary };
}
