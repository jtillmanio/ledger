// How the lane script reaches the owner: a needs-you issue, once for each key
// (docs/AUTO-MERGE.md § Asking the owner). A lane uses it, and so does a run of
// several lanes (lane-order.mjs). `state` holds a name (`lane`) and what was
// `told` already; `io` is the same as in lane-runner.mjs.
import { ASK_LABEL, leaks, markerOf } from "./lane-issues.mjs";

const SECOND = 1000;

export function reachOwner(state, io) {
  const { pages, say, sleep, now } = io;
  const findAsk = (key) => pages(`repos/${io.repo}/issues?labels=${ASK_LABEL}&state=all`).find((i) => i.user?.type === "Bot" && markerOf(i.body, "ask") === key);

  /** Opens a needs-you issue, once per key, and returns its number. */
  async function ask({ key, title, text }, waits = true) {
    const held = findAsk(key);
    if (held) return held.number;
    const found = leaks(`${title}\n${text}`);
    if (found.length) {
      const file = io.keep(key, `${title}\n\n${text}\n`);
      say(`The text for the owner holds ${found.join(" and ")}, so it stays on this PC: ${file}`);
      title = `Lane ${state.lane} needs you`;
      text = `The text looked like it held ${found.join(" and ")}, so it isn't shown here. It is on the PC, in \`.claude/state/lanes/${key}.md\`.`;
    }
    io.startIssues({ key, title: title.slice(0, 200), body: text.slice(0, 50_000), reply: String(waits) });
    for (let i = 0; i < 36; i++) {
      await sleep(10 * SECOND);
      const issue = findAsk(key);
      if (!issue) continue;
      say(`Asked in #${issue.number}: ${title}`);
      return issue.number;
    }
    throw new Error(`the issue "${title}" didn't appear: see the runs of the Lane issues workflow`);
  }

  /** Tells the owner something once: the key says what "once" means. Failing to tell never stops the lane. */
  async function tell(key, title, text) {
    if (state.told[key]) return;
    try {
      await ask({ key, title, text }, false);
      state.told[key] = now();
      io.save(state);
    } catch (e) {
      say(`Couldn't tell the owner "${title}": ${e.message}`);
    }
  }

  return { ask, tell };
}
