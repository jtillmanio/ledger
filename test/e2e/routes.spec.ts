// @area: shared
// Task 1.8c: the dashboard routes and the `/` redirect, in a real browser. The
// pages move one level down (`/comics/runs`, `/books/list`), `/` opens the
// medium last touched, and a stale session goes to sign-in. The checks that
// need no layout run once (the w390-light project); the screenshots and the
// sideways-scroll check run at every width, light and dark.
import { expect, test } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { testSql } from "../db";
import { E2E_RUN_ID, E2E_RUN_TITLE, E2E_UNLISTED_ID, FLOOR, axeBuilder, expectNoHorizontalScroll, hydrated, screenshot } from "./helpers";

// A check with no layout in it: runs once, in w390-light.
const ONCE = { tag: "@at-w390-light" };

test("a garbage session goes to /login for a page and gets 401 from a route handler", { tag: ["@at-w390-light", "@critical"] }, async ({ browser, baseURL }) => {
  // No stored sign-in: the only credential is a cookie that is present and wrong,
  // which gets past the proxy's presence check and meets the signature check.
  const garbage = { name: "rt_session", value: "garbage", domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax" as const, expires: -1 };
  const context = await browser.newContext({ baseURL, storageState: { cookies: [garbage], origins: [] } });
  try {
    // A page with a loading.tsx streams, so the redirect is the browser's to follow, not a 307.
    const page = await context.newPage();
    for (const path of ["/comics", "/comics/runs", "/books/list"]) {
      await page.goto(path);
      await page.waitForURL("**/login**");
      expect(new URL(page.url()).pathname, path).toBe("/login");
    }

    const api = await context.request.get("/api/export", { maxRedirects: 0 });
    expect(api.status()).toBe(401);
  } finally {
    await context.close();
  }
});

test("signed out, the icon and robots.txt answer 200 with no trip to /login (task 0.14)", ONCE, async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  try {
    const robots = await context.request.get("/robots.txt", { maxRedirects: 0 });
    expect(robots.status()).toBe(200);
    expect(robots.headers()["content-type"]).toMatch(/^text\/plain/);
    expect(await robots.text()).toMatch(/^Disallow: \/$/m);

    const icon = await context.request.get("/favicon.ico", { maxRedirects: 0 });
    expect(icon.status()).toBe(200);
    expect(icon.headers()["content-type"]).toMatch(/^image\//);
  } finally {
    await context.close();
  }
});

test("each route answers with its own screen", { tag: ["@at-w390-light", "@critical"] }, async ({ page }) => {
  const h1 = page.getByRole("heading", { level: 1 });

  await page.goto("/comics");
  await expect(h1).toHaveText("Where you are");
  // The dashboard links to the list, and the list sits at /comics/runs.
  await page.getByRole("link", { name: "All runs" }).click();
  await page.waitForURL("**/comics/runs");
  await expect(h1).toHaveText("Runs");
  // A chip filters in place, on the same route.
  await page.getByRole("link", { name: "In progress" }).click();
  await page.waitForURL("**/comics/runs?state=reading");

  await page.goto("/books/list");
  await expect(h1).toHaveText("Library");
  await expect(page.getByRole("link", { name: /^Everything$/ })).toHaveAttribute("href", "/books/list");

  // The Plan item leads to the plan page (task 2.10, AC-2).
  await page.locator('a[href="/books/plan"]:visible').first().click();
  await page.waitForURL("**/books/plan");
  await expect(h1).toHaveText("Plan");

  // GET /books renders the books dashboard, no redirect (task 2.2, AC-4).
  const res = await page.goto("/books");
  expect(new URL(page.url()).pathname).toBe("/books");
  expect(res!.request().redirectedFrom()).toBeNull();
  await expect(h1).toHaveText("Books");
  await expect(page.locator('main [data-slot="now"]')).toHaveCount(1);
});

test("each page's own name is in the browser tab (6.93)", ONCE, async ({ page }) => {
  test.setTimeout(120_000);
  const names = [
    ["/books", "Books"], ["/books/list", "Library"], ["/books/status", "Books by status"], ["/books/plan", "Plan"],
    ["/books/top", "Top books"], ["/books/releases", "Coming out"], ["/books/collection", "Collection"],
    ["/comics", "Comics"], ["/comics/runs", "Runs"], ["/comics/status", "Runs by status"],
  ];
  for (const [path, name] of names) {
    await page.goto(path);
    await expect(page, path).toHaveTitle(`${name} · Ledger`);
  }

  // A tap sets the title another way than a load does.
  await page.goto("/comics");
  await page.getByRole("link", { name: "All runs" }).click();
  await expect(page).toHaveTitle("Runs · Ledger");

  // A sheet opened over the list says what it shows, and Back gives the list its name again.
  await page.goto("/books/list");
  const book = page.locator('a[href^="/book/"]:visible').first();
  await hydrated(book); // an earlier click would load the book's full page
  await book.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page).toHaveTitle("Book · Ledger");
  await page.goBack();
  await expect(page).toHaveTitle("Library · Ledger");

  await page.goto("/comics"); // other specs read the last-medium cookie
});

