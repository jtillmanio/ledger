// Several lanes in one run (`npm run lane -- --next`, D-299, docs/AUTO-MERGE.md § The lane script), against
// lane-world.ts's pretend GitHub. Each lane is the real one from lane-runner.mjs, started the way scripts/lane.mjs does.
import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { laneStatuses } from "../scripts/lib/lane-issues.mjs";
import { chooseLane, describeOrder, othersOf, readOrder, runOrder, stopsOf, surveyor, type Look, type LookIo, type RunIo } from "../scripts/lib/lane-order.mjs";
import { readLaneTasks, type LaneTask } from "../scripts/lib/lane.mjs";
import { beginLane, makeLane, newState, type State } from "../scripts/lib/lane-runner.mjs";
import { HOUR, LANES, MIN, OWNER, START, opens, ownerOnly, said, task, wait, world, type Say } from "./lane-world";

const text = (...lanes: string[]) => `# Lanes\n\n## The lanes\n\nIn this order:\n\n${lanes.map((l, i) => `${i + 1}. \`${l}\`: what it does`).join("\n")}\n\n- \`send\` comes first.\n\n## How a lane runs\n\n1. Take a task.\n`;
/** A task `n` of a lane. */
const of = (lane: string, n: number, over: Partial<LaneTask> = {}) => task(n, { lane, ...over });

/** A run over the world's lanes, in the order given. */
function several(tasks: LaneTask[], sessions: Say[], ...lanes: string[]) {
  const w = world(tasks, sessions);
  const states = new Map<string, State>();
  const on = new Map<string, string | null>();
  const r = {
    order: text(...lanes),
    /** Every lane that was started, in order, and how each ended. */
    started: [] as string[],
    ended: [] as string[],
    /** Before a lane starts: the moment between two lanes. */
    between: (() => {}) as (lane: string) => void,
    /** Why the main checkout can't be brought up to date. */
    old: null as string | null,
    running: null as string | null,
    states,
    status: (lane: string) => laneStatuses(w.issues[0]!.comments, OWNER).find((s) => s.lane === lane),
    note: (lane: string) => w.issues[0]!.comments.find((c) => c.body?.includes(`### ${lane}:`))?.body ?? "",
  };
  const look: LookIo = { ...w.io, states: () => [...states.values()], alive: (s) => s.lane === r.running, orderText: () => r.order };
  const io: RunIo = {
    ...look, say: w.io.say, sleep: w.io.sleep, keep: w.io.keep, startIssues: w.io.startIssues, fetch: w.io.fetch,
    laneComments: () => w.issues[0]!.comments,
    freshen: () => r.old,
    async runLane(lane, run) {
      r.between(lane);
      r.started.push(lane);
      if (r.started.length > 200) throw new Error("it starts lane after lane");
      const state = states.get(lane) ?? newState(lane);
      states.set(lane, state);
      // As it goes through the command line.
      const about = JSON.parse(JSON.stringify(run)) as typeof run;
      beginLane(state, { account: "a", pid: 1, now: w.now(), run: about });
      r.running = lane;
      const runner = makeLane(state, {
        ...w.io,
        enter: (held) => {
          on.set(lane, held.on ?? held.branch);
          w.entered.push(`${lane} ${on.get(lane)}`);
        },
        branch: () => on.get(lane) ?? null,
        level4Busy: () => [...states.values()].some((s) => s.lane !== lane && Object.values(s.tasks).some((t) => t.merge === "4")),
        others: othersOf(look, about),
        jobElsewhere: () => [...states.values()].some((s) => s.lane !== lane && Object.values(s.tasks).some((t) => t.upkeep)),
      }, { lanesIssue: LANES, run: about });
      const why = await runner.go();
      r.running = null;
      r.ended.push(`${lane}: ${why}`);
      return { why, did: runner.did(), code: 0 };
    },
  };
  return Object.assign(r, { w, io, look, go: () => runOrder(io) });
}
type Several = ReturnType<typeof several>;

