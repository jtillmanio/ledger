// `npm run lane -- --next` (D-299, docs/AUTO-MERGE.md § The lane script): the
// lanes in the order the owner gave them, one after another in one window.
//
// Two processes share the work. The run (`runOrder`) picks a lane and starts it
// as a process of its own, so a merged change to the lane script counts from the
// next lane on. The lane (lane-runner.mjs) works as it always does, and leaves
// between two tasks when another lane has something to do. With nothing to do
// anywhere, the lane in hand is the one that waits: so the digest, the previews,
// its check-ins and the owner's `stop` go on as in any lane.
//
// A run is `{ started, turns, order }`. `started` is also its id. `turns` says
// which lane had the window from when. `order` is the last list that could be read.
import { reachOwner } from "./lane-ask.mjs";
import { cannotStart, isParked, isStop, laneList, ownerSaid, pickTask, prStep, stopWords } from "./lane.mjs";
import { LABELS, UNREVIEWED_LIMIT } from "./merge-gate.mjs";
import { UPKEEP_LANE } from "./upkeep-jobs.mjs";

const MINUTE = 60_000;
/** Before a lane that had nothing to do is started again, when no other lane did anything since. */
export const PAUSE = 2 * MINUTE;
/** How often a lane looks whether the merge gate wants something of another lane's PR. */
const JUDGE_AGAIN = 30 * MINUTE;

const FILE = "docs/AUTO-MERGE.md";

/** The lanes in the order of the numbered list in docs/AUTO-MERGE.md, "The lanes". Throws, saying what is wrong with it. */
export function readOrder(text) {
  const part = text.replaceAll("\r\n", "\n").split(/^## /m).find((p) => /^The lanes *\n/.test(p));
  if (!part) throw new Error(`the lane order can't be read: ${FILE} has no part "The lanes"`);
  const items = part.split("\n").filter((l) => /^\d+[.)]/.test(l));
  if (!items.length) throw new Error(`the lane order can't be read: "The lanes" in ${FILE} holds no numbered list`);
  const lanes = items.map((line) => {
    const name = line.match(/^\d+[.)]\s+`([a-z0-9]+(?:-[a-z0-9]+)*)`/)?.[1];
    if (!name) throw new Error(`the lane order can't be read: "${line.slice(0, 80)}" in ${FILE} doesn't start with a lane's name in backticks`);
    return name;
  });
  const twice = lanes.find((l, i) => lanes.indexOf(l) !== i);
  if (twice) throw new Error(`the lane order can't be read: ${FILE} lists ${twice} twice`);
  return lanes;
}

/**
 * What the owner's `stop` comments since the run began come to. `ends`: a plain
 * `stop`, or one that names the lane that had the window when it was written.
 * `out`: the other lanes they named, which this run leaves alone.
 */
export function stopsOf(comments, owner, { started, turns }) {
  const out = new Set();
  let ends = false;
  for (const { at, lane } of stopWords(comments, owner)) {
    if (at <= started) continue;
    const turn = turns.findLast((t) => t.from <= at) ?? turns[0];
    if (!lane || lane === turn?.lane) ends = true;
    else out.add(lane);
  }
  return { ends, out };
}

/** The merged PRs that still wait for the owner's look. */
export const unreviewed = ({ repo, pages }) => pages(`repos/${repo}/issues?state=closed&labels=${LABELS.unreviewed}`).filter((i) => i.pull_request?.merged_at).length;

/**
 * Looks at every lane on the list, and changes nothing. One look is
 * `{ lane, work, waits, what }`. `work` is what the lane could do now:
 *   hand   it is in the middle of a task
 *   back   a task that waited for the owner can go on
 *   new    it can start a task
 *   null   nothing; `waits` then says for whom: "owner", "tasks", or null when
 *          nothing in it is left for this run
 */
