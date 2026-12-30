// Task 6.74 (TASK-362; docs/review/architecture-review.md AR-5, D-282): a new medium is missed nowhere. The real
// files are type-checked with one more medium in MEDIA and nothing else changed: each lookup that needs its words
// or its link must be an error, by name. The second half pins today's words and links.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { posix } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { ProgressEmpty, waitingLabel } from "../src/components/ProgressRows";
import { parkedMedia } from "../src/lib/inbox";
import { MEDIUMS, PROGRESS_TABS, type MediumChip, type ProgressTab } from "../src/lib/progress";

const MEDIA_FILE = "src/lib/last-medium.ts";
const LOOKUP_FILES = [
  "src/lib/progress.ts", "src/lib/inbox.ts", "src/components/nav/items.ts", "src/components/ProgressRows.tsx",
  "src/app/progress/page.tsx", "src/components/StartOn.tsx",
];
/** Not a file on disk: what the types must take once MEDIA has the new medium. */
const PROBE_FILE = "src/lib/media-lookups-probe.ts";
const PROBE = `
import type { ProgressRow } from "@/db/progress-queries";
import type { MediumChip } from "@/lib/progress";
export const row: ProgressRow["medium"] = "zines";
export const chip: MediumChip = "zines";
`;

/** The type errors with `zines` added to MEDIA, each as `file: the name it is reported at`. */
function errorsWithNewMedium(): string[] {
  const root = process.cwd().replaceAll("\\", "/");
  const { config } = ts.readConfigFile(`${root}/tsconfig.json`, ts.sys.readFile);
  const { options } = ts.convertCompilerOptionsFromJson(config.compilerOptions, root);
  const host = ts.createCompilerHost({ ...options, incremental: false });
  const relative = (file: string) => posix.relative(root.toLowerCase(), file.replaceAll("\\", "/").toLowerCase());
  const { readFile, fileExists, getSourceFile } = host;
  const text = (file: string): string | undefined => {
    if (relative(file) === PROBE_FILE) return PROBE;
    if (relative(file) !== MEDIA_FILE) return undefined;
    const before = readFile(file)!;
    const after = before.replace(/(export const MEDIA = \[[^\]]*)\]/, '$1, "zines"]');
    if (after === before) throw new Error(`no MEDIA list in ${MEDIA_FILE}`);
    return after;
  };
  host.fileExists = (file) => relative(file) === PROBE_FILE || fileExists(file);
  host.readFile = (file) => text(file) ?? readFile(file);
  host.getSourceFile = (file, version, ...rest) => {
    const changed = text(file);
    return changed === undefined ? getSourceFile(file, version, ...rest) : ts.createSourceFile(file, changed, version, true);
  };
  const files = [...LOOKUP_FILES, PROBE_FILE];
  const program = ts.createProgram(files.map((f) => `${root}/${f}`), { ...options, incremental: false }, host);
  return files.flatMap((file) => {
    const source = program.getSourceFile(`${root}/${file}`)!;
    return program.getSemanticDiagnostics(source).map((d) => `${file}: ${source.text.slice(d.start!, d.start! + d.length!)}`);
  });
}

describe("a medium added to MEDIA and nowhere else (AC-1)", () => {
  it("is a type error at every lookup that needs its words or its link, and nowhere else", () => {
    expect(errorsWithNewMedium()).toEqual([
      "src/lib/progress.ts: ON_PROGRESS",
      "src/lib/inbox.ts: PARKED_GROUP",
      "src/components/ProgressRows.tsx: MEDIUM_NAME",
      "src/components/ProgressRows.tsx: MEDIUM_ICON",
      "src/components/ProgressRows.tsx: WAITING",
      "src/components/ProgressRows.tsx: EMPTY",
      "src/app/progress/page.tsx: CHIP_NAMES",
      "src/components/StartOn.tsx: WORDS",
    ]);
  }, 120_000);
});

describe("today's words and links (AC-1)", () => {
  it("a waiting row says what it waits for, by its medium", () => {
    expect(waitingLabel(0, "books")).toBe("Waiting for the next one");
    expect(waitingLabel(2, "books")).toBe("Waiting · 2 not in the Library");
    expect(waitingLabel(0, "comics")).toBe("Waiting for the next one");
    expect(waitingLabel(2, "watch")).toBe("Waiting for a new season");
  });

  it("music has no rows on /progress until TASK-244: no chip, no waiting words, no empty state of another's (task 9.2)", () => {
    expect(MEDIUMS).not.toContain("music");
    expect(waitingLabel(0, "music")).toBeNull();
    for (const tab of PROGRESS_TABS) expect(renderToStaticMarkup(createElement(ProgressEmpty, { tab, medium: "music" }))).toBe("");
  });

  const LIBRARY = { href: "/books/list", label: "Open the Library" };
  const RUNS = { href: "/comics/runs", label: "Open Runs" };
  const WATCH = { href: "/watch", label: "Open Watch" };
  const FOLLOW = "Follow a series as Reading to see it here.";
  const EVERY_BOOK = "A series, shelf or run with every book or issue read lands here.";
  it.each<[MediumChip, ProgressTab, { href: string; label: string }, string]>([
    ["all", "middle", LIBRARY, FOLLOW],
    ["all", "completed", LIBRARY, EVERY_BOOK],
    ["books", "middle", LIBRARY, FOLLOW],
    ["books", "completed", LIBRARY, EVERY_BOOK],
    ["comics", "middle", RUNS, "Runs you start land here."],
    ["comics", "completed", RUNS, EVERY_BOOK],
    ["watch", "middle", WATCH, "A show you have started, or a franchise part-watched, lands here."],
    ["watch", "completed", WATCH, "A show or franchise with every season or title watched lands here."],
  ])("the empty state of %s, %s", (medium, tab, action, words) => {
    const out = renderToStaticMarkup(createElement(ProgressEmpty, { tab, medium }));
    expect(out).toContain(words);
    expect(out).toContain(`href="${action.href}"`);
    expect(out).toContain(action.label);
  });

  it("every medium with a chip has its waiting words and its empty states: a null is only for one without", () => {
    for (const medium of MEDIUMS) {
      if (medium !== "all") expect(waitingLabel(0, medium), medium).toBeTruthy();
      for (const tab of PROGRESS_TABS) {
        expect(renderToStaticMarkup(createElement(ProgressEmpty, { tab, medium })), `${medium}, ${tab}`).not.toBe("");
      }
    }
  });

  it("the parked review's badges are the media with something parked, in the navigation's order", () => {
    expect(parkedMedia({ watch: 1, books: 2 })).toEqual(["books", "watch"]);
    expect(parkedMedia({ watch: 1, books: 0 })).toEqual(["watch"]);
    expect(parkedMedia({})).toEqual([]);
  });
});