const ids = (r: Several) => r.w.runs.map((run) => run.id);
const DONE = "no lane has anything left to do";

describe("the order", () => {
  it("runs the first lane on the list until its tasks are done, then the next, and says at the end that all is done", async () => {
    const r: Several = several([of("books", 1), of("send", 2), of("send", 3), of("music", 4)], [12, 13, 11, 14].map((n) => opens(() => r.w, n)), "send", "books", "music");
    expect(await r.go()).toBe(DONE);
    expect(ids(r)).toEqual(["TASK-2", "TASK-3", "TASK-1", "TASK-4"]);
    expect(r.started).toEqual(["send", "books", "music"]);
    // One word at the end of the run, none for each lane.
    expect(r.w.asks().map((i) => i.title)).toEqual(["The lanes have nothing left to do"]);
    expect(r.status("send")).toMatchObject({ state: "stopped", next: true });
  });

  it("is read again between two lanes, so a merge to main reorders a run that is going on", async () => {
    const r: Several = several([of("send", 1), of("shell", 2), of("books", 3)], [(run, held) => {
      r.order = text("send", "books", "shell");
      return (opens(() => r.w, 11) as Exclude<Say, { kind: string }>)(run, held);
    }, opens(() => r.w, 13), opens(() => r.w, 12)], "send", "shell", "books");
    await r.go();
    expect(r.started).toEqual(["send", "books", "shell"]);
  });

  it("a list that can't be read any more keeps the run on the last good one, and the owner hears it once", async () => {
    const r: Several = several([of("send", 1), of("shell", 2), of("books", 3)], [11, 12, 13].map((n) => opens(() => r.w, n)), "send", "shell", "books");
    r.between = () => void (r.order = "# Nothing here");
    expect(await r.go()).toBe(DONE);
    expect(r.started).toEqual(["send", "shell", "books"]);
    const told = r.w.asks().filter((i) => i.title === "The lane order needs a look");
    expect(told).toHaveLength(1);
    expect(told[0]!.body).toContain('has no part "The lanes"');
  });

  it("without a list to begin with, nothing starts", async () => {
    const r = several([of("send", 1)], []);
    await expect(r.go()).rejects.toThrow(/holds no numbered list/);
    expect(r.started).toEqual([]);
  });

  it("a lane without tasks, and one with work in hand that left the list, are named, never passed over in silence", async () => {
    const r: Several = several([of("send", 1), of("music", 2)], [opens(() => r.w, 11)], "sned", "send");
    r.states.set("music", Object.assign(newState("music"), { tasks: { "TASK-2": { ...of("music", 2), taskModel: "opus", phase: "todo" } } }));
    await r.go();
    expect(r.started).toEqual(["send"]);
    const told = r.w.asks().find((i) => i.title === "The lane order needs a look")!;
    expect(told.body).toContain("names sned, and no task on main is in that lane");
    expect(told.body).toContain("The lane music holds TASK-2 and isn't on the list");
  });

  it("a main folder that can't be brought up to date is said, and the lane runs all the same", async () => {
    const r: Several = several([of("send", 1)], [opens(() => r.w, 11)], "send");
    r.old = "the main folder is on fix/x, not on main";
    await r.go();
    expect(r.w.said.join("\n")).toContain("isn't brought up to date: the main folder is on fix/x");
    expect(ids(r)).toEqual(["TASK-1"]);
  });

  it("goes on first with the lane that was in the middle of a task when the run was stopped", async () => {
    const r: Several = several([of("send", 1), of("shell", 2)], [said("pr", 12), opens(() => r.w, 11)], "send", "shell");
    r.w.pr(12, of("shell", 2));
    r.states.set("shell", Object.assign(newState("shell"), { tasks: { "TASK-2": { ...of("shell", 2), taskModel: "opus", model: "opus", phase: "working", session: "old", begun: true, job: "work", fixes: 0, reviews: { count: 0, at: 0 } } } }));
    await r.go();
    expect(ids(r)).toEqual(["TASK-2", "TASK-1"]);
    expect(r.w.runs[0]).toMatchObject({ session: "old", resume: true });
  });
});