test("an item's page has the item's own name in the browser tab, and an unknown one is not found (6.93)", ONCE, async ({ page }) => {
  test.setTimeout(180_000);
  const sql = testSql();
  const id = "e2e-rt-named";
  const clean = async () => {
    await sql`DELETE FROM book_series WHERE id = ${id}`;
    await sql`DELETE FROM book_universes WHERE id = ${id}`;
    await sql`DELETE FROM authors WHERE id = ${id}`;
    await sql`DELETE FROM shelves WHERE id IN (${id}, ${`${id}-watch`})`;
    await sql`DELETE FROM franchises WHERE id = ${id}`;
  };
  try {
    await clean();
    await sql`INSERT INTO book_series (id, name) VALUES (${id}, 'E2E Rt Series')`;
    await sql`INSERT INTO book_universes (id, name) VALUES (${id}, 'E2E Rt Universe')`;
    await sql`INSERT INTO authors (id, name) VALUES (${id}, 'E2E Rt Author')`;
    await sql`INSERT INTO shelves (id, name, user_id, kind) VALUES
      (${id}, 'E2E Rt Shelf', ${E2E_USER}, 'books'), (${`${id}-watch`}, 'E2E Rt Watch shelf', ${E2E_USER}, 'titles')`;
    await sql`INSERT INTO franchises (id, name) VALUES (${id}, 'E2E Rt Franchise')`;
    const items = [
      ["/comics/", E2E_RUN_ID, E2E_RUN_TITLE], ["/books/series/", id, "E2E Rt Series"],
      ["/books/universes/", id, "E2E Rt Universe"], ["/books/authors/", id, "E2E Rt Author"],
      ["/books/shelves/", id, "E2E Rt Shelf"], ["/watch/franchise/", id, "E2E Rt Franchise"],
      ["/watch/shelves/", `${id}-watch`, "E2E Rt Watch shelf"],
    ];
    for (const [under, item, name] of items) {
      await page.goto(`${under}${item}`);
      await expect(page, under).toHaveTitle(`${name} · Ledger`);
      await expect(page.getByRole("heading", { level: 1 }), under).toHaveText(name);

      await page.goto(`${under}e2e-rt-nope`);
      await expect(page.getByRole("heading", { level: 1 }), under).toHaveText("Page not found");
      await expect(page, under).toHaveTitle("Ledger");
    }
  } finally {
    await clean();
    await sql.end();
  }
  await page.goto("/comics"); // other specs read the last-medium cookie
});

