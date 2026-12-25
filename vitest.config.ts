import { defineConfig } from "vitest/config";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { NO_DATABASE_ENV, splitTestFiles } from "./scripts/lib/test-projects.mjs";

// Read when vitest starts: under --watch, a new file waits for a restart.
const { database, noDatabase } = splitTestFiles();

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // Next resolves server-only itself (no package installed); vitest needs a module to import.
      "server-only": fileURLToPath(new URL("./test/stubs/server-only.ts", import.meta.url)),
    },
  },
  test: {
    globalSetup: ["test/global-setup.ts"],
    projects: [
      {
        extends: true,
        test: {
          name: "no-database",
          include: noDatabase,
          fileParallelism: true,
          maxWorkers: Math.min(6, availableParallelism()),
          // Some of these start dozens of processes: 2 to 3 s alone, over the 5 s default with
          // another worktree's run alongside. Not for `database`, where 5 s catches a slow query.
          testTimeout: 30_000,
          env: NO_DATABASE_ENV,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "database",
          include: database,
          // One database, and every test starts by emptying it: one file at a time.
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});
