// @area: shared
// Task 6.84 (TASK-389, TASK-390; SA-92, SA-01, SA-02): a page that can't load, or isn't there, says so, in a
// real browser on the TEST database. A read is made to fail by a value in this spec's own rows that the read
// can't work with, so no table or view is touched and no other spec can notice: `/parked` and `/books` multiply
// a page count by the words per page, `/comics` takes the year of a cover date, the book's page takes a read's
// start from its finish, `/inbox` works out the day of its note and `/settings` the day of the last Calibre
// sync. Then the app's own not-found page. The press on every error page, and that every page has one, are
// test/error-pages.test.tsx.
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import {
  computedStyle,
  contrastFailures,
  expectNoAxeViolations,
  expectNoDanger,
  expectNoHorizontalScroll,
  hydrated,
  screenshot,
  tokenColour,
} from "./helpers";

// Every test writes: once, in w390-light. Each sets its own sizes and themes.
const ONCE = { tag: "@at-w390-light" };
const BOOK = { id: "e2e-ep-book", title: "E2E Ep Parked", pages: 300, finished: "2025-01-09" };
const READING = { id: "e2e-ep-reading", title: "E2E Ep Reading", pages: 300 };
const RUN = "e2e-ep-run";
const ISSUE = { id: "e2e-ep-issue", label: "E2E Ep (2001) #1", date: "2001-01-01" };
const NOTE = "E2E Ep note";
// A year Postgres holds and JavaScript can't. It stops `/books` too, so it never outlives its test.
const SYNCED = "200000-01-01";

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** A book's status and reads go with it, and a run's or an issue's placement with either. */
const clean = () =>
  db(async (sql) => {
    await sql`DELETE FROM runs WHERE id = ${RUN}`;
    await sql`DELETE FROM issues WHERE id = ${ISSUE.id}`;
    await sql`DELETE FROM books WHERE id IN (${BOOK.id}, ${READING.id})`;
    await sql`DELETE FROM inbox WHERE raw_text = ${NOTE}`;
    await sql`DELETE FROM calibre_syncs WHERE ran_at = ${SYNCED}`;
  });
const pages = (id: string, n: number) => db((sql) => sql`UPDATE books SET page_count = ${n} WHERE id = ${id}`);
const finished = (day: string) => db((sql) => sql`UPDATE read_events SET finished_on = ${day} WHERE book_id = ${BOOK.id}`);
const covered = (day: string) => db((sql) => sql`UPDATE issues SET cover_date = ${day} WHERE id = ${ISSUE.id}`);

