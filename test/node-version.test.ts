/** One Node version (D-45): what runs, what Vercel is told, and what the typecheck knows (task 6.61). */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const major = (version: string) => /\d+/.exec(version)?.[0];

it("`.nvmrc`, `engines.node` and `@types/node` name the same major version", () => {
  const pkg = JSON.parse(readFileSync("package.json", "utf8"));
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const runs = major(readFileSync(".nvmrc", "utf8"));
  expect(runs).toMatch(/^\d+$/);
  expect({
    engines: major(pkg.engines.node),
    types: major(pkg.devDependencies["@types/node"]),
    installed: major(lock.packages["node_modules/@types/node"].version),
  }).toEqual({ engines: runs, types: runs, installed: runs });
});
