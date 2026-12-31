// A lane's flow (D-287, docs/AUTO-MERGE.md § How a lane runs): what happens to
// a task from its plan to its merge, and to the lane between tasks. It touches
// nothing itself: `io` is GitHub, git, the sessions and the clock, real ones in
// scripts/lane.mjs and pretend ones in test/lane-runner.test.ts. The single
// decisions are in ./lane.mjs.
//
// `state` is saved after every step and holds everything, so a lane that was
// stopped anywhere goes on from there. A task in hand is in one phase:
//   todo      not begun, or planned and waiting to be built
//   working   a session has it
//   pr        its PR is open. With an issue in `ask`, only the owner can merge it
//   asking    a question in `ask` waits for the owner
// `on` is the branch its session works on: the task's own, or the one the
// session made for a plan's or a drawing's PR.
//
// An upkeep job (`upkeep`, docs/UPKEEP.md) is held like a task whose PR only the
// owner merges. It starts between two tasks. So is a fix of a red main (`mends`,
// D-298), which goes before everything else. These two may end in "nothing".
//
// Started by `--next` (`run`, lane-order.mjs), it leaves between two tasks when
// another lane has something to do, and waits here when none has.
import { randomUUID } from "node:crypto";
import { leaks, marker, section, statusBody, ZONE } from "./lane-issues.mjs";
import { MAX_FIXES, answerPrompt, asksToMeasure, backoff, brief, cannotStart, fixMainPrompt, fixPrompt, isParked, isStop, laneList, laneProgress, ownerApprovesPlan, ownerSaid, pausing, pickTask, planPrompt, prStep, resumePrompt, sharesSession, stopAsked, takeoverPrompt, workPrompt } from "./lane.mjs";
import { reachOwner } from "./lane-ask.mjs";
import { stopsOf, unreviewed } from "./lane-order.mjs";
import { FIX_MAIN } from "./ci-scope.mjs";
import { UNREVIEWED_LIMIT, mainRun } from "./merge-gate.mjs";
import { UPKEEP_LANE } from "./upkeep-jobs.mjs";
import { measureStep } from "./upkeep-measure.mjs";
import { measuredPrompt, timesPrompt } from "./upkeep-prompts.mjs";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const POLL = 2 * MINUTE;
const CHECK_IN = 20 * MINUTE;
/** A task's notes on the Lanes issue: the latest and five before it. */
const STEPS = 6;
/** Fixes of main started one after another, with no green main between them, before the owner is told. */
const MAX_MENDS = 2;
/** How long GitHub may take to show the CI run of a merge, or of a run started again. */
const SHOWS_UP = 10 * MINUTE;

export const newState = (lane) => ({ lane, tasks: {}, skipped: [], finished: [], past: [], told: {}, last: null, comment: null });

/**
 * Notes in a lane's state that it starts now. A task the owner skipped gets
 * another chance, but not when a `--next` run comes back to the lane.
 */
export function beginLane(state, { account, pid, now, run = null }) {
  const back = run !== null && state.run === run.started;
  return Object.assign(state, { account, pid, started: now, finishedBefore: state.finished.length, skipped: back ? state.skipped : [], run: run?.started ?? null });
}

const when = (ms) => new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: ZONE }).format(new Date(ms));
const limitNote = (until) => `Waiting for the usage limit to reset, ${when(until)}`;
const spentNote = (ms) => (ms < MINUTE ? "" : `, ${ms < HOUR ? "" : `${Math.floor(ms / HOUR)}h `}${Math.floor((ms % HOUR) / MINUTE)}m on this task`);
const working = (held) => (held.job === "plan" ? "Planning" : held.mends ? "Fixing main" : held.upkeep ? "Working" : "Building");
/** What a round of fixes is about: a failed check first. */
const fixing = (reasons) => (reasons.some((r) => r.code === "red") ? "Fixing CI" : reasons.some((r) => r.code === "threads") ? "Fixing the review's findings" : "Bringing the PR up to date");
const count = (held, what) => (held.tally = { ...held.tally, [what]: (held.tally?.[what] ?? 0) + 1 });
const bullets = (reasons) => reasons.map((r) => `- ${r.text}`).join("\n");

/**
 * What the issue for a PR only the owner can merge says. Merging one that
 * finishes its task accepts the task too, so the checks left to the owner come
 * first. A plan's or a drawing's PR finishes none.
 */
function mergeText(held, pr, reasons, deleted = []) {
  const accepts = !held.mends && !reasons.some((r) => r.code === "no-task");
  const body = (pr.body ?? "").replace(/<!--[\s\S]*?-->/g, "").replace(/^\s*(?:\d+\.|-)\s*$/gm, "");
  const waits = held.upkeep && section(body, "Tests to delete");
  const byHand = accepts && (section(body, "Manual verification (owner)") || section(body, "Manual verification"));
  // Its page times can only come from a preview, and each run takes the owner's yes (D-158).
  const measure = held.upkeep === "app" ? `\n3. Reply \`measure\`, and the lane has the pages of a preview of this PR measured (one Vercel deployment and one Lighthouse run, never production). The report then comes back here with the times` : "";
  return [
    held.why || held.summary,
    ...(held.note ? [held.note] : []),
    `**#${held.pr} is ready, and only you can merge it:**`,
    bullets(reasons),
    ...(byHand ? ["**Check by hand before you merge:**", byHand] : []),
    ...(deleted.length ? ["**It deletes tests in:**", deleted.map((f) => `- \`${f}\``).join("\n")] : []),
    ...(waits ? ["**Tests it would also delete, if you name them in a reply:**", waits] : []),
    `1. Merge #${held.pr}${accepts ? ". That also accepts the task, so it is Done, and the lane goes on" : ", and the lane goes on"}\n2. Reply with what to change${measure}`,
  ].join("\n\n");
}