test.beforeEach(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO books (id, title, page_count)
              VALUES (${BOOK.id}, ${BOOK.title}, ${BOOK.pages}), (${READING.id}, ${READING.title}, ${READING.pages})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on)
              VALUES (${E2E_USER}, ${BOOK.id}, 'parked', '2025-02-01')`;
    await sql`INSERT INTO book_status (user_id, book_id, status, started_on, started_on_precision)
              VALUES (${E2E_USER}, ${READING.id}, 'reading', '2025-02-01', 'exact')`;
    await sql`INSERT INTO read_events (user_id, book_id, started_on, started_on_precision, finished_on, finished_on_precision)
              VALUES (${E2E_USER}, ${BOOK.id}, '2025-01-01', 'exact', ${BOOK.finished}, 'exact')`;
    await sql`INSERT INTO runs (id, title) VALUES (${RUN}, 'E2E Ep Run')`;
    await sql`INSERT INTO issues (id, label, cover_date, cover_date_source)
              VALUES (${ISSUE.id}, ${ISSUE.label}, ${ISSUE.date}, 'hand')`;
    await sql`INSERT INTO run_issues (run_id, issue_id, sequence) VALUES (${RUN}, ${ISSUE.id}, 1)`;
    await sql`INSERT INTO inbox (user_id, raw_text) VALUES (${E2E_USER}, ${NOTE})`;
  });
});

test.afterAll(clean);

/** The answer to the request a press sends: the page again, as the router asks for it. */
const askedAgain = (page: Page) =>
  page.waitForResponse((r) => new URL(r.url()).pathname === "/parked" && r.request().headers()["rsc"] !== undefined);

/** Gives `button` the focus by keyboard, so that it draws its ring. */
async function tabTo(page: Page, button: Locator) {
  await button.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
}

/** Counts the documents the browser loads: a way back that reloads the app counts. */
function documentLoads(page: Page) {
  const loads = { count: 0 };
  page.on("request", (r) => {
    if (r.resourceType() === "document") loads.count += 1;
  });
  return loads;
}

const navigation = (page: Page) => page.locator("header.bar, nav").filter({ visible: true }).first();

// The `ui.viewports` sizes (.claude/kit.json).
const VIEWPORTS = [[360, 780], [390, 844], [412, 915], [768, 1024], [1024, 768], [1280, 800]] as const;
const AXE = ["color-contrast", "link-name", "button-name", "landmark-one-main", "region",
  "page-has-heading-one", "heading-order", "target-size"];

/** The UX floor on an error or not-found page, light and dark, at each size. */
async function floor(page: Page, info: TestInfo, name: string) {
  // The page's one way on.
  const way = page.locator("main").locator("button, a");
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    for (const [width, height] of VIEWPORTS) {
      await page.setViewportSize({ width, height });
      const ground = await computedStyle(page.locator("body"), ["background-color"]);
      expect(ground["background-color"]).toBe(await tokenColour(page, "--page"));
      await expect(navigation(page)).toBeVisible();
      await expectNoHorizontalScroll(page);
      expect((await way.boundingBox())?.height).toBeGreaterThanOrEqual(24);
      await screenshot(page, info, `${name}-${width}-${colorScheme}`);
      if (width === 360 || width === 1280) {
        await expectNoAxeViolations(page, AXE);
        expect(await contrastFailures(page)).toEqual([]);
        await expectNoDanger(page);
      }
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
}

test("Try again asks again, and the page comes back once its read works", ONCE, async ({ page }) => {
  const documents = documentLoads(page);
  const line = page.getByRole("alert").filter({ hasText: "Couldn't load what you've parked." });
  const again = page.getByRole("button", { name: "Try again" });
  const book = page.getByRole("link", { name: BOOK.title });
  try {
    await pages(BOOK.id, 2147483647);
    await page.goto("/parked");
    await expect(line).toHaveText("× Couldn't load what you've parked.");
    await expect(page.locator("header.bar")).toBeVisible();

    await hydrated(again);
    expect((await again.boundingBox())?.height).toBeGreaterThanOrEqual(24);
    await tabTo(page, again);
    expect(await computedStyle(again, ["outline-style", "outline-width"])).toEqual({ "outline-style": "solid", "outline-width": "2px" });

    // The read still fails: the press asks, and the line stays.
    const still = askedAgain(page);
    await page.keyboard.press("Enter");
    await (await still).finished();
    await expect(line).toBeVisible();

    await pages(BOOK.id, BOOK.pages);
    await again.click();
    await expect(book).toBeVisible();
    await expect(line).toHaveCount(0);
    expect(documents.count).toBe(1);
  } finally {
    await pages(BOOK.id, BOOK.pages);
  }
});

test("in a sheet, Try again brings the sheet back over its page", ONCE, async ({ page }) => {
  const sheet = page.getByRole("dialog");
  const line = sheet.getByRole("alert").filter({ hasText: "Couldn't load this book." });
  const again = sheet.getByRole("button", { name: "Try again" });
  const book = page.getByRole("link", { name: BOOK.title });
  try {
    await page.goto("/parked");
    await hydrated(book);
    await finished("infinity");
    await book.click();
    await expect(line).toBeVisible();

    await finished(BOOK.finished);
    await hydrated(again);
    await again.click();
    await expect(sheet.getByRole("heading", { name: BOOK.title })).toBeVisible();
    await expect(line).toHaveCount(0);
    await expect(page).toHaveURL(`/book/${BOOK.id}`);
    await expect(page.locator("main h1")).toHaveText("Parked");
  } finally {
    await finished(BOOK.finished);
  }
});

const COMICS = {
  path: "/comics",
  line: "× Couldn't load your comics.",
  heading: "Where you are",
  bad: () => covered("infinity"),
  good: () => covered(ISSUE.date),
};
const FAILING = [
  COMICS,
  {
    path: "/books",
    line: "× Couldn't load your books.",
    heading: "Books",
    bad: () => pages(READING.id, 2147483647),
    good: () => pages(READING.id, READING.pages),
  },
  {
    path: "/inbox",
    line: "× Couldn't load your inbox.",
    heading: "Capture",
    bad: () => db((sql) => sql`UPDATE inbox SET created_at = 'infinity' WHERE raw_text = ${NOTE}`),
    good: () => db((sql) => sql`UPDATE inbox SET created_at = now() WHERE raw_text = ${NOTE}`),
  },
  {
    path: "/settings",
    line: "× Couldn't load your settings.",
    heading: "Settings",
    bad: () => db((sql) => sql`INSERT INTO calibre_syncs (ran_at, report) VALUES (${SYNCED}, '{}')`),
    good: () => db((sql) => sql`DELETE FROM calibre_syncs WHERE ran_at = ${SYNCED}`),
  },
];

for (const { path, line: text, heading, bad, good } of FAILING) {
  test(`${path} that can't load keeps the navigation, and Try again brings it back`, ONCE, async ({ page }, info) => {
    const documents = documentLoads(page);
    // Inside <main>: Next's route announcer is an alert too, and never goes.
    const line = page.locator("main").getByRole("alert").filter({ hasText: "Couldn't load" });
    const again = page.getByRole("button", { name: "Try again" });
    try {
      await bad();
      await page.goto(path);
      await expect(line).toHaveText(text);
      await floor(page, info, `error${path.replace("/", "-")}`);

      await hydrated(again);
      await good();
      await again.click();
      await expect(page.locator("main h1")).toHaveText(heading);
      await expect(line).toHaveCount(0);
      expect(documents.count).toBe(1);
    } finally {
      await good();
    }
  });
}