test("a run page's back link goes to /comics/runs", ONCE, async ({ page }) => {
  await page.goto(`/comics/${E2E_RUN_ID}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(E2E_RUN_TITLE);
  await page.getByRole("link", { name: "All runs" }).click();
  await page.waitForURL("**/comics/runs");
});

test("/ opens the medium you last touched, and comics for a fresh profile", ONCE, async ({ page, context }) => {
  await page.goto("/books/list");
  await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/books"); // the books dashboard (task 2.2, AC-4)

  await page.goto("/comics");
  await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/comics");

  // A fresh profile: signed in, with no history.
  await context.clearCookies({ name: "ledger_medium" });
  await page.goto("/");
  expect(new URL(page.url()).pathname).toBe("/comics");
});

test("a <Link> prefetch of a medium does not change the medium you last touched", ONCE, async ({ request }) => {
  const prefetch = { rsc: "1", "next-router-prefetch": "1" };
  const prefetched = await request.get("/books/list", { headers: prefetch, maxRedirects: 0 });
  expect(prefetched.headers()["set-cookie"]).toBeUndefined();
  const segment = await request.get("/books/list", {
    headers: { ...prefetch, "next-router-segment-prefetch": "/_tree" }, maxRedirects: 0,
  });
  expect(segment.headers()["set-cookie"]).toBeUndefined();
  // The same path as a visit does write it: the matcher, not the path, told them apart.
  const visited = await request.get("/books/list", { maxRedirects: 0 });
  expect(visited.headers()["set-cookie"]).toMatch(/^ledger_medium=books;.*HttpOnly;.*SameSite=lax/i);
});

test("opening a book makes Books the medium you last touched, and a prefetch of it doesn't (6.44)", ONCE, async ({ request }) => {
  await request.get("/comics");
  const book = `/book/${E2E_UNLISTED_ID}`;
  const prefetch = { rsc: "1", "next-router-prefetch": "1" };
  const prefetched = await request.get(book, { headers: prefetch, maxRedirects: 0 });
  expect(prefetched.headers()["set-cookie"]).toBeUndefined();
  const segment = await request.get(book, {
    headers: { ...prefetch, "next-router-segment-prefetch": "/_tree" }, maxRedirects: 0,
  });
  expect(segment.headers()["set-cookie"]).toBeUndefined();
  const visited = await request.get(book, { maxRedirects: 0 });
  expect(visited.status()).toBe(200);
  expect(visited.headers()["set-cookie"]).toMatch(/^ledger_medium=books;/);
});

test("no same-origin link on any page answers 404", ONCE, async ({ page }) => {
  test.setTimeout(120_000);
  const pages = [
    "/comics", "/comics/runs", `/comics/${E2E_RUN_ID}`, `/comics/${E2E_RUN_ID}/add`, "/books/list", "/books/add", "/inbox", "/login",
    "/comics/status", "/comics/status?tab=next", "/books/status", "/books/status?tab=next", "/books/list?status=to_read&level=someday",
  ];
  const checked = new Set<string>();
  for (const path of pages) {
    await page.goto(path);
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")!));
    for (const href of hrefs) {
      if (href.startsWith("//") || checked.has(href)) continue;
      checked.add(href);
      const res = await page.request.get(href, { maxRedirects: 0 });
      expect(res.status(), `${href} (linked from ${path})`).toBeLessThan(400);
    }
  }
  // The nav is on every page, so at least these were followed.
  for (const href of ["/", "/comics", "/books/list", "/inbox", "/comics/runs", "/books/list", `/comics/${E2E_RUN_ID}/add`, "/books/list?status=to_read"]) {
    expect(checked, href).toContain(href);
  }
});

// Saying the words on a button presses it only when its name holds them (6.86). axe judges a page as it
// stands, and skips a button whose words are only symbols: the pressed state and the open sheets are
// asserted by their own screens' specs.
test("a button's name holds the words on it, on every page at 390 and 1280px (6.86)", ONCE, async ({ page }) => {
  test.setTimeout(120_000);
  const run = `/comics/${E2E_RUN_ID}`;
  const books = [
    "list", "list?status=to_read&level=someday", "add", "collection", "plan", "releases", "series", "shelves",
    "started", "status", "status?tab=next", "status?tab=done", "top", "universes",
  ];
  const watch = ["add", "franchises", "list", "shelves", "status", "status?tab=next", "status?tab=done"];
  const pages = [
    "/comics", "/comics/runs", "/comics/status", "/comics/status?tab=next", "/comics/status?tab=done",
    run, `${run}/add`, `${run}/issue/e2e-comic-1`, `${run}/issue/e2e-comic-5`,
    "/books", ...books.map((p) => `/books/${p}`), `/book/${E2E_UNLISTED_ID}`,
    "/watch", ...watch.map((p) => `/watch/${p}`),
    "/inbox", "/login", "/music", "/music/add", "/parked", "/progress", "/settings", "/settings/calibre",
  ];
  const phone = { width: 390, height: 844 };
  const desktop = { width: 1280, height: 844 };
  const bad: string[] = [];
  const sql = testSql();
  const day = today();
  const quarter = `${day.slice(0, 4)}-Q${Math.ceil(Number(day.slice(5, 7)) / 3)}`;
  // The plan rail draws only what is planned: one block tall enough for its title, and four that fold into a stack.
  const planned = [250_000, 3_000, 3_000, 3_000, 3_000].map((words, i) => ({ id: `e2e-names-${i}`, words, at: i + 1 }));
  try {
    // A book in hand, or nothing draws *Finished it*.
    await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, 'e2e-book-1', 'reading')`;
    for (const b of planned) {
      await sql`INSERT INTO books (id, title, word_count, word_count_source) VALUES (${b.id}, ${`E2E Named ${b.at}`}, ${b.words}, 'stated')`;
      await sql`INSERT INTO book_status (user_id, book_id, status) VALUES (${E2E_USER}, ${b.id}, 'to_read')`;
      await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${b.id}, ${quarter}, ${b.at})`;
    }
    await page.setViewportSize(phone);
    for (const path of pages) {
      await page.goto(path);
      // Without the wait, axe judges the loading skeleton.
      await expect(page.locator('[aria-busy="true"]'), path).toHaveCount(0);
      // CSS alone chooses the thumb bar or the header, so a resize needs no reload.
      for (const size of [phone, desktop]) {
        await page.setViewportSize(size);
        // The words shown, not the names: what the sweep has to find to judge.
        if (path === run) await expect(page.locator(".queue-verbs button", { hasText: "Read next" })).toBeVisible();
        if (path === `${run}/issue/e2e-comic-1`) await expect(page.locator(".irec-toggle", { hasText: "✓ read" })).toBeVisible();
        if (path === "/settings") await expect(page.locator(".stepper button.val")).toHaveCount(5);
        if (path === "/books" && size === desktop) await expect(page.locator(".headverbs button", { hasText: "Finished it" })).toBeVisible();
        if (path === "/books/plan") {
          await expect(page.locator(".qb .qt", { hasText: "E2E Named 1" })).toBeVisible();
          await expect(page.locator(".qb.stack .ql", { hasText: "+4" })).toBeVisible();
        }
        // Excused: the next-issue strip shows *4 / 12* and is named *4 of 12*.
        const results = await (await axeBuilder(page))
          .withRules(["label-content-name-mismatch"]).exclude('a.nextis[aria-label^="Next: "]').analyze();
        for (const node of results.violations.flatMap((v) => v.nodes)) bad.push(`${path} at ${size.width}: ${node.html}`);
      }
      await page.setViewportSize(phone);
    }
  } finally {
    await sql`DELETE FROM book_status WHERE user_id = ${E2E_USER} AND book_id = 'e2e-book-1'`;
    await sql`DELETE FROM reading_plan WHERE book_id LIKE 'e2e-names-%'`;
    await sql`DELETE FROM books WHERE id LIKE 'e2e-names-%'`;
    await sql.end();
  }
  expect(bad).toEqual([]);
});

for (const [name, path] of [["comics-dashboard", "/comics"], ["comics-runs", "/comics/runs"], ["books-list", "/books/list"]]) {
  test(`${path} fits the viewport`, FLOOR, async ({ page }, testInfo) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await screenshot(page, testInfo, name);
  });
}

// The status screens exist (task 1.9): each answers 200 and names itself, in the tab the URL asks for.
for (const [path, h1] of [["/comics/status", "Runs by status"], ["/books/status", "Books by status"]]) {
  test(`${path} answers with its h1 and a tab strip`, FLOOR, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: h1 })).toBeVisible();
    await expect(page.getByRole("tablist", { name: "Status" }).getByRole("tab")).toHaveCount(3);
  });
}
