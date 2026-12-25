// Every page checks the session before it reads (docs/review/code-audit.md, batch A). The proxy tests only that a
// cookie is present, and a prefetch skips even that, so a page or a generateMetadata that forgets requireUserId()
// answers anyone. lib/auth is not mocked here: only the cookie jar is, holding a token nobody signed.
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { requireTestUrl } from "../scripts/lib/testdb.mjs";

let token: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "rt_session" && token ? { name, value: token } : undefined) }),
}));

type Page = { default: (props: unknown) => unknown; generateMetadata?: (props: unknown) => unknown };
const pages = import.meta.glob("../src/app/**/page.tsx") as Record<string, () => Promise<Page>>;
const SIGN_IN = "../src/app/login/page.tsx";
/** Old addresses that only redirect to the page that checks, reading nothing. */
const REDIRECTS = ["../src/app/watch/[id]/page.tsx", "../src/app/watch/[id]/season/[n]/page.tsx"];

let appSql: { end: () => Promise<void> };
beforeAll(async () => {
  process.env.DATABASE_URL = requireTestUrl();
  process.env.SESSION_SECRET = "fixture-secret";
  appSql = (await import("../src/db")).sql;
});
afterAll(() => appSql.end());
beforeEach(() => { token = undefined; });

const props = () => ({
  params: Promise.resolve({ id: "tv-1", n: "1", runId: "r", issueId: "1" }),
  searchParams: Promise.resolve({}),
});
/** Where a call redirects to, or what it did instead. */
async function outcome(call: () => unknown): Promise<string> {
  try {
    await call();
    return "answered";
  } catch (e) {
    const digest = String((e as { digest?: string }).digest ?? e);
    return digest.startsWith("NEXT_REDIRECT") ? digest.split(";")[2] : digest;
  }
}

describe.each([["a cookie nobody signed", "x"], ["no cookie, as a prefetch arrives", undefined]])("with %s", (_name, value) => {
  it("every page and its metadata go to /login", { timeout: 60_000 }, async () => {
    token = value;
    const wrong: string[] = [];
    let metadata = 0;
    for (const [file, load] of Object.entries(pages)) {
      if (file === SIGN_IN || REDIRECTS.includes(file)) continue;
      const page = await load();
      const body = await outcome(() => page.default(props()));
      if (body !== "/login") wrong.push(`${file}: ${body}`);
      if (!page.generateMetadata) continue;
      metadata++;
      const head = await outcome(() => page.generateMetadata!(props()));
      if (head !== "/login") wrong.push(`${file} generateMetadata: ${head}`);
    }
    expect(wrong).toEqual([]);
    expect(Object.keys(pages).length).toBeGreaterThan(40);
    expect(metadata).toBeGreaterThanOrEqual(5);
  });

  it("an old watch address goes on to the page that checks", async () => {
    token = value;
    for (const file of REDIRECTS) expect(await outcome(async () => (await pages[file]()).default(props()))).toMatch(/^\/watch\/title\//);
  });
});

describe("the proxy, with no cookie", () => {
  it("answers a write 401, so no screen takes the sign-in page for a save, and still redirects a visit", async () => {
    const { proxy } = await import("../src/proxy");
    for (const method of ["POST", "PATCH", "PUT", "DELETE"]) {
      const res = proxy(new NextRequest("http://ledger.test/api/settings", { method }));
      expect([method, res.status, res.headers.get("location")]).toEqual([method, 401, null]);
      expect(await res.json()).toEqual({ error: "not signed in" });
    }
    const visit = proxy(new NextRequest("http://ledger.test/api/export"));
    expect(visit.headers.get("location")).toBe("http://ledger.test/login?next=%2Fapi%2Fexport");
  });
});
