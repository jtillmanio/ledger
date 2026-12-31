// Task 6.78 (AR-7, D-282): the browser sends a write one way, `send` (src/lib/send.ts). What it answers and when it
// throws, over a real server on this machine; and that nothing but the named files still builds a write by hand.
import { readFileSync, readdirSync } from "node:fs";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { send, sendOutside } from "@/lib/send";

let server: Server;
let url: string;
/** What the server does with the next request, and what it has been sent. */
let respond: (res: ServerResponse) => void;
let got: { method?: string; type?: string; body: string }[] = [];

beforeAll(async () => {
  server = createServer((req: IncomingMessage, res) => {
    let body = "";
    req.on("data", (chunk) => { body += chunk; });
    req.on("end", () => {
      got.push({ method: req.method, type: req.headers["content-type"], body });
      respond(res);
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/x`;
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});
afterEach(() => {
  got = [];
  vi.unstubAllGlobals();
});

const answers = (status: number, body: string) => {
  respond = (res) => { res.writeHead(status, { "content-type": "application/json" }); res.end(body); };
};
/** The headers and half a body, then `then`. */
const halfway = (status: number, then: (res: ServerResponse) => void) => {
  respond = (res) => {
    res.writeHead(status, { "content-type": "application/json", "content-length": "100" });
    res.write('{"error":', () => then(res));
  };
};
/** What `send` threw. */
const thrown = async (sending: Promise<unknown>) => {
  const outcome = await sending.then((answer) => ({ answer }), (error: unknown) => ({ error }));
  expect(outcome).toHaveProperty("error");
  return (outcome as { error: Error }).error;
};

describe("send", () => {
  it.each(["POST", "PATCH", "DELETE"] as const)("%s sends the JSON body and its header, and answers the route's body", async (method) => {
    answers(200, '{"change":{"id":7}}');
    expect(await send(url, method, { a: 1, b: null })).toEqual({ ok: true, body: { change: { id: 7 } } });
    expect(got).toEqual([{ method, type: "application/json", body: '{"a":1,"b":null}' }]);
  });

  it.each([400, 404, 409])("answers a %i with the route's reason", async (status) => {
    answers(status, '{"error":"It has changed since.","reason":"closed"}');
    expect(await send(url, "POST", {})).toEqual({
      ok: false, status, error: "It has changed since.", body: { error: "It has changed since.", reason: "closed" },
    });
  });

  it.each([
    ["no error", '{"reason":"closed"}', { reason: "closed" }],
    ["a blank error", '{"error":"  "}', { error: "  " }],
    ["an error that isn't text", '{"error":{"code":"23505"}}', { error: { code: "23505" } }],
    ["null", "null", {}],
    ["text, not an object", '"duplicate key"', {}],
    ["an HTML page", "<html>Bad gateway</html>", {}],
    ["nothing", "", {}],
  ])("a 409 with %s has no reason", async (_what, text, body) => {
    answers(409, text);
    expect(await send(url, "POST", {})).toEqual({ ok: false, status: 409, error: null, body });
  });

  it.each([500, 503])("throws on a %i, whatever it says", async (status) => {
    answers(status, '{"error":"connect ECONNREFUSED"}');
    expect((await thrown(send(url, "POST", {}))).message).not.toContain("ECONNREFUSED");
  });

  it("throws on a 2xx that isn't JSON: nothing says it saved", async () => {
    answers(200, "<html>Sign in</html>");
    await thrown(send(url, "POST", {}));
  });

  it("throws when the connection drops, before the answer or part-way through it", async () => {
    respond = (res) => res.destroy();
    expect((await thrown(send(url, "POST", {}))).name).not.toBe("AbortError");
    for (const status of [200, 409]) {
      halfway(status, (res) => res.destroy());
      expect((await thrown(send(url, "POST", {}))).name, String(status)).not.toBe("AbortError");
    }
  });

  it("an aborted signal rejects with the abort, before the answer or part-way through it", async () => {
    const before = new AbortController();
    respond = () => before.abort();
    expect((await thrown(send(url, "POST", {}, { signal: before.signal }))).name).toBe("AbortError");
    for (const status of [200, 409]) {
      const during = new AbortController();
      halfway(status, () => setTimeout(() => during.abort(), 50));
      expect((await thrown(send(url, "POST", {}, { signal: during.signal }))).name, String(status)).toBe("AbortError");
    }
  });

  it("keepalive reaches the request, so a save finishes as the page closes", async () => {
    const fetched = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => Response.json({}));
    vi.stubGlobal("fetch", fetched);
    await send("/api/settings", "PATCH", {}, { keepalive: true });
    await send("/api/settings", "PATCH", {});
    expect(fetched.mock.calls.map(([, init]) => init.keepalive)).toEqual([true, undefined]);
  });
});

// For a route that asks an outside service, whose 5xx says why (TMDB failing is a 502, no key a 503).
describe("sendOutside", () => {
  it.each([502, 503, 409])("answers a %i with its status and body", async (status) => {
    answers(status, '{"status":"error","reason":"unconfigured"}');
    expect(await sendOutside(url, "POST", {})).toEqual({
      ok: false, status, error: null, body: { status: "error", reason: "unconfigured" },
    });
  });

  it("answers a 2xx as send does", async () => {
    answers(200, '{"ok":true}');
    expect(await sendOutside(url, "POST", {})).toEqual({ ok: true, body: { ok: true } });
  });

  it("answers a 502 that isn't JSON with an empty body", async () => {
    answers(502, "<html>Bad gateway</html>");
    expect(await sendOutside(url, "POST", {})).toEqual({ ok: false, status: 502, error: null, body: {} });
  });

  it("throws on a dropped connection and an abort", async () => {
    respond = (res) => res.destroy();
    expect((await thrown(sendOutside(url, "POST", {}))).name).not.toBe("AbortError");
    const before = new AbortController();
    respond = () => before.abort();
    expect((await thrown(sendOutside(url, "POST", {}, { signal: before.signal }))).name).toBe("AbortError");
  });
});

/**
 * The files that still build a JSON write themselves, by the task that converts each. A file that is converted comes
 * off, and nothing is added: a new write calls `send`. TASK-373 empties it.
 */
const STILL_BY_HAND = [
  // TASK-372: books
  "src/components/AddBooks.tsx", "src/components/AllReads.tsx", "src/components/BookNote.tsx",
  "src/components/BookPosition.tsx", "src/components/BookSearch.tsx", "src/components/BookShelves.tsx",
  "src/components/BookStatus.tsx", "src/components/CalibreDecide.tsx", "src/components/NewShelf.tsx",
  "src/components/OwnedToggles.tsx", "src/components/ParkedRow.tsx", "src/components/PasteBooks.tsx",
  "src/components/RankSorter.tsx", "src/components/ShelfBooks.tsx", "src/components/StartedSeries.tsx",
  "src/components/TopBooks.tsx", "src/components/WholeList.tsx", "src/components/releasesCall.ts",
  "src/components/sendName.ts", "src/components/useBookWrite.ts", "src/lib/book-add.ts", "src/lib/follow-offer.ts",
  // TASK-373: planning
  "src/components/CarriedNotice.tsx", "src/components/CloseRows.tsx", "src/components/FinishSeries.tsx",
  "src/components/LookBack.tsx", "src/components/PlanDraft.tsx", "src/components/PlanRecipe.tsx",
  "src/components/PlanSheet.tsx", "src/components/RebalanceSheet.tsx",
];

/** Not the browser's: the outside services the server calls, and `send` itself. */
const NOT_A_SCREEN = ["hardcover", "metron", "musicbrainz", "tmdb", "send"].map((name) => `src/lib/${name}.ts`);

/** Whether a file builds a JSON request itself: it calls `fetch` and makes a JSON body, or names its type. */
const buildsOne = (text: string) => /\bfetch\(/.test(text) && /JSON\.stringify\(|content-type/i.test(text);

describe("no file builds its own JSON write", () => {
  it("but the ones still to change", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).map((f) => `src/${f.replaceAll("\\", "/")}`)
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("src/app/api/") && !NOT_A_SCREEN.includes(f));
    expect(files.length).toBeGreaterThan(300);
    expect(files.filter((f) => buildsOne(readFileSync(f, "utf8"))).sort()).toEqual([...STILL_BY_HAND].sort());
  });

  it.each([
    ["a write", 'await fetch("/api/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ a }) })', true],
    ["one with its body made first", 'const body = JSON.stringify({ a });\nawait fetch(url, { method, body });', true],
    ["one with its headers apart", 'const headers = { "Content-Type": "application/json" };\nfetch(url, { method: "PATCH", headers, body });', true],
    ["a read", 'const res = await fetch("/api/x", { cache: "no-store" });', false],
    ["a write through send", 'const res = await send("/api/x", "POST", { a });', false],
    ["JSON that isn't sent", "const stored = JSON.stringify(lines);", false],
  ])("the search sees %s", (_what, text, builds) => {
    expect(buildsOne(text)).toBe(builds);
  });
});
