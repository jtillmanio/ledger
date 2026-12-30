// The Claude jobs of upkeep (D-293, D-295, docs/UPKEEP.md § Claude jobs): when
// one is due, what it works on and what its PR may not do. What its session is
// told is upkeep-prompts.mjs. A job runs in a lane, between two tasks, and goes
// through the same steps as a task (./lane-runner.mjs). scripts/lane.mjs gives this GitHub and the record on
// the PC; test/upkeep-jobs.test.ts gives it pretend ones.
//
// The record, .claude/state/upkeep.json: { runs: [{ job, at, sha, lane, pr?, ended? }] }.
// `ended`: merged, nothing (it found nothing to change), closed, skipped, or
// switched-off. What a lane didn't see end is looked up by its PR.
import { section } from "./lane-issues.mjs";
import { frontMatter } from "./merge-gate.mjs";
import { entriesOf, slowdownsOf, upkeepIssue } from "./upkeep-issue.mjs";
import { MOST, MOST_TASKS, REPORTS, appPrompt, architecturePrompt, cleanupPrompt, debtPrompt, docsPrompt, lanesPrompt, speedPrompt } from "./upkeep-prompts.mjs";

const DAY = 86_400_000;

/**
 * `every`: days from one start to the next; `soon`: days after a slowdown was
 * reported. `prefix`: how its branches start, which is how its open PR is found.
 */
export const JOBS = {
  cleanup: { every: 14, title: "Upkeep: cleanup", prefix: "chore/upkeep-cleanup-", prompt: cleanupPrompt },
  docs: { every: 30, title: "Upkeep: docs check", prefix: "docs/upkeep-check-", prompt: docsPrompt },
  debt: { every: 30, title: "Upkeep: technical debt and weak tests", prefix: "docs/upkeep-debt-", prompt: debtPrompt },
  speed: { every: 30, soon: 14, title: "Upkeep: speed of CI and local development", prefix: "chore/upkeep-speed-", prompt: speedPrompt },
  lanes: { every: 30, title: "Upkeep: lane review", prefix: "docs/upkeep-lanes-", prompt: lanesPrompt },
  app: { every: 30, title: "Upkeep: app speed", prefix: "docs/upkeep-app-", prompt: appPrompt },
  architecture: { every: 90, title: "Upkeep: architecture", prefix: "docs/upkeep-architecture-", prompt: architecturePrompt },
};
/** Starts in any seven days, over all jobs. */
const A_WEEK = 2;
/** The lane a job runs in when it is started without one. It holds no tasks. */
export const UPKEEP_LANE = "upkeep";

const idOf = (job) => `upkeep-${job}`;
const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const byHand = (job) => `npm run lane -- --job ${job}`;

// ---- When --------------------------------------------------------------------

/**
 * Why a job doesn't start now, or null when it may. `asked`: the owner started
 * it by hand, so only an open PR of its own holds it back. `endOf(run)` is how
 * a run ended, or null; `open` is the job's open PR, or undefined; `sooner()`
 * says whether something calls for it before its usual time.
 */
export function heldBack({ job, runs, open, endOf, now, asked = false, sooner = () => false }) {
  if (open) return `its last PR, #${open.number}, still waits for you`;
  if (asked) return null;
  const own = runs.filter((r) => r.job === job);
  // The owner sees each job work once before it may start by itself.
  if (!own.some((r) => ["merged", "nothing"].includes(endOf(r)))) return `you start its first run by hand: ${byHand(job)}`;
  const next = own.at(-1).at + JOBS[job].every * DAY;
  const early = JOBS[job].soon && now >= own.at(-1).at + JOBS[job].soon * DAY;
  if (now < next && !(early && sooner())) return `not due until ${day(next)}`;
  if (runs.filter((r) => now - r.at < 7 * DAY).length >= A_WEEK) return `${A_WEEK} jobs already started in the last seven days`;
  return null;
}

// ---- What cleanup works on ---------------------------------------------------

/** What cleanup removes. A package or command that is missing has to be added, and that is the owner's. */
const REMOVES = new Set(["file", "export", "type", "script", "route", "package", "environment variable"]);
const inDb = (path) => path.startsWith("src/db/");

/** Whether every task of the `split` lane is Done on main. No such task at all is no proof of it. */
export function splitDone(tasks) {
  const split = tasks.filter((t) => t.lane === "split");
  return split.length > 0 && split.every((t) => t.status === "Done");
}

