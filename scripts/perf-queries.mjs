// How long each page's queries take, on made-up data at the library's size (docs/UPKEEP.md § App speed). It fills
// and empties the TEST database, and nothing else.
//
//   npm run perf:queries                      the slowest queries, and every page's total
//   npm run perf:queries -- --explain /books  that page's query plans as well
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { parseArgs } from "node:util";

const { values } = parseArgs({ options: { explain: { type: "string" } } });
// Vitest finds no runner from a folder spelled `c:\`.
const cwd = realpathSync.native(process.cwd());
const { status } = spawnSync(process.execPath, ["node_modules/vitest/vitest.mjs", "run", "--config", "vitest.perf.config.ts"],
  { cwd, stdio: "inherit", env: { ...process.env, ...(values.explain && { PERF_EXPLAIN: values.explain }) } });
process.exitCode = status ?? 1;