/** The tasks a lane remembers after letting them go, for the lane review: more than a month of them. */
const PAST = 200;
/** How a new session takes over a task that another one began. */
const startOver = (held) => (held.job === "plan" ? planPrompt(held) : takeoverPrompt(held));

export function makeLane(state, io, { lanesIssue, one = false, job = null, run = null } = {}) {
  const { api, pages, say, sleep, now } = io;
  const save = () => io.save(state);
  const owner = io.repo.split("/")[0];
  const at = `repos/${io.repo}`;
  const today = () => new Date(now()).toISOString().slice(0, 10);
  const stamp = () => now().toString(36);
  let shown = { id: null, status: "", latest: "", at: 0 };
  let posted = { key: "", at: 0 };
  /** The upkeep job the owner asked for, until it has started. One this lane already holds is that one. */
  let asked = Object.values(state.tasks).some((h) => h.upkeep === job) ? null : job;
  /** Whether it did anything since it started. */
  let did = false;
  /** In a run: how the lane stands once it has left, and the lanes the owner stopped. */
  let leaving = null;
  let stopped = new Set();

  // ---- Reaching the owner ----------------------------------------------------

  const { ask, tell } = reachOwner(state, io);
  const close = (issue) => api(`${at}/issues/${issue}`, { method: "PATCH", body: { state: "closed" } });

  /** Adds a note to a task's steps. One that holds something private is left out: the whole text is looked at, before it is cut. */
  function step(held, text) {
    const note = leaks(text).length ? "" : brief(text);
    if (note && note !== held.steps?.at(-1)?.text) held.steps = [...(held.steps ?? []), { at: now(), text: note }].slice(-STEPS);
  }

  /** How far the lane is, for its comment. */
  function progress(held) {
    if (state.lane === UPKEEP_LANE) return "";
    const others = Object.values(state.tasks).filter((h) => h.id !== held?.id);
    return laneProgress({
      tasks: io.tasksOnMain(),
      lane: state.lane,
      inHand: Boolean(held),
      parked: others.filter((h) => h.ask?.issue).map((h) => ({ id: h.id, issue: h.ask.issue, said: heard(h) })),
      merged: new Set(state.finished.map((f) => f.id)),
      gone: new Set([...Object.keys(state.tasks), ...state.skipped, ...state.finished.map((f) => f.id)]),
    });
  }

  /**
   * Says how the lane stands: a line in the terminal for each change, and the
   * lane's one comment on the Lanes issue, at most once a minute when something
   * changed and every 20 minutes when nothing did. `note` is a new step of the
   * task, or without a task what the lane waits for.
   */
  function checkIn(held, status, note = "", laneState = "running") {
    const id = held?.id ?? null;
    if (held) {
      // Only while the lane is on it: not while it is parked, or the script is stopped.
      if (shown.id === id) held.spent = (held.spent ?? 0) + now() - shown.at;
      step(held, note);
    }
    const steps = held ? (held.steps ?? []) : note ? [{ at: now(), text: note }] : [];
    const latest = steps.at(-1)?.text ?? "";
    const moved = id !== shown.id || latest !== shown.latest;
    if (moved || status !== shown.status) say([id, status, moved && latest].filter(Boolean).join(" · "));
    shown = { id, status, latest, at: now() };

    const key = JSON.stringify([id, status, latest]);
    if (laneState === "running" && now() - posted.at < (key === posted.key ? CHECK_IN : MINUTE)) return;
    try {
      const about = { lane: state.lane, state: laneState, at: new Date(now()).toISOString(), next: Boolean(run) };
      const full = statusBody({ ...about, task: held ? `${held.title} (${id}${held.pr ? `, PR #${held.pr}` : ""})` : "", status: `${status}${spentNote(held?.spent ?? 0)}`, steps, progress: progress(held) });
      const body = leaks(full).length ? statusBody({ ...about, status }) : full;
      if (state.comment) api(`${at}/issues/comments/${state.comment}`, { method: "PATCH", body: { body } });
      else {
        state.comment = api(`${at}/issues/${lanesIssue}/comments`, { method: "POST", body: { body } }).id;
        save();
      }
      posted = { key, at: now() };
    } catch (e) {
      // The next check-in tries again; two hours of failures raise the alert.
      posted = { key: "", at: 0 };
      if (/issues\/comments\/.*HTTP 404/s.test(e.message)) state.comment = null;
      say(`Couldn't check in: ${e.message}`);
    }
  }

  /** A wait of more than a day is news; a shorter one shows only on the Lanes issue. */
  async function toldLimit(held, until) {
    if (until - now() < 24 * HOUR) return;
    await tell(`limit.${state.lane}.${Math.round(until / HOUR)}`, `Lane ${state.lane} waits for a usage limit until ${when(until)}`, `The account's usage limit is reached, so **${held.title}** waits. The lane goes on by itself after the reset, and nothing is lost.`);
  }

  // ---- Sessions --------------------------------------------------------------

  /**
   * Runs a session until it says how the task stands: it waits out limits and
   * tries again after a crash. `fresh` starts a new session, else the task's
   * own goes on.
   */
  async function session(held, { prompt, model, fresh, doing }) {
    if (fresh || !held.session) Object.assign(held, { session: randomUUID(), begun: false });
    // Its session is gone (another account, a cleared history): a new one needs the whole story.
    if (!fresh && !held.begun) prompt = `${startOver(held)}\n\n${prompt}`;
    Object.assign(held, { doing, phase: "working", model });
    // Noted while it runs too: the lane script may be stopped before the session ends.
    const noteBranch = () => (held.on = io.branch() ?? held.on);
    for (;;) {
      const resume = Boolean(held.begun);
      held.begun = true;
      save();
      checkIn(held, doing);
      const end = await io.runOnce(held, {
        prompt,
        model,
        resume,
        onTick: (watch) => {
          noteBranch();
          if (watch.limitedUntil) void toldLimit(held, watch.limitedUntil);
          checkIn(held, watch.limitedUntil ? limitNote(watch.limitedUntil) : pausing(watch) ? "Running its checks" : doing, watch.note);
        },
      });
      noteBranch();
      if (end.kind === "done") {
        held.crashes = 0;
        return end.outcome;
      }
      if (end.kind === "limit") {
        await toldLimit(held, end.until);
        while (now() < end.until) {
          checkIn(held, limitNote(end.until));
          await sleep(Math.min(MINUTE, end.until - now()));
        }
        prompt = resumePrompt(held, "a usage limit was reached");
      } else if (end.kind === "lost") {
        say("That session is gone; a new one takes over");
        Object.assign(held, { session: randomUUID(), begun: false });
        prompt = `${startOver(held)}\n\n${prompt}`;
      } else {
        held.crashes = (held.crashes ?? 0) + 1;
        count(held, "crashes");
        const wait = backoff(held.crashes);
        say(`${end.why} (${held.crashes})`);
        if (wait === null) {
          held.crashes = 0;
          return {
            outcome: "blocked",
            pr: null,
            summary: "The session failed four times in a row",
            question: `The session for **${held.title}** failed four times in a row. The last time: ${end.why}.\n\nIts work is in the lane's worktree, and its logs are in \`.claude/state/lanes/${state.lane}/\` on the PC.\n\n1. Try again (recommended if this looks like an outage)\n2. Leave the task: close this issue without a reply`,
          };
        }
        step(held, `The session stopped: ${end.why}. It goes on by itself.`);
        await sleep(wait);
        prompt = resumePrompt(held, end.why);
      }
    }
  }

  /** Parks a task on a question. `issue` stays empty until the issue exists, so failing to open it is tried again. */
  function question(held, text, what) {
    count(held, "questions");
    if (held.ask?.issue) close(held.ask.issue);
    held.phase = "asking";
    held.ask = { key: `${state.lane}.${held.id}.${stamp()}`, title: `${held.title} ${what}`, text, issue: null };
    save();
  }

  /** Records what a session ended with: the task then waits for GitHub or for the owner. */
  function settle(held, out) {
    say(`${held.id}: ${out.outcome}. ${out.summary}`);
    held.summary = out.summary;
    step(held, out.summary);
    if (held.upkeep && out.outcome === "nothing") return finishJob(held, "nothing");
    if (held.mends && out.outcome === "nothing") return dropMend(held, `its session found nothing to change here: ${out.summary}`);
    if (out.outcome === "planned") Object.assign(held, { planned: true, phase: "todo" });
    else if (out.outcome === "pr" || out.outcome === "owner-pr") {
      let pr = null;
      try {
        pr = api(`${at}/pulls/${out.pr}`);
      } catch (e) {
        if (!/HTTP 404/.test(e.message)) throw e;
      }
      if (pr?.head.repo?.full_name !== io.repo) question(held, `The session says its work is in #${out.pr}, which is no PR of this repo.\n\n1. Look again (recommended)\n2. Close this issue without a reply to skip the task`, "is stuck");
      else {
        Object.assign(held, { pr: out.pr, why: out.question, phase: "pr", head: null });
        if (held.upkeep) io.jobs.opened(held.upkeep, out.pr);
      }
    } else question(held, out.question || out.summary, out.outcome === "blocked" ? "is blocked" : "has a question");
    save();
  }

  // ---- An upkeep job ---------------------------------------------------------

  /** Lets go of a job, of its open issue, and of its branch when `sha` is all of it or it holds nothing. `how` goes in the record. */
  function finishJob(held, how, sha = null) {
    if (held.ask?.issue) close(held.ask.issue);
    io.jobs.ended(held.upkeep, how);
    say(`${held.title}: ${how}`);
    io.setAside(held.on ?? held.branch);
    if (how === "nothing" || how === "closed") io.leave(held.on ?? held.branch, sha);
    release(held, false);
  }

  /** A session's private note stays on the PC. The issue says only that there is one. */
  async function passOnNote(held) {
    const file = held.upkeep ? io.privateNote(held) : null;
    if (!file) return;
    say(`A private note for you: ${file}`);
    await tell(`note.${held.id}.${stamp()}`, "Upkeep left a note for you on the PC", "It isn't shown here, because this page is public. The lane's window says which file it is in.");
  }

  /** The job to start now, or null. Trouble finding out never holds up the lane's tasks. */
  function nextJob() {
    try {
      if (!asked) return one || state.lane === UPKEEP_LANE ? null : io.jobs.due();
      const [found] = io.jobs.look(asked);
      if (!found.why) return found;
      say(`The upkeep job ${asked} doesn't start: ${found.why}`);
      asked = null;
    } catch (e) {
      // What the owner asked for is tried again; what is only due waits for the next gap.
      if (asked) throw e;
      say(`Couldn't look for upkeep jobs: ${e.message}`);
    }
    return null;
  }

  // ---- A held task -----------------------------------------------------------

  /** Lets go of a fix of main that brought none. `why` is what the owner reads. */
  function dropMend(held, why, sha = null) {
    if (state.red) state.red.why = why;
    say(`${held.title}: ${why}`);
    io.setAside(held.on ?? held.branch);
    io.leave(held.on ?? held.branch, sha);
    release(held, false);
  }

  /** Lets a task go: skipped by the owner, or finished. */
  function release(held, skipped) {
    delete state.tasks[held.id];
    state.past = [...(state.past ?? []), { id: held.id, from: held.from ?? null, to: now(), pr: held.pr ?? null, spent: held.spent ?? 0, tally: held.tally ?? {} }].slice(-PAST);
    if (skipped) state.skipped.push(held.id);
    save();
  }

  async function begin(held) {
    held.from ??= now();
    held.on = held.branch;
    io.enter(held);
    // Planning is Opus's work. An Opus task plans and builds in one session, unless the owner approves the plan between.
    const needsPlan = held.planStatus !== "approved" && !held.planned && (ownerApprovesPlan(held) || held.taskModel !== "opus");
    held.job = needsPlan ? "plan" : "work";
    if (needsPlan) return settle(held, await session(held, { prompt: planPrompt(held), model: "opus", fresh: true, doing: "Planning" }));
    const share = sharesSession({ ...held, model: held.taskModel }, state.last);
    if (share) Object.assign(held, { session: state.last.session, begun: true });
    held.chain = share ? state.last.count + 1 : 1;
    const out = await session(held, { prompt: workPrompt(held), model: held.taskModel, fresh: !share, doing: working(held) });
    await passOnNote(held);
    settle(held, out);
  }

  /** Sends a task's own session back to work, on the model and the branch it left. */
  async function goOn(held, prompt, doing) {
    io.enter(held);
    const out = await session(held, { prompt, model: held.model ?? held.taskModel, fresh: false, doing });
    await passOnNote(held);
    settle(held, out);
  }

  /** The owner's answer on a held task's issue (ownerSaid). */
  function heard(held) {
    const issue = `${at}/issues/${held.ask.issue}`;
    return ownerSaid(held, pages(`${issue}/comments`), owner, () => api(issue).state === "closed");
  }

  /** Acts on the owner's answer, when there is one. */
  async function answered(held) {
    const issue = held.ask?.issue;
    const said = issue ? heard(held) : null;
    if (!said) return false;
    if (said === "merge") {
      if (held.ask.told) return false;
      const link = `https://github.com/${io.repo}/pull/${held.pr}`;
      api(`${at}/issues/${issue}/comments`, { method: "POST", body: { body: `A reply can't merge it: merge it on the pull request, with **Squash and merge**: ${link}. The lane sees that by itself and closes this issue.\n\n${marker("answer", held.id)}` } });
      held.ask.told = true;
      save();
      return false;
    }
    if (said === "skip") {
      say(`#${issue} was closed without a reply: ${held.id} is skipped`);
      if (held.upkeep) finishJob(held, "skipped");
      else release(held, true);
      return true;
    }
    if (held.upkeep === "app" && held.phase === "pr" && said.all.some(asksToMeasure)) {
      // What else the owner wrote goes to the session afterwards.
      const also = said.all.filter((text) => !asksToMeasure(text)).join("\n\n");
      Object.assign(held, { ask: null, note: undefined, fixes: 0, measure: { at: now(), also: also && answerPrompt(held, issue, also) } });
      step(held, `You asked in #${issue} to have the pages measured.`);
      save();
      close(issue);
      return true;
    }
    // The prompt is saved with the task, so an answer is never lost between closing the issue and starting the session.
    Object.assign(held, { phase: "working", ask: null, fixes: 0, paused: answerPrompt(held, issue, said.text), ...(held.upkeep && { answered: true }) });
    step(held, `You answered in #${issue}.`);
    save();
    close(issue);
    return true;
  }

  function askForReview(held) {
    const labels = api(`${at}/issues/${held.pr}/labels`).map((l) => l.name);
    if (labels.includes("review:again")) api(`${at}/issues/${held.pr}/labels/review:again`, { method: "DELETE" });
    api(`${at}/issues/${held.pr}/labels`, { method: "POST", body: { labels: ["review:again"] } });
    held.reviews = { count: held.reviews.count + 1, at: now() };
    save();
    say(`Asked for Claude's review of #${held.pr} again`);
  }

  /** After a merge: the task is finished, or the PR was its plan or its drawing and the work goes on. */
  function merged(held, head) {
    io.fetch();
    // Without the merged branch, whatever comes next starts from main.
    io.leave(head.ref, head.sha);
    if (held.ask?.issue) close(held.ask.issue);
    held.ask = null;
    // Main's own run on it takes a moment to show up. Until then the red one is still the newest.
    if (state.red) state.red.merged = now();
    if (held.mends) {
      say(`#${held.pr} merged, which should turn main green`);
      return release(held, false);
    }
    if (held.upkeep) {
      say(`#${held.pr} merged`);
      state.finished.push({ id: held.id, pr: held.pr, at: new Date(now()).toISOString() });
      io.jobs.ended(held.upkeep, "merged");
      return release(held, false);
    }
    const task = io.tasksOnMain().find((t) => t.id === held.id);
    say(`#${held.pr} merged; ${held.id} is ${task?.status ?? "gone"} on main`);
    if (task && !["Done", "Review"].includes(task.status)) {
      step(held, `#${held.pr} merged.`);
      Object.assign(held, { pr: null, on: held.branch, planStatus: task.planStatus, merge: task.merge, fixes: 0 });
      // Its plan starts a new session, to build it; its drawing goes back to the session that drew it.
      if (held.job === "plan") held.phase = "todo";
      else Object.assign(held, { phase: "working", paused: resumePrompt(held, "you waited for the owner to merge your PR, and they did, which approves what it holds. The branch starts at main again, with what merged") });
      return save();
    }
    state.last = { id: held.id, session: held.session, model: held.model, count: held.chain ?? 1 };
    state.finished.push({ id: held.id, pr: held.pr, at: new Date(now()).toISOString() });
    release(held, false);
  }

  async function fix(held, reasons, branch) {
    held.fixes = (held.fixes ?? 0) + 1;
    count(held, ["red", "threads", "job"].find((code) => reasons.some((r) => r.code === code)) ?? "drift");
    if (held.fixes > MAX_FIXES) return question(held, `#${held.pr} still can't merge after ${MAX_FIXES} rounds of fixes:\n\n${bullets(reasons)}\n\n1. Keep trying\n2. Say what to do instead\n3. Close this issue without a reply to skip the task`, "is stuck");
    step(held, `#${held.pr} can't merge yet: ${reasons.map((r) => r.text).join("; ")}`);
    await goOn(held, fixPrompt(held, held.pr, reasons, branch), `${fixing(reasons)} (round ${held.fixes} of ${MAX_FIXES})`);
  }

  async function mainRed(why) {
    await tell(`main-red.${today()}`, "main is red, so the lanes wait", `${why}. The lanes go on by themselves once \`main\`'s CI passes.`);
    return "main is red";
  }

  /** Main's CI now: its newest run that says something, and whether a newer one still runs. */
  function mainNow() {
    const runs = ["push", "schedule"].flatMap((event) => api(`${at}/actions/workflows/ci.yml/runs?branch=main&event=${event}&per_page=30`).workflow_runs);
    const own = runs.filter((r) => r.head_repository?.full_name === io.repo);
    const run = mainRun(runs, io.repo);
    const running = own.some((r) => r.status !== "completed" && r.id >= (run?.id ?? 0));
    const green = run?.status === "completed" && run.conclusion === "success";
    // Green at any time since, also while this lane didn't look: the next red one is a new story.
    if (state.red && own.some((r) => r.conclusion === "success" && r.id >= state.red.run)) {
      state.red = null;
      save();
    }
    return { run, running, green };
  }

  /**
   * What the lane does about a red main (D-298): what failed runs once more, in
   * case it was a one-off. Then a PR in hand that is ready and passed every area
   * is brought up to date, since it may hold the fix. Without one a session
   * writes the fix. `ready` is the PR in hand, `ref` its branch and `full`
   * whether it passed every area. Returns "again" when there is something to do
   * at once, else why the lane waits.
   */
  async function mendMain({ run, running }, { ready = null, ref = null, full = false } = {}) {
    if (running) return "main's CI is running";
    if (!run) return mainRed("main has no finished CI run");
    if (state.red?.run !== run.id) state.red = { run: run.id, fixes: state.red?.fixes ?? 0 };
    const { red } = state;
    save();
    if (now() - Math.max(red.reran ?? 0, red.merged ?? 0) < SHOWS_UP) return "main's CI is about to run";
    if (!red.reran && (run.run_attempt ?? 1) === 1) {
      red.reran = now();
      save();
      try {
        api(`${at}/actions/runs/${run.id}/rerun-failed-jobs`, { method: "POST" });
        say(`main is red: what failed in run ${run.id} runs again`);
      } catch (e) {
        say(`Couldn't run ${run.id} again: ${e.message}`);
      }
      return "main is red, and what failed there runs once more";
    }
    const mender = Object.values(state.tasks).find((h) => h.mends);
    if (ready && full && ref === ready.branch && io.rebase(ready)) {
      step(ready, `Main is red and #${ready.pr} passed every test, so it now runs on top of main: if it passes there too, it can merge.`);
      return `main is red, and #${ready.pr} is tested on top of it`;
    }
    if (mender && mender === ready) {
      if (!full) return mainRed(`#${ready.pr} should fix main, but its CI didn't run every browser test`);
      await fix(ready, [{ kind: "wait", code: "drift", text: "it needs main first, and git can't rebase it by itself" }], ref);
      return "again";
    }
    if (mender) return mender.ask?.issue ? `main is red, and its fix waits for you in #${mender.ask.issue}` : "main is red, and its fix is under way";
    // Its session may take an hour before there is a PR to see.
    const lane = io.mendingElsewhere();
    if (lane) return `main is red, and the lane ${lane} is fixing it`;
    const other = pages(`${at}/pulls?state=open`).find((p) => FIX_MAIN.test(p.head.ref) && p.head.repo?.full_name === io.repo);
    if (other) return `main is red, and #${other.number} is there to fix it`;
    if (red.tried) return mainRed(`CI run ${run.id} on main failed, and the lane couldn't fix it: ${red.why ?? "its fix was closed or skipped"}`);
    if (red.fixes >= MAX_MENDS) return mainRed(`CI run ${run.id} on main failed, after ${red.fixes} fixes in a row that didn't turn it green`);
    const branch = `fix/main-${run.id}`;
    const held = {
      id: `main-fix-${run.id}`, mends: run.id, title: "Fix main", status: "Ready", lane: state.lane, merge: "2", planStatus: "approved", dependsOn: [], branch,
      taskModel: "opus", phase: "todo", fixes: 0, reviews: { count: 0, at: 0 }, prompt: fixMainPrompt(run, branch),
    };
    Object.assign(red, { tried: true, fixes: red.fixes + 1 });
    state.tasks[held.id] = held;
    save();
    return "again";
  }

  async function tooMany(why) {
    await tell(`unreviewed.${today()}`, "The lanes wait for your look", `${why}. Take the label \`unreviewed\` off the ones you've looked at, and the lanes go on.`);
    return "too many merged PRs wait for the owner's look";
  }

  /** The page times the owner asked for: true once there is something to do with them. */
  function measuring(held, pr) {
    const { wait, done, failed } = measureStep(held.measure, { repo: io.repo, api, pages, now, save }, { pr: held.pr, sha: pr.head.sha });
    if (wait) {
      checkIn(held, "Measuring the pages", `The pages of #${held.pr} wait for ${wait}.`);
      return false;
    }
    const next = [done && measuredPrompt(held.pr, done), held.measure.also].filter(Boolean).join("\n\n");
    held.measure = null;
    if (failed) held.note = `**The page times weren't measured:** ${failed}.`;
    if (next) Object.assign(held, { phase: "working", paused: next });
    save();
    return true;
  }

  /** Looks at a task's open PR once. */
  async function lookAtPr(held) {
    const pr = api(`${at}/pulls/${held.pr}`);
    if (pr.merged) {
      merged(held, pr.head);
      return true;
    }
    if (await answered(held)) return true;
    if (pr.state === "closed") {
      if (held.upkeep) {
        finishJob(held, "closed", pr.head.sha);
        return true;
      }
      if (held.mends) {
        dropMend(held, `its fix, #${held.pr}, was closed`, pr.head.sha);
        return true;
      }
      question(held, `#${held.pr} was closed without merging.\n\n1. Say what to change, and the task goes on\n2. Close this issue without a reply to skip the task`, "lost its PR");
      return true;
    }
    if (held.measure) return measuring(held, pr);
    if (held.head !== pr.head.sha) {
      Object.assign(held, { head: pr.head.sha, since: now(), reviews: { count: 0, at: 0 } });
      save();
    }
    const verdict = io.judge(held.pr);
    const ofJob = held.upkeep ? io.jobs.check(held, held.pr) : null;
    if (ofJob) verdict.reasons = [...verdict.reasons, ...ofJob.problems.map((text) => ({ kind: "wait", code: "job", text }))];
    const next = prStep({ ...verdict, since: held.since, reviews: held.reviews, now: now() });
    switch (next.do) {
      case "wait":
        // The gate has the usual time to merge once Vercel has room, not since a push hours ago.
        if (next.limit) held.since = now();
        if (next.late) await tell(`late.${held.pr}.${held.head.slice(0, 8)}`, `#${held.pr} passes the merge gate and hasn't merged`, `The gate's rules say #${held.pr} may merge, and it hasn't after 45 minutes. Look at the newest run of the Merge gate workflow.`);
        checkIn(held, next.limit ? "Waiting for Vercel's daily limit" : "Waiting for CI and review", `#${held.pr} waits for ${next.for}.`);
        return false;
      case "rebase":
        // Only the task's own branch. A plan's or a drawing's PR has another one, which its session made.
        if (!(pr.head.ref === held.branch && io.rebase(held))) await fix(held, verdict.reasons.filter((r) => r.code === "drift"), pr.head.ref);
        return true;
      case "fix":
        await fix(held, next.reasons, pr.head.ref);
        return true;
      case "review":
        askForReview(held);
        return true;
      case "owner":
        if (held.ask?.issue) return false;
        // CI has finished on it, so the speed job can say what it gained.
        if (held.upkeep === "speed" && !held.timed) {
          Object.assign(held, { timed: true, phase: "working", paused: timesPrompt(held.pr) });
          save();
          return true;
        }
        // Saved before it is sent, so a failure on the way asks the same question again, not a second one.
        held.ask ??= {
          key: `${state.lane}.${held.id}.pr${held.pr}.${stamp()}`,
          title: `${held.title}: merge #${held.pr}`,
          text: mergeText(held, pr, next.reasons, ofJob?.tests),
          issue: null,
        };
        save();
        held.ask.issue = await ask(held.ask);
        save();
        return true;
      case "main-red": {
        const main = mainNow();
        const why = main.green ? "the merge gate looks again" : await mendMain(main, { ready: held, ref: pr.head.ref, full: verdict.full });
        // The gate has the usual time to merge once main is green.
        held.since = now();
        if (why === "again") return true;
        checkIn(held, "Waiting for main to be green", `#${held.pr} is ready; ${why}.`);
        return false;
      }
      case "unreviewed":
        checkIn(held, "Waiting for you", `#${held.pr} is ready; ${await tooMany(next.why)}.`);
        return false;
      default:
        question(held, `#${held.pr} is stuck: ${next.why}.\n\n1. Look again (recommended if you fixed something)\n2. Say what to do\n3. Close this issue without a reply to skip the task`, "is stuck");
        return true;
    }
  }

  /** Looks at a held task once, and does what is due. True when it did something. */
  async function look(held) {
    if (held.phase === "todo") {
      await begin(held);
      return true;
    }
    // Its PR can merge while it waits for an answer, or while the lane script is stopped: nothing is left to ask or fix.
    if (held.pr && held.phase !== "pr") {
      const pr = api(`${at}/pulls/${held.pr}`);
      if (pr.merged) {
        merged(held, pr.head);
        return true;
      }
    }
    if (held.phase === "working") {
      // It has something to go on with, or the lane script stopped while its session ran.
      const prompt = held.paused ?? resumePrompt(held, "the lane script was restarted");
      await goOn(held, prompt, held.paused ? working(held) : (held.doing ?? working(held)));
      held.paused = null;
      save();
      return true;
    }
    if (held.phase === "asking") {
      if (!held.ask.issue) {
        held.ask.issue = await ask(held.ask);
        save();
      }
      return answered(held);
    }
    return lookAtPr(held);
  }

  // ---- The lane --------------------------------------------------------------

  function mustStop() {
    const comments = pages(`${at}/issues/${lanesIssue}/comments`);
    const stops = run && stopsOf(comments, owner, run);
    if (stops) stopped = stops.out;
    // One that names this lane from before it had the window came during the hand-over: the run starts no lane it knows is stopped.
    if (stops ? stops.ends || stops.out.has(state.lane) : stopAsked(comments, owner, state.lane, state.started)) return "the owner commented `stop`";
    const mode = api(`${at}/actions/variables/AUTO_MERGE`).value;
    return mode === "on" ? null : `AUTO_MERGE is ${mode}`;
  }

  /** Why no lane may start a task now (docs/AUTO-MERGE.md, "A lane stops when"), or null. "again": a red main gets its fix first. */
  async function heldUp() {
    const main = mainNow();
    if (!main.green) return mendMain(main);
    const waiting = unreviewed(io);
    return waiting >= UNREVIEWED_LIMIT ? tooMany(`${waiting} merged pull requests are waiting for your look (limit ${UNREVIEWED_LIMIT})`) : null;
  }

  /**
   * In a run, between two tasks: the lanes on the list, for whether the run goes
   * on with another one. None while main is red and this lane is on it: another
   * lane would start on the same fix.
   */
  const others = () => (run && !(state.red && !mainNow().green) ? io.others(stopped) : []);
  /** Leaves for another lane. `status` is how this one stands on the Lanes issue meanwhile. */
  function leave(status, why) {
    leaving = status;
    return why;
  }

  /** One turn: "again" when something was done, "wait" when nothing is due, else why the lane ends. */
  async function turn() {
    const stop = mustStop();
    if (stop) return stop;
    io.fetch();
    // The task in hand first, and the parked ones only without one: they share a worktree.
    const all = Object.values(state.tasks);
    const inHand = all.filter((h) => !isParked(h));
    // With UPKEEP off a job gets no new session. What it did stays: its branch, and its PR.
    const off = all.filter((h) => h.upkeep);
    if (off.length && !io.jobs.on()) {
      for (const held of off) finishJob(held, "switched-off");
      return "again";
    }
    // A fix of main goes before the task that waits for it, also when the owner has answered about it.
    const mends = all.filter((h) => h.mends);
    const rest = mends.some((h) => !isParked(h)) ? [] : inHand.length ? inHand : all;
    for (const held of new Set([...mends, ...rest])) if (await look(held)) return "again";
    if (inHand.length) return "wait";
    if (one && state.finished.length > state.finishedBefore) return "one task was asked for";
    // A lane earlier on the list goes first once the owner has answered or merged there.
    const list = others();
    const first = list.slice(0, Math.max(0, list.findIndex((l) => l.lane === state.lane))).find((l) => ["hand", "back"].includes(l.work));
    if (first) return leave("Waiting for its turn", `the lane ${first.lane} goes first: ${first.what}`);
    // One job at a time, one that waits for the owner included, also in another lane of the run.
    const upkeep = all.some((h) => h.upkeep) || (run && io.jobElsewhere()) ? null : nextJob();

    const tasks = io.tasksOnMain();
    // One level 4 task at a time over all lanes, this one's parked tasks included.
    const level4Busy = all.some((h) => h.merge === "4") || io.level4Busy();
    const next = upkeep ? null : pickTask(tasks, state.lane, new Set([...Object.keys(state.tasks), ...state.skipped]), level4Busy);
    if (upkeep || next) {
      const why = await heldUp();
      if (why === "again") return "again";
      if (why) {
        // No lane may start a task, but one with an answered task can go on.
        const answered = why.startsWith("main") ? null : list.find((l) => ["hand", "back"].includes(l.work));
        if (answered) return leave("Waiting for its turn", `no task starts here (${why}), and the lane ${answered.lane} can go on: ${answered.what}`);
        checkIn(null, why.startsWith("main") ? "Waiting for main to be green" : "Waiting for you", `No task starts: ${why}.`);
        return "wait";
      }
      if (upkeep) {
        const held = io.jobs.start(upkeep, state.lane);
        state.tasks[held.id] = held;
        asked = null;
        save();
        return "again";
      }
      const { model, ...rest } = next;
      state.tasks[next.id] = { ...rest, taskModel: model, phase: "todo", fixes: 0, reviews: { count: 0, at: 0 } };
      save();
      return "again";
    }
    const elsewhere = list.find((l) => l.work);
    if (all.length) {
      const needed = `your answer is needed in ${all.map((h) => `#${h.ask.issue} (${h.id})`).join(", ")}`;
      if (elsewhere) return leave("Waiting for you", `${needed}, and the lane ${elsewhere.lane} goes on meanwhile`);
      checkIn(null, "Waiting for you", `Y${needed.slice(1)}.`);
      return "wait";
    }
    if (state.lane === UPKEEP_LANE) return "no upkeep job is left to do";
    const left = laneList(tasks, state.lane);
    if (!left.length) return "every task in it is done";
    const why = `nothing left can start: ${cannotStart(left, state.skipped)}`;
    // In a run the last lane that something is left in is the one that waits, for a merge or a new task.
    if (!run || left.every((t) => state.skipped.includes(t.id))) return why;
    if (elsewhere) return leave("Ended for now", `${why}. It is tried again after the others`);
    if (list.length && !list.some((l) => l.waits === "owner")) await tell(`idle.${run.started}.${state.finished.length}`, "The lanes have nothing they can start", `They wait, and go on by themselves when something can.\n\n${[{ lane: state.lane, what: why }, ...list.filter((l) => l.waits)].map((l) => `- **${l.lane}**: ${l.what}`).join("\n")}`);
    checkIn(null, "Nothing can start", `N${why.slice(1)}.`);
    return "wait";
  }

  /** Runs the lane to its end, and returns why it ended. */
  async function go() {
    let failures = 0;
    for (;;) {
      try {
        const result = await turn();
        failures = 0;
        if (result === "again") {
          did = true;
          continue;
        }
        if (result === "wait") {
          await sleep(POLL);
          continue;
        }
        checkIn(null, leaving ?? "Ended", `Why: ${result}.`, leaving ? "waiting" : "stopped");
        // In a run the next lane starts by itself, so only a stop is news.
        if (!/^(the owner|one task|no upkeep job)/.test(result) && (!run || isStop(result))) await tell(`ended.${state.lane}.${stamp()}`, `Lane ${state.lane} has ended`, `Why: ${result}.\n\nMerged by it so far: ${state.finished.map((f) => `#${f.pr}`).join(", ") || "nothing"}.`);
        return result;
      } catch (e) {
        failures++;
        say(`${e.message} (${failures})`);
        // GitHub or the network being away passes; the same failure for most of an hour doesn't.
        if (failures === 12) await tell(`failing.${state.lane}.${today()}`, `Lane ${state.lane} keeps failing`, `The lane script has failed 12 times in a row. The last time:\n\n> ${leaks(e.message).length ? "(the message holds something private; it is in the terminal on the PC)" : e.message.slice(0, 500).replaceAll("\n", "\n> ")}\n\nIt tries again every five minutes.`);
        await sleep(failures > 3 ? 5 * MINUTE : MINUTE);
      }
    }
  }

  return { go, turn, checkIn, did: () => did };
}