/** The Upkeep issue's entries, sorted into the ones cleanup takes and the ones it leaves, each with why. */
export function cleanupWork(body, { dbFree }) {
  const take = [], leave = [];
  for (const e of entriesOf(body)) {
    const why = !REMOVES.has(e.kind) ? "something has to be added, which is yours to decide"
      : e.where.includes(".env.example") ? "a session never opens an .env file, so it is yours"
      : !dbFree && [e.name, ...e.where].some(inDb) ? "src/db is left alone until the split lane has finished"
      : take.length >= MOST ? `at most ${MOST} in one PR, so it is for the next run`
      : null;
    if (why) leave.push({ ...e, why });
    else take.push(e);
  }
  return { take, leave };
}

// ---- What a job's PR may not do ----------------------------------------------

const TEST_FILE = /^test\/|^etl\/test_|\.test\.tsx?$/;
const TEST_CASE = /^\s*(?:(?:it|test|describe)(?:\.\w+)*\s*\(|(?:async )?def test_)/;
/** The lines a file's patch takes out (`-`) or puts in (`+`). */
const lines = (file, sign) => (file.patch ?? "").split("\n").filter((l) => l.startsWith(sign)).map((l) => l.slice(1));

/** The test files a PR deletes tests from, by GitHub's list of its files. A patch too big for GitHub to show counts. */
export function testsTaken(files) {
  return files.filter((f) => {
    const was = f.previous_filename ?? f.filename;
    if (!TEST_FILE.test(was)) return false;
    if (f.status === "removed" || !TEST_FILE.test(f.filename)) return true;
    const cases = (sign) => lines(f, sign).filter((l) => TEST_CASE.test(l)).length;
    return f.patch === undefined ? f.deletions > 0 : cases("-") > cases("+");
  }).map((f) => f.previous_filename ?? f.filename);
}

/** What the speed job never touches: what runs by itself with the owner's rights, or decides what may merge. */
const GUARDED = /^scripts\/(?:lib\/)?(?:lane|merge-gate|upkeep|dependency-gate|claude-review|release|backup|preview|vercel|neon|calibre|db-refresh|testdb|sql)/;
const TASK = /^docs\/tasks\/TASK-\d+-[\w.-]+\.md$/;
const LISTS = ["docs/05-roadmap.md", "docs/06-tasklist.md"];

/** What is wrong with the new tasks a PR brings. It may only add: files, entries and rows. */
function newTaskFaults(files) {
  const tasks = files.filter((f) => TASK.test(f.filename));
  const said = (list, why) => list.map((f) => `\`${f.filename}\`: ${why}`);
  const added = tasks.filter((f) => f.status === "added");
  const front = (f) => frontMatter(lines(f, "+").join("\n"));
  const lists = files.filter((f) => LISTS.includes(f.filename));
  return [
    ...said(tasks.filter((f) => f.status !== "added"), "a job changes no task that exists, its `lane` and `merge` included"),
    ...(added.length > MOST_TASKS ? [`it brings ${added.length} new tasks, and ${MOST_TASKS} is the most. Leave out the least useful ones, with their entries and rows`] : []),
    ...said(added.filter((f) => f.patch === undefined), "it is too long for GitHub to show, so it can't be checked"),
    ...said(added.filter((f) => f.patch !== undefined && (!["Ready", "Draft"].includes(front(f).status) || (front(f).plan_status || "none") !== "none")), "a new task is `Ready` or `Draft`, with `plan_status: none`"),
    ...said(lists.filter((f) => f.patch === undefined || f.status !== "modified" || lines(f, "-").length > 0), "a job only adds here, and changes no line that is there"),
    ...said(lists.filter((f) => lines(f, "+").some((l) => /[☑✅◐]/.test(l))), "a new entry has no tick"),
  ];
}

/** What a job's PR changes and may not. `answered`: the owner has replied about it, so tests may go. */
export function notAllowed({ job, files, dbFree, answered }) {
  const paths = [...new Set(files.flatMap((f) => [f.filename, f.previous_filename ?? f.filename]))];
  const said = (list, why) => list.map((p) => `\`${p}\`: ${why}`);
  const only = (allowed, why) => said(paths.filter((p) => !allowed(p)), why);
  const tests = said(answered ? [] : testsTaken(files), "it deletes a test, which waits for the owner. Put the test back, and list it under **Tests to delete**");
  switch (job) {
    case "docs": {
      const roadmap = files.filter((f) => f.filename === "docs/05-roadmap.md" && (f.patch === undefined || [...lines(f, "-"), ...lines(f, "+")].some((l) => /\*\*Check:\*\*|[☐☑◐]/.test(l))));
      return [
        ...only((p) => /^docs\/|^[^/]+\.md$/.test(p), "the docs check changes only `docs/` and the Markdown files in the root"),
        ...said(paths.filter((p) => /^docs\/(?:review|tasks|archive)\//.test(p)), "the docs check leaves decisions, reviews, tasks and the archive as they are"),
        ...said(roadmap.map((f) => f.filename), "the docs check changes no **Check:** and no tick"),
      ];
    }
    case "debt":
      return [...only((p) => TASK.test(p) || LISTS.includes(p), "this job brings only new tasks, with their roadmap entries and rows"), ...newTaskFaults(files)];
    case "app":
      return [...only((p) => p === REPORTS.app || TASK.test(p) || LISTS.includes(p), `this job changes only \`${REPORTS.app}\`, and brings new tasks`), ...newTaskFaults(files)];
    case "lanes":
    case "architecture":
      return only((p) => p === REPORTS[job], `this job changes only \`${REPORTS[job]}\`: it proposes, and builds nothing`);
    case "speed":
      return [
        ...said(paths.filter((p) => /^(?:src|drizzle|etl|design|public|backups|seed|\.claude|docs\/(?:review|tasks|archive))\//.test(p) || GUARDED.test(p) || (p.startsWith(".github/") && p !== ".github/workflows/ci.yml" && !p.startsWith(".github/actions/"))), "the speed job leaves this alone. Put the idea under **Follow-ups**"),
        ...tests,
      ];
    default:
      return [
        ...said(dbFree ? [] : paths.filter(inDb), "cleanup leaves `src/db` alone until the split lane has finished"),
        ...said(paths.filter((p) => p === "src/db/schema.ts" || p === "etl/views.sql" || p.startsWith("drizzle/")), "cleanup never changes the database"),
        ...tests,
      ];
  }
}

// ---- What the last run left --------------------------------------------------

const LONGEST = 300;
/** The follow-ups of a job's last PR that nothing else tracks: its next run gets them back. */
export function leftoversOf(body) {
  const items = [];
  for (const line of section(body, "Follow-ups").split("\n")) {
    if (/^[-*] /.test(line)) items.push(line.slice(2).trim());
    else if (items.length && line.trim()) items.push(`${items.pop()} ${line.trim()}`);
  }
  return items.filter((i) => /→\s*not tracked\b/i.test(i)).slice(0, MOST).map((i) => (i.length > LONGEST ? `${i.slice(0, LONGEST).trimEnd()}…` : i));
}

// ---- With GitHub and the record ----------------------------------------------

/**
 * `io`: { repo, api, pages, now, read, write, tasksOnMain, mainSha, otherLane, numbers }.
 * `read` and `write` are the record's, `otherLane()` names another lane that
 * runs now, or null, and `numbers()` is what the lanes took (lane-digest.mjs). Only `start`, `opened` and `ended` write.
 */
export function upkeepJobs(io) {
  const at = `repos/${io.repo}`;
  const runs = () => io.read()?.runs ?? [];

  function on() {
    try {
      return io.api(`${at}/actions/variables/UPKEEP`).value === "on";
    } catch (e) {
      if (/HTTP 404/.test(e.message)) return false;
      throw e;
    }
  }

  /** How a run ended. The owner can still merge the PR of one the lane let go, so that is looked up. */
  function endOf(run) {
    if (!run.pr || ["merged", "nothing", "closed"].includes(run.ended)) return run.ended ?? null;
    const pr = io.api(`${at}/pulls/${run.pr}`);
    return pr.merged ? "merged" : pr.state === "closed" ? "closed" : (run.ended ?? null);
  }

  /** The Upkeep issue's text, as only the workflow wrote it: `{ body }`, or `{ why }` it can't be used. No comment is ever read. */
  function readIssue() {
    // Not a search: GitHub's finds none of an app's issues (scripts/upkeep.mjs).
    const found = upkeepIssue(io.pages(`${at}/issues?state=open&creator=github-actions%5Bbot%5D`));
    if (!found) return { why: "there is no open Upkeep issue, so nothing to clean up" };
    const [owner, name] = io.repo.split("/");
    const query = "query($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { issue(number: $number) { body lastEditedAt editor { login } } } }";
    const issue = io.api("graphql", { method: "POST", body: { query, variables: { owner, name, number: found.number } } }).data.repository.issue;
    if (issue.lastEditedAt && issue.editor?.login !== "github-actions") return { why: `someone other than the workflow last edited the Upkeep issue #${found.number}. Its next run writes the text again` };
    return { body: issue.body };
  }

  /** The last run of a job that went well, or undefined. */
  const lastGood = (job) => runs().findLast((r) => r.job === job && ["merged", "nothing"].includes(endOf(r)));
  /** What the last merged PR of a job left. One that found nothing had no PR, so the one before it counts. */
  function leftovers(job) {
    const last = runs().findLast((r) => r.job === job && r.pr && endOf(r) === "merged");
    return last ? leftoversOf(io.api(`${at}/pulls/${last.pr}`).body) : [];
  }

  /** What a job would work on: `{ why }` when there is nothing. */
  function work(job, issueText) {
    const about = { since: lastGood(job)?.sha ?? null, leftovers: leftovers(job) };
    if (job === "speed") return { ...about, slow: slowdownsOf(issueText().body ?? ""), numbers: io.numbers() };
    if (job === "lanes") return { ...about, numbers: io.numbers() };
    if (job !== "cleanup") return about;
    const { why, body } = issueText();
    if (why) return { why, leave: [] };
    const dbFree = splitDone(io.tasksOnMain());
    const { take, leave } = cleanupWork(body, { dbFree });
    return { leftovers: about.leftovers, dbFree, take, leave, why: take.length ? null : "the Upkeep issue holds nothing it may clean up now" };
  }

  /** Every job, or the one asked for by hand: `{ job, why, overdue, ... }`. `why` is null when it may start now. */
  function look(asked = null) {
    const names = asked ? [asked] : Object.keys(JOBS);
    if (!on()) return names.map((job) => ({ job, why: "the repo variable UPKEEP isn't `on`" }));
    const other = io.otherLane();
    const open = io.pages(`${at}/pulls?state=open`).filter((p) => p.head.repo?.full_name === io.repo);
    const all = runs();
    // Read once at most, and only when a job needs it.
    let issue;
    const issueText = () => (issue ??= readIssue());
    const sooner = () => slowdownsOf(issueText().body ?? "").length > 0;
    return names.map((job) => {
      const last = all.findLast((r) => r.job === job);
      const about = { job, overdue: last ? io.now() - last.at - JOBS[job].every * DAY : 0 };
      const why = heldBack({ job, runs: all, open: open.find((p) => p.head.ref.startsWith(JOBS[job].prefix)), endOf, now: io.now(), asked: Boolean(asked), sooner })
        ?? (other ? `the lane ${other} is running, and upkeep never runs beside another lane` : null);
      // Asked for by hand, it also says what it would work on: that is the dry run.
      const its = asked || !why ? work(job, issueText) : {};
      return { ...about, ...its, ready: Boolean(asked || !why) && !its.why, why: [why, its.why].filter(Boolean).join("; and ") || null };
    });
  }

  /** The job to start now, or null: the most overdue one. */
  const due = () => look().filter((j) => !j.why).sort((a, b) => b.overdue - a.overdue)[0] ?? null;

  /** A job as the lane holds it, in the shape of a task. Its plan needs no gate: the owner merges what comes of it. */
  function held({ job, ...about }) {
    const today = day(io.now());
    const before = runs().filter((r) => r.job === job && day(r.at) === today).length;
    const branch = `${JOBS[job].prefix}${today}${before ? `-${before + 1}` : ""}`;
    return {
      id: idOf(job), upkeep: job, title: JOBS[job].title, status: "Ready", lane: UPKEEP_LANE, merge: "owner", planStatus: "approved", dependsOn: [], branch,
      taskModel: "opus", phase: "todo", fixes: 0, reviews: { count: 0, at: 0 },
      prompt: JOBS[job].prompt({ branch, ...about }),
    };
  }

  const change = (job, what) => {
    const all = runs();
    const last = all.findLast((r) => r.job === job);
    if (last) io.write({ runs: all.map((r) => (r === last ? { ...r, ...what } : r)) });
  };

  return {
    on, look, due, held,
    start(found, lane) {
      const task = held(found);
      io.write({ runs: [...runs(), { job: found.job, at: io.now(), sha: io.mainSha(), lane }] });
      return task;
    },
    opened: (job, pr) => change(job, { pr }),
    ended: (job, how) => change(job, { ended: how }),
    /** What a job's PR does that it may not, and the tests it deletes. */
    check({ upkeep: job, answered }, pr) {
      const files = io.pages(`${at}/pulls/${pr}/files`);
      return { problems: notAllowed({ job, files, dbFree: splitDone(io.tasksOnMain()), answered: Boolean(answered) }), tests: testsTaken(files) };
    },
  };
}

/** The jobs as `npm run lane` lists them. With `full`, a dry run of one: also what its session would be told, though it is held back now. */
export function describeJobs(jobs, { held, full }) {
  return jobs.flatMap((j) => [
    `  ${j.job}: ${j.why ? `doesn't start: ${j.why}` : `${full ? "can start now" : "due, so it starts at a lane's next gap between two tasks"}, on ${held(j).branch}`}`,
    ...(j.leave ?? []).map((e) => `    leaves ${e.name}: ${e.why}`),
    ...(full && j.ready ? ["", "What its session would be told:", "", held(j).prompt] : []),
  ]);
}
