// Where a right passcode lands (`next` comes from the query string), and the
// flags on the session cookie (test audit P15-login-next, P15-login-httponly).
import { beforeAll, describe, expect, it } from "vitest";

const PASSCODE = "correct horse battery staple";
let POST: (req: Request) => Promise<Response>;

beforeAll(async () => {
  process.env.APP_PASSCODE = PASSCODE;
  process.env.SESSION_SECRET = "test-session-secret";
  process.env.OWNER_ID = "justin";
  POST = (await import("../src/app/api/login/route")).POST;
});

function signIn(next?: string) {
  const body = new URLSearchParams({ passcode: PASSCODE });
  if (next !== undefined) body.set("next", next);
  return POST(new Request("https://ledger.test/api/login", { method: "POST", body }));
}

const landing = async (next?: string) => (await signIn(next)).headers.get("location");

describe("POST /api/login, right passcode", () => {
  it.each(["/runs", "/books/status?tab=shelf"])("follows a path on this site: %s", async (next) => {
    expect(await landing(next)).toBe(`https://ledger.test${next}`);
  });

  it.each([
    "//other.test",
    "//other.test/runs",
    "/\\other.test",
    "/\t/other.test",
    "https://other.test/runs",
    "runs",
    "//",
  ])("goes home instead of %j", async (next) => {
    expect(await landing(next)).toBe("https://ledger.test/");
  });

  it("goes home without a next", async () => {
    expect(await landing()).toBe("https://ledger.test/");
  });

  it("sets the session cookie HttpOnly, Secure and SameSite=Lax", async () => {
    const cookie = (await signIn()).headers.get("set-cookie")!.toLowerCase();
    expect(cookie).toContain("rt_session=");
    expect(cookie).toContain("httponly");
    expect(cookie).toContain("secure");
    expect(cookie).toContain("samesite=lax");
  });
});