test("with comics down, Books still opens", ONCE, async ({ page }) => {
  const heading = page.locator("main h1");
  try {
    await COMICS.bad();
    // A phone: the thumb bar went with the dashboard, and the top bar's medium button is left.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(COMICS.path);
    await expect(heading).toHaveText("Comics");
    const medium = page.getByRole("button", { name: "Comics, switch medium" });
    await hydrated(medium);
    await medium.click();
    await page.getByRole("dialog", { name: "Switch medium" }).getByRole("link", { name: "Books" }).click();
    await expect(heading).toHaveText("Books");

    // A desktop: the sidebar.
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(COMICS.path);
    await expect(heading).toHaveText("Comics");
    const books = page.locator('a[href="/books"]').filter({ visible: true }).first();
    await hydrated(books);
    await books.click();
    await expect(heading).toHaveText("Books");
  } finally {
    await COMICS.good();
  }
});

test("a wrong address and a run that doesn't exist are the app's not-found page", ONCE, async ({ page }, info) => {
  const documents = documentLoads(page);
  const link = page.locator("main a");
  for (const path of ["/nope", `/comics/${RUN}/nope`, "/comics/nope"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(page.locator("main"), path).toHaveCount(1);
    await expect(page.locator("h1"), path).toHaveText("Page not found");
    await expect(link, path).toHaveCount(1);
    await expect(navigation(page), path).toBeVisible();
  }
  await floor(page, info, "not-found");

  // The way back goes to the medium last used, without loading the app again.
  await hydrated(link);
  const before = documents.count;
  await link.click();
  await expect(page.locator("main h1")).toHaveText("Where you are");
  expect(documents.count).toBe(before);

  // A run that is there answers as before.
  expect((await page.goto(`/comics/${RUN}`))?.status()).toBe(200);
});