export function surveyor(io) {
  /** When each PR was last found to need nothing. */
  const fine = new Map();

  /** What is due on a task that waits for the owner, or null. */
  function due(held) {
    const { ask } = held;
    if (!ask?.issue) return "its question isn't asked yet";
    const pr = held.pr ? io.api(`repos/${io.repo}/pulls/${held.pr}`) : null;
    if (pr?.merged) return `#${held.pr} has merged`;
    const issue = `repos/${io.repo}/issues/${ask.issue}`;
    const said = ownerSaid(held, io.pages(`${issue}/comments`), io.repo.split("/")[0], () => io.api(issue).state === "closed");
    if (said === "skip") return `you closed #${ask.issue}`;
    if (said?.text || (said === "merge" && !ask.told)) return `you answered in #${ask.issue}`;
    if (held.phase !== "pr") return null;
    if (pr.state === "closed") return `#${held.pr} was closed`;
    if (io.now() - (fine.get(held.pr) ?? -Infinity) < JUDGE_AGAIN) return null;
    const next = prStep({ ...io.judge(held.pr), since: held.since ?? io.now(), reviews: held.reviews ?? { count: 0, at: 0 }, now: io.now() });
    if (["rebase", "fix", "review", "stuck"].includes(next.do)) return `#${held.pr} can't be merged as it is`;
    fine.set(held.pr, io.now());
    return null;
  }

  return (order, { tasks, run = null, out = new Set() }) => {
    const states = io.states();
    return order.map((lane) => {
      const look = (work, what, waits = null) => ({ lane, work, waits, what });
      const state = states.find((s) => s.lane === lane);
      if (!tasks.some((t) => t.lane === lane)) return look(null, "no task on main is in it");
      if (state && io.alive(state)) return look(null, "it is running");
      if (out.has(lane)) return look(null, "you stopped it");
      const held = Object.values(state?.tasks ?? {});
      const hand = held.find((h) => !isParked(h));
      if (hand) return look("hand", `it is in the middle of ${hand.id}`);
      for (const h of held) {
        const what = due(h);
        if (what) return look("back", `${h.id} goes on: ${what}`);
      }
      // What the owner skipped stays skipped until a new run.
      const skipped = run && state?.run === run ? state.skipped : [];
      const level4Busy = states.some((s) => s.lane !== lane && Object.values(s.tasks).some((t) => t.merge === "4")) || held.some((h) => h.merge === "4");
      const gone = new Set([...held.map((h) => h.id), ...skipped]);
      const next = pickTask(tasks, lane, gone, level4Busy);
      if (next) return look("new", `it can start ${next.id}`);
      if (held.length) return look(null, `it waits for you in ${held.map((h) => `#${h.ask.issue} (${h.id})`).join(", ")}`, "owner");
      const left = laneList(tasks, lane);
      if (!left.length) return look(null, "every task in it is done");
      return look(null, `nothing left can start: ${cannotStart(left, skipped)}`, left.every((t) => skipped.includes(t.id)) ? null : "tasks");
    });
  };
}

/**
 * The lane to start. One in the middle of a task finishes that first. While too
 * many merged PRs wait for the owner's look (`full`), no lane may start a task,
 * so one with an answered task goes before it. With no work anywhere it is a
 * lane to wait in, and null when nothing is left at all.
 */
export function chooseLane(looks, full) {
  const first = (...kinds) => looks.find((l) => kinds.includes(l.work));
  return first("hand") ?? (full ? first("back") : null) ?? first("back", "new") ?? looks.find((l) => l.waits === "owner") ?? looks.find((l) => l.waits) ?? null;
}

/** For a lane in a run: looks at every lane on the list as it is now, or as the run last read it. */
export function othersOf(io, run) {
  const look = surveyor(io);
  return (out) => {
    let order = run.order;
    try {
      order = readOrder(io.orderText());
    } catch {
      // The run says so when it reads it again.
    }
    return look(order, { tasks: io.tasksOnMain(), run: run.started, out });
  };
}

/** The list as `--next --dry-run` shows it. */
export function describeOrder(looks, full, tasks) {
  const next = chooseLane(looks, full);
  const others = [...new Set(tasks.filter((t) => t.lane && t.status !== "Done").map((t) => t.lane))].filter((lane) => !looks.some((l) => l.lane === lane)).sort();
  return [
    "The order (docs/AUTO-MERGE.md, \"The lanes\", on main):",
    ...looks.map((l, i) => `  ${i + 1}. ${l.lane}: ${l.what}`),
    ...(others.length ? [`  Not on the list, so never started: ${others.join(", ")}`] : []),
    "",
    !next ? "Nothing would start: no lane has anything left to do."
      : next.work ? `Would start: ${next.lane}.${full && next.work === "new" ? ` It then waits, since ${UNREVIEWED_LIMIT} merged PRs or more wait for your look.` : ""}`
        : `Nothing can start now. It would wait in ${next.lane}.`,
  ];
}

/**
 * Runs the lanes on the list until the owner stops it or nothing is left, and
 * returns why it ended. `io.runLane` runs one lane as a process of its own and
 * gives `{ why, did }`: why it ended and whether it did anything. Without `why`
 * it broke, with `code` as its exit code.
 */
export async function runOrder(io) {
  const { say, sleep, now } = io;
  const run = { started: now(), turns: [], order: null };
  const { tell } = reachOwner({ lane: "order", told: {} }, { ...io, save: () => {} });
  /** The lanes that had nothing to do since a lane last did something. */
  const idle = new Set();
  let warned = "";
  let failures = 0;

  /** Reads the list again. A bad one never stops a run: it goes on with the last good one, and says so. */
  async function readAgain(tasks) {
    const wrong = [];
    try {
      run.order = readOrder(io.orderText());
    } catch (e) {
      wrong.push(`${e.message}. Until that is fixed, the order stays ${run.order.join(", ")}`);
    }
    const unknown = run.order.filter((lane) => !tasks.some((t) => t.lane === lane));
    if (unknown.length) wrong.push(`The lane order names ${unknown.join(" and ")}, and no task on main is in ${unknown.length > 1 ? "those lanes" : "that lane"}`);
    for (const s of io.states()) {
      const held = Object.keys(s.tasks);
      if (held.length && s.lane !== UPKEEP_LANE && !run.order.includes(s.lane) && !io.alive(s)) wrong.push(`The lane ${s.lane} holds ${held.join(", ")} and isn't on the list, so nothing goes on with that`);
    }
    const why = wrong.join(".\n\n");
    if (why && why !== warned) {
      say(why);
      await tell(`order.${now().toString(36)}`, "The lane order needs a look", `${why}.\n\nThe list is in \`${FILE}\`, "The lanes".`);
    }
    warned = why;
  }

  io.fetch();
  // Nothing to go by yet, so a list that can't be read ends it here.
  run.order = readOrder(io.orderText());

  for (;;) {
    try {
      io.fetch();
      const mode = io.api(`repos/${io.repo}/actions/variables/AUTO_MERGE`).value;
      if (mode !== "on") return `AUTO_MERGE is ${mode}`;
      const { ends, out } = stopsOf(io.laneComments(), io.repo.split("/")[0], run);
      if (ends) return "the owner commented `stop`";

      const tasks = io.tasksOnMain();
      await readAgain(tasks);
      // A new one each time: what it found out about a PR is old by now.
      const looks = surveyor(io)(run.order, { tasks, run: run.started, out });
      const next = chooseLane(looks, unreviewed(io) >= UNREVIEWED_LIMIT);
      if (!next) {
        const list = looks.map((l) => `- **${l.lane}**: ${l.what}`).join("\n");
        await tell(`order.done.${run.started}`, "The lanes have nothing left to do", `The run has ended.\n\n${list}`);
        return "no lane has anything left to do";
      }
      if (idle.has(next.lane)) {
        idle.clear();
        await sleep(PAUSE);
        continue;
      }

      const old = io.freshen();
      if (old) say(`The lane script isn't brought up to date: ${old}. The one that is there runs`);
      say(`Next lane: ${next.lane}. ${next.what[0].toUpperCase()}${next.what.slice(1)}`);
      run.turns.push({ lane: next.lane, from: now() });
      // The turn before goes along: a `stop` may have named that lane after it last looked.
      const { why, did, code } = await io.runLane(next.lane, { ...run, turns: run.turns.slice(-2) });
      if (code === 130) return "it was stopped on the PC";
      if (!why) throw new Error(`the lane ${next.lane} broke off (exit ${code}); it says why above`);
      if (isStop(why)) return why;
      failures = 0;
      if (did) idle.clear();
      else idle.add(next.lane);
    } catch (e) {
      failures++;
      say(`${e.message} (${failures})`);
      if (failures === 12) await tell(`order.failing.${now().toString(36)}`, "The lanes keep failing", "Starting the next lane has failed 12 times in a row. The window on the PC says why. It tries again every five minutes.");
      await sleep(failures > 3 ? 5 * MINUTE : MINUTE);
    }
  }
}