describe("a lane that waits only for the owner", () => {
  it("is left for the next one, and picked up between two tasks once they answer, with its session, branch and question", async () => {
    const r: Several = several([of("send", 1), of("shell", 2), of("shell", 3), of("shell", 4)], [
      said("question", null, "Which one?"),
      // The answer comes in the middle of shell's first task, which is finished first.
      (_, held) => {
        r.w.comment(r.w.asks()[0]!, "A, please");
        r.w.pr(12, held);
        return said("pr", 12);
      },
      opens(() => r.w, 11), opens(() => r.w, 13), opens(() => r.w, 14),
    ], "send", "shell");
    await r.go();
    expect(ids(r)).toEqual(["TASK-1", "TASK-2", "TASK-1", "TASK-3", "TASK-4"]);
    expect(r.started).toEqual(["send", "shell", "send", "shell"]);
    const [asked, , back] = r.w.runs;
    expect(back).toMatchObject({ resume: true, session: asked!.session });
    expect(back!.prompt).toContain("> A, please");
    expect(r.w.entered.filter((e) => e.startsWith("send"))).toEqual(["send task/6.1-work", "send task/6.1-work"]);
    // Asked once.
    expect(r.w.asks().filter((i) => i.title === "6.1 Work has a question")).toHaveLength(1);
  });

  it("says on the Lanes issue that it waits for them, and raises no alert for a lane gone quiet", async () => {
    let note = "";
    const r: Several = several([of("send", 1), of("shell", 2)], [said("question", null, "Which?"), (_, held) => {
      note = r.note("send");
      expect(r.status("send")!.state).toBe("waiting");
      r.w.comment(r.w.asks()[0]!, "A");
      r.w.pr(12, held);
      return said("pr", 12);
    }, opens(() => r.w, 11)], "send", "shell");
    await r.go();
    expect(note).toContain("**Status:** Waiting for you");
    expect(note).toMatch(/your answer is needed in #\d+ \(TASK-1\), and the lane shell goes on meanwhile/);
  });

  it("a merge brings it back too, and so does a PR that needs main again", async () => {
    const r: Several = several([of("send", 1), of("shell", 2), of("shell", 3)], [
      opens(() => r.w, 11, [ownerOnly]),
      (run, held) => {
        // Long enough for the run to look at #11 again.
        run.tick({}, 40 * MIN);
        r.w.gate.set(11, [[ownerOnly, wait("drift")], [ownerOnly, wait("drift")], [ownerOnly, wait("drift")], [ownerOnly]]);
        r.w.pr(12, held);
        return said("pr", 12);
      },
      (run, held) => {
        expect(r.w.rebased).toBe(1);
        r.w.merge(11);
        r.w.pr(13, held);
        return said("pr", 13);
      },
    ], "send", "shell");
    await r.go();
    expect(r.started).toEqual(["send", "shell", "send", "shell", "send"]);
    expect(r.states.get("send")!.finished.map((f) => f.pr)).toEqual([11]);
    expect(r.w.asks().filter((i) => i.title.includes("merge #11"))).toHaveLength(1);
  });

  it("is where the run waits when no other lane has work, still checking in", async () => {
    const r: Several = several([of("send", 1), of("shell", 2)], [said("question", null, "Which?"), opens(() => r.w, 12), opens(() => r.w, 11)], "send", "shell");
    r.w.onAsk = (issue) => {
      if (!issue.title.includes("question")) return;
      r.w.in(9 * HOUR, () => {
        const [status] = [r.status(r.running!)!];
        expect(status.state).toBe("running");
        expect(r.w.now() - Date.parse(status.at)).toBeLessThan(HOUR);
      });
      r.w.in(10 * HOUR, () => r.w.comment(issue, "A"));
    };
    await r.go();
    expect(ids(r)).toEqual(["TASK-1", "TASK-2", "TASK-1"]);
    expect(r.started).toEqual(["send", "shell", "send"]);
  });

  it("goes before a lane that may start nothing because 8 merged PRs wait for a look, also when it is later on the list", async () => {
    const r: Several = several([of("send", 1), of("shell", 2)], [said("question", null, "Which?"), opens(() => r.w, 12), opens(() => r.w, 11)], "shell", "send");
    // Only send can start at first: shell's task comes when send has asked.
    r.w.tasks[1]!.status = "Draft";
    r.w.onAsk = (issue) => {
      if (!issue.title.includes("question")) return;
      Object.assign(r.w, { unreviewed: 8, tasks: r.w.tasks.map((t) => ({ ...t, status: "Ready" })) });
      r.w.in(3 * HOUR, () => r.w.comment(issue, "A"));
      r.w.in(9 * HOUR, () => void (r.w.unreviewed = 0));
    };
    await r.go();
    expect(ids(r)).toEqual(["TASK-1", "TASK-1", "TASK-2"]);
    expect(r.w.now() - START).toBeGreaterThan(9 * HOUR);
  });

  it("one level 4 task at a time over all lanes: a parked one holds up the other lane's", async () => {
    const level4 = { merge: "4", planStatus: "approved" };
    const r: Several = several([of("send", 1, level4), of("shell", 2, level4)], [said("question", null, "Which?"), opens(() => r.w, 11), opens(() => r.w, 12)], "send", "shell");
    r.w.onAsk = (issue) => issue.title.includes("question") && r.w.in(HOUR, () => r.w.comment(issue, "A"));
    await r.go();
    expect(ids(r)).toEqual(["TASK-1", "TASK-1", "TASK-2"]);
  });
});

describe("what the owner skips", () => {
  it("stays skipped for the whole run, however often the run comes back to the lane", async () => {
    const r: Several = several([of("send", 1), of("send", 2), of("shell", 3), of("shell", 4)], [
      said("question", null, "One?"), said("question", null, "Two?"),
      (_, held) => {
        const [one, two] = r.w.asks();
        one!.state = "closed";
        r.w.in(HOUR, () => r.w.comment(two!, "A"));
        r.w.pr(13, held);
        r.w.gate.set(13, [[wait("pending")]]);
        r.w.in(2 * HOUR, () => r.w.gate.set(13, [[]]));
        return said("pr", 13);
      },
      opens(() => r.w, 12), opens(() => r.w, 14),
    ], "send", "shell");
    expect(await r.go()).toBe(DONE);
    expect(ids(r)).toEqual(["TASK-1", "TASK-2", "TASK-3", "TASK-2", "TASK-4"]);
    expect(r.states.get("send")!.skipped).toEqual(["TASK-1"]);
  });

  it("comes back in a new run, and when its lane is started by itself", () => {
    const state = Object.assign(newState("send"), { skipped: ["TASK-1"], run: 5 });
    const start = { account: "a", pid: 1, now: 9 };
    const order = { turns: [], order: ["send"] };
    expect(beginLane(structuredClone(state), { ...start, run: { started: 5, ...order } }).skipped).toEqual(["TASK-1"]);
    expect(beginLane(structuredClone(state), { ...start, run: { started: 6, ...order } }).skipped).toEqual([]);
    expect(beginLane(structuredClone(state), start)).toMatchObject({ skipped: [], run: null });
  });
});

describe("when nothing can start", () => {
  it("a lane that couldn't start a task says so on the Lanes issue, and is tried again after the others", async () => {
    let note = "";
    const r: Several = several([of("send", 1), of("send", 2, { dependsOn: ["TASK-3"] }), of("shell", 3)], [opens(() => r.w, 11), (_, held) => {
      note = r.note("send");
      r.w.pr(13, held);
      return said("pr", 13);
    }, opens(() => r.w, 12)], "send", "shell");
    expect(await r.go()).toBe(DONE);
    expect(ids(r)).toEqual(["TASK-1", "TASK-3", "TASK-2"]);
    expect(note).toContain("nothing left can start: TASK-2 waits for TASK-3. It is tried again after the others");
  });

  it("it waits in one lane, looks every few minutes, tells the owner once, and goes on by itself", async () => {
    const r: Several = several([of("send", 1, { status: "Draft" }), of("shell", 2, { dependsOn: ["TASK-1"] })], [opens(() => r.w, 11), opens(() => r.w, 12)], "send", "shell");
    r.w.in(30 * HOUR, () => void (r.w.tasks[0]!.status = "Ready"));
    expect(await r.go()).toBe(DONE);
    expect(ids(r)).toEqual(["TASK-1", "TASK-2"]);
    // No lane was started over and over meanwhile.
    expect(r.started).toEqual(["send", "shell"]);
    const told = r.w.asks().filter((i) => i.title === "The lanes have nothing they can start");
    expect(told).toHaveLength(1);
    expect(told[0]!.body).toContain("**shell**: nothing left can start: TASK-2 waits for TASK-1");
  });

  it("a lane that ends at once without doing anything is started again only after a pause", async () => {
    const r = several([of("send", 1)], [], "send");
    const at: number[] = [];
    r.io.runLane = async () => {
      at.push(r.w.now());
      if (at.length === 5) r.w.mode = "off";
      return { why: "nothing left can start: x", did: false, code: 0 };
    };
    expect(await r.go()).toBe("AUTO_MERGE is off");
    expect(at.slice(1).map((t, i) => t - at[i]!).every((gap) => gap >= 2 * MIN)).toBe(true);
  });

  it("a lane that breaks off is tried again after a pause, and the owner hears it when that lasts", async () => {
    const r = several([of("send", 1)], [], "send");
    let tries = 0;
    r.io.runLane = async () => (++tries === 14 ? { code: 130 } : { code: 1 });
    expect(await r.go()).toBe("it was stopped on the PC");
    expect(r.w.now() - START).toBeGreaterThan(45 * MIN);
    expect(r.w.asks().map((i) => i.title)).toEqual(["The lanes keep failing"]);
  });
});

describe("a stop ends everything", () => {
  const two = (first: (r: Several) => void) => {
    const r: Several = several([of("send", 1), of("shell", 2)], [(_, held) => {
      r.w.pr(11, held);
      first(r);
      return said("pr", 11);
    }], "send", "shell");
    return r;
  };
  const comment = (r: Several, body: string) => r.w.comment(r.w.issues[0]!, body);

  it.each(["stop", "stop send"])("`%s` while a lane runs", async (body) => {
    const r = two((s) => comment(s, body));
    expect(await r.go()).toBe("the owner commented `stop`");
    expect(r.started).toEqual(["send"]);
    expect(r.states.get("send")!.tasks["TASK-1"]).toMatchObject({ phase: "pr", pr: 11 });
  });

  it.each(["stop", "stop send", "stop shell"])("`%s` that arrives while one lane hands over to the next", async (body) => {
    const r = two(() => {});
    // After the run's own look, and before the next lane's first one.
    r.between = (lane) => {
      if (lane !== "shell") return;
      const real = r.w.now();
      r.w.issues[0]!.comments.push({ id: 9999, body, created_at: new Date(real - 1).toISOString(), user: { login: OWNER, type: "User" } });
    };
    expect(await r.go()).toBe("the owner commented `stop`");
    expect(ids(r)).toEqual(["TASK-1"]);
  });

  it("a `stop` for another lane leaves that one out of the run, and the others go on", async () => {
    const r: Several = several([of("send", 1), of("shell", 2), of("books", 3)], [(_, held) => {
      comment(r, "stop shell");
      r.w.pr(11, held);
      return said("pr", 11);
    }, opens(() => r.w, 13)], "send", "shell", "books");
    await r.go();
    expect(r.started).toEqual(["send", "books"]);
  });

  it("the switch, in a lane and between two", async () => {
    const inLane = two((r) => void (r.w.mode = "off"));
    expect(await inLane.go()).toBe("AUTO_MERGE is off");
    const between = two(() => {});
    const run = between.io.runLane;
    between.io.runLane = async (...about) => {
      const end = await run(...about);
      between.w.mode = "off";
      return end;
    };
    expect(await between.go()).toBe("AUTO_MERGE is off");
    expect([inLane.started, between.started]).toEqual([["send"], ["send"]]);
  });

  it("Ctrl+C", async () => {
    const r = several([of("send", 1), of("shell", 2)], [], "send", "shell");
    r.io.runLane = async (lane) => (r.started.push(lane), { code: 130 });
    expect(await r.go()).toBe("it was stopped on the PC");
    expect(r.started).toEqual(["send"]);
  });

  it("only the owner's comments since the run began count, and each belongs to the lane that ran then", () => {
    const at = (min: number) => new Date(START + min * MIN).toISOString();
    const by = (min: number, body: string, login = OWNER) => ({ id: min, body, created_at: at(min), user: { login, type: "User" } });
    const run = { started: START, turns: [{ lane: "send", from: START + MIN }, { lane: "shell", from: START + 60 * MIN }] };
    const stops = (...comments: ReturnType<typeof by>[]) => {
      const { ends, out } = stopsOf(comments, OWNER, run);
      return [ends, [...out]];
    };
    expect(stops(by(-5, "stop"), by(5, "stop", "stranger"), by(5, "don't stop"))).toEqual([false, []]);
    expect(stops(by(5, "stop shell"))).toEqual([false, ["shell"]]);
    expect(stops(by(59, "Stop send."))).toEqual([true, []]);
    expect(stops(by(61, "stop send"))).toEqual([false, ["send"]]);
    expect(stops(by(61, "stop shell"))).toEqual([true, []]);
    expect(stops(by(61, "stop all"))).toEqual([true, []]);
  });
});

describe("one upkeep job at a time", () => {
  it("a job that waits for the owner in one lane keeps the next lane from starting another", async () => {
    const DAY = 24 * HOUR;
    const old = (job: string, days: number) => ({ job, at: START - days * DAY, sha: "sha", lane: "send", ended: "merged" });
    const r: Several = several([of("shell", 2), of("send", 1, { status: "Done" }), of("send", 3, { dependsOn: ["TASK-2"] })], [
      opens(() => r.w, 11, [{ kind: "owner", code: "no-task", text: "it finishes no task" }]), opens(() => r.w, 12), opens(() => r.w, 13), said("nothing"),
    ], "send", "shell");
    Object.assign(r.w, { upkeep: "on", record: { runs: [old("docs", 50), old("debt", 40)] } });
    r.w.onAsk = (i) => i.title.includes("merge #11") && r.w.in(DAY, () => r.w.merge(11));
    r.states.set("send", newState("send"));
    const state = r.states.get("send")!;
    // The run begins in send, where a job is due.
    state.tasks["upkeep-docs"] = r.w.io.jobs.start({ job: "docs", why: null, overdue: 0 } as Parameters<typeof r.w.io.jobs.start>[0], "send");
    await r.go();
    expect(ids(r)).toEqual(["upkeep-docs", "TASK-2", "TASK-3", "upkeep-debt"]);
  });
});

describe("--next --dry-run", () => {
  it("shows the order, how each lane stands and what would start, and changes nothing", () => {
    const r = several([of("send", 1), of("shell", 2), of("music", 3), of("watch", 4)], [], "send", "shell", "sned", "watch");
    r.running = "send";
    r.states.set("send", newState("send"));
    r.w.issues.push({ number: 50, title: "t", body: "", state: "open", user: { type: "Bot" }, labels: ["needs-you"], comments: [] });
    r.states.set("watch", Object.assign(newState("watch"), { tasks: { "TASK-4": { ...of("watch", 4), taskModel: "opus", phase: "asking", ask: { key: "k", title: "t", text: "t", issue: 50 } } } }));
    const before = JSON.stringify([[...r.states], r.w.issues]);
    const lines = () => describeOrder(surveyor(r.look)(readOrder(r.order), { tasks: r.w.tasks }), false, r.w.tasks);
    expect(lines()).toEqual([
      'The order (docs/AUTO-MERGE.md, "The lanes", on main):',
      "  1. send: it is running",
      "  2. shell: it can start TASK-2",
      "  3. sned: no task on main is in it",
      "  4. watch: it waits for you in #50 (TASK-4)",
      "  Not on the list, so never started: music",
      "",
      "Would start: shell.",
    ]);
    expect(JSON.stringify([[...r.states], r.w.issues])).toBe(before);
    r.w.tasks = r.w.tasks.filter((t) => t.id !== "TASK-2");
    expect(lines().at(-1)).toBe("Nothing can start now. It would wait in watch.");
  });
});

describe("the lane to start", () => {
  const look = (lane: string, work: Look["work"], waits: Look["waits"] = null): Look => ({ lane, work, waits, what: "" });
  it("a task in hand first, then the list's order; an answered one before a new one while no task may start", () => {
    const looks = [look("a", null, "owner"), look("b", "new"), look("c", "back"), look("d", "hand")];
    expect(chooseLane(looks, false)!.lane).toBe("d");
    expect(chooseLane(looks.slice(0, 3), false)!.lane).toBe("b");
    expect(chooseLane(looks.slice(0, 3), true)!.lane).toBe("c");
    expect(chooseLane(looks.slice(0, 2), true)!.lane).toBe("b");
  });
  it("with no work anywhere, one to wait in: for the owner first, then for a task; none when all is done", () => {
    expect(chooseLane([look("a", null), look("b", null, "tasks"), look("c", null, "owner")], false)!.lane).toBe("c");
    expect(chooseLane([look("a", null), look("b", null, "tasks")], false)!.lane).toBe("b");
    expect(chooseLane([look("a", null)], false)).toBeNull();
  });
});

describe("the list in docs/AUTO-MERGE.md", () => {
  const folder = (path: string) => readdirSync(path).filter((name) => /^TASK-\d+.*\.md$/.test(name)).map((name) => ({ name, text: readFileSync(`${path}/${name}`, "utf8").replaceAll("\r\n", "\n") }));

  it("parses, and names only lanes that have tasks", () => {
    const lanes = readOrder(readFileSync("docs/AUTO-MERGE.md", "utf8"));
    const real = new Set(readLaneTasks([...folder("docs/tasks"), ...folder("docs/tasks/archive")]).map((t) => t.lane));
    expect(lanes.length).toBeGreaterThan(0);
    expect(lanes.filter((lane) => !real.has(lane))).toEqual([]);
  });

  it("says what is wrong with one that can't be read", () => {
    expect(readOrder(text("send", "shell").replaceAll("\n", "\r\n"))).toEqual(["send", "shell"]);
    expect(() => readOrder("# Lanes\n")).toThrow(/no part "The lanes"/);
    expect(() => readOrder(text())).toThrow(/no numbered list/);
    expect(() => readOrder(text("send", "send"))).toThrow(/lists send twice/);
    expect(() => readOrder(text("send").replace("`send`: ", "send, "))).toThrow(/doesn't start with a lane's name in backticks/);
  });
});
