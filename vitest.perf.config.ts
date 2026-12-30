// `npm run perf:queries` (scripts/perf-queries.mjs): the one file that times the pages' queries, never part of `npm test`.
import { mergeConfig } from "vitest/config";
import base from "./vitest.config";

export default mergeConfig({ ...base, test: { globalSetup: base.test?.globalSetup } }, {
  test: { include: ["test/query-times.perf.ts"], disableConsoleIntercept: true },
});
