// Where each screen is in design/mockups.html, and design/mockups-index.md's
// line ranges brought in step with it (scripts/mockups-index.mjs).

const SCREEN = /<section class="screen(?: [^"]*)?"[^>]*\bdata-id="([^"]+)"/;
/** An index row: its first cell one id in backticks, its last the range. */
const ROW = /^(\| `([^`]+)` \|.*\| )(\d+–\d+)( \|\r?)$/;

/** Each screen's lines, `start–end`, counted from 1, by id. */
export function screenRanges(mockup) {
  const ranges = new Map();
  let open = null;
  mockup.split(/\r?\n/).forEach((line, i) => {
    const id = SCREEN.exec(line)?.[1];
    if (id) open = { id, start: i + 1 };
    if (open && line.startsWith("</section>")) {
      ranges.set(open.id, `${open.start}–${i + 1}`);
      open = null;
    }
  });
  return ranges;
}

/**
 * The index with every row's range as the mockup has it. `changed` lists the
 * rows that moved; `missing` the rows whose screen the mockup doesn't have,
 * left as they are. Only the last cell is ever rewritten.
 */
export function syncIndex(index, mockup) {
  if (/^(<{7}|={7}|>{7})/m.test(index)) {
    throw new Error("design/mockups-index.md has conflict markers: keep both sides' wording and either side's numbers, then run this again.");
  }
  const ranges = screenRanges(mockup);
  const changed = [];
  const missing = [];
  const text = index.split("\n").map((line) => {
    const m = ROW.exec(line);
    if (!m) return line;
    const [, head, id, was, tail] = m;
    const now = ranges.get(id);
    if (!now) missing.push(id);
    if (!now || now === was) return line;
    changed.push({ id, was, now });
    return `${head}${now}${tail}`;
  }).join("\n");
  return { text, changed, missing };
}
