// @area: books
// Task 6.37 (TASK-179): a book's cover before its title on the books status rows, in a browser. Every Done row,
// *Stopped*'s too, draws the Library's 28×42 box: the image for a book with a cover, its initials without one,
// the placeholder with *Show covers* off; In flight's and Up next's rows draw it too (the plan gate's choice).
// The images are lazy and a cover arriving moves no row. No outside request is made: the cover host is fake,
// and its small copies, asked of wsrv.nl (task 4.3b), are answered by `routeCovers` with a one-pixel image.
// The books are made here under `e2e-sc-` ids and removed after the last test. Each test sets its own
// viewport and theme or has no layout in it, so each runs once, in w390-light.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { COVERS_COOKIE, coverSrc } from "../../src/lib/covers";
import { contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, routeCovers, screenshot } from "./helpers";

const ONCE = { tag: "@at-w390-light" };
const AXE = ["image-alt", "color-contrast", "link-name", "button-name", "aria-allowed-attr", "duplicate-id-aria", "target-size"];

const HOST = "https://covers.e2e.test";
// A one-pixel PNG: what the fake cover host answers every cover request with.
const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64",
);

type Seed = { id: string; title: string; status: "read" | "dnf" | "reading" | "to_read"; finished: string | null; cover: string | null; initials: string };
const seed = (key: string, title: string, status: Seed["status"], finished: string | null, covered: boolean, initials: string): Seed =>
  ({ id: `e2e-sc-${key}`, title, status, finished, cover: covered ? `${HOST}/sc-${key}.png` : null, initials });

const DONE = [
  seed("read", "E2E Sc Covered Read", "read", "2025-05-01", true, "ESC"),
  seed("bare", "E2E Sc Bare Read", "read", "2025-04-01", false, "ESB"),
  seed("stop", "E2E Sc Covered Stopped", "dnf", "2025-03-01", true, "ESC"),
  seed("nostop", "E2E Sc Naked Stopped", "dnf", "2025-02-01", false, "ESN"),
];
const FLIGHT = seed("flight", "E2E Sc Flying", "reading", null, true, "ESF");
const DECK = seed("deck", "E2E Sc Waiting", "to_read", null, false, "ESW");

/** Books read long ago, enough that the oldest sits well past the browser's lazy-loading distance. */
const DEEP = 80;

async function withSql<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => withSql(async (sql) => {
  await sql`DELETE FROM reading_plan WHERE book_id LIKE 'e2e-sc-%'`;
  await sql`DELETE FROM book_status WHERE book_id LIKE 'e2e-sc-%'`;
  await sql`DELETE FROM books WHERE id LIKE 'e2e-sc-%'`;
});

async function insert(sql: TestSql, b: Seed) {
  await sql`INSERT INTO books (id, title, cover_url) VALUES (${b.id}, ${b.title}, ${b.cover})`;
  await sql`INSERT INTO book_status (user_id, book_id, status, finished_on, finished_on_precision)
            VALUES (${E2E_USER}, ${b.id}, ${b.status}, ${b.finished}, ${b.finished ? "exact" : "none"})`;
}

test.beforeAll(async () => {
  await clean();
  await withSql(async (sql) => {
    for (const b of [...DONE, FLIGHT, DECK]) await insert(sql, b);
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES (${E2E_USER}, ${DECK.id}, 'on_deck', (SELECT COALESCE(MAX(ordinal), 0) + 1 FROM reading_plan WHERE user_id = ${E2E_USER} AND period = 'on_deck'))`;
  });
});
test.afterAll(clean);

/** Every cover's small copy answered here, after `delayMs`; each stored URL asked is recorded. */
async function fakeCovers(page: Page, delayMs = 0) {
  const asked: string[] = [];
  await routeCovers(page, async (route, cover) => {
    asked.push(cover.url);
    if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ status: 200, contentType: "image/png", body: PIXEL });
  });
  return asked;
}

const panel = (page: Page) => page.getByRole("tabpanel");
// On deck's row is a reorder row (task 5.33, TASK-208): the same cover and text between its handle and its ⋯.
const row = (page: Page, b: Seed) =>
  panel(page).locator("article.row, li.qrow").filter({ has: page.locator(".row-title", { hasText: b.title }) });

/** The Done tab, hydrated, with *Stopped* opened. */
async function openDone(page: Page) {
  await page.goto("/books/status?tab=done");
  await hydrated(panel(page).locator("article.row .status-toggle").first());
  const stopped = panel(page).locator("details.stopped");
  await stopped.locator("summary").click();
  await expect(stopped.locator("article.row").first()).toBeVisible();
}

/** The row's cover box: 28×42, first in the row (after the handle on a reorder row), left of the title and level with the top of its text. */
async function expectCoverBox(r: Locator, b: Seed) {
  const cv = r.locator("> .rcv");
  await expect(cv, b.title).toHaveCount(1);
  await cv.scrollIntoViewIfNeeded();
  const box = (await cv.boundingBox())!;
  expect([Math.round(box.width), Math.round(box.height)], b.title).toEqual([28, 42]);
  expect(await r.evaluate((el) => [...el.children].find((c) => !c.classList.contains("drag"))!.classList.contains("rcv")), b.title).toBe(true);
  const title = (await r.locator(".row-title").boundingBox())!;
  expect(box.x + box.width, `${b.title}: before the title`).toBeLessThanOrEqual(title.x);
  expect(Math.abs(box.y - title.y), `${b.title}: top-aligned`).toBeLessThanOrEqual(6);
  // Decorative beside the title: the title link is still the row's name.
  await expect(cv).toHaveAttribute("aria-hidden", "true");
  await expect(r.getByRole("link", { name: b.title, exact: true })).toBeVisible();
  if (b.cover) {
    const img = cv.locator("img");
    await expect(img).toHaveAttribute("alt", "");
    await expect(img).toHaveAttribute("loading", "lazy");
    await expect(img).toHaveAttribute("src", coverSrc(b.cover, 28));
    await expect(cv, b.title).toHaveClass("cv rcv");
  } else {
    await expect(cv.locator("img")).toHaveCount(0);
    await expect(cv).toHaveText(b.initials);
    await expect(cv).toHaveClass("cv rcv none");
  }
}

test("every Done row, Stopped's too, has a 28×42 cover box before its title; In flight's and Up next's rows too (AC-1, AC-3, AC-4)", ONCE, async ({ page }, info) => {
  await fakeCovers(page);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[390, 844], [1280, 800]]) {
      await page.setViewportSize({ width, height });
      await openDone(page);
      const rows = panel(page).locator("article.row");
      expect(await rows.count()).toBeGreaterThanOrEqual(DONE.length);
      await expect(panel(page).locator("article.row > .rcv")).toHaveCount(await rows.count());
      for (const b of DONE) await expectCoverBox(row(page, b), b);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, AXE);
      expect(await contrastFailures(page), `done ${width} ${colorScheme}`).toEqual([]);
      await screenshot(page, info, `status-covers-done-${width}-${colorScheme}`);

      await page.goto("/books/status");
      await hydrated(row(page, FLIGHT).locator(".status-toggle"));
      await expectCoverBox(row(page, FLIGHT), FLIGHT);
      // *Finished* stays at the row's end, level with the row's middle.
      const whole = (await row(page, FLIGHT).boundingBox())!;
      const verb = (await row(page, FLIGHT).locator(".row-verbs").boundingBox())!;
      expect(Math.abs(verb.x + verb.width - (whole.x + whole.width))).toBeLessThanOrEqual(1);
      expect(Math.abs(verb.y + verb.height / 2 - (whole.y + whole.height / 2))).toBeLessThanOrEqual(2);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `status-covers-in-flight-${width}-${colorScheme}`);

      await page.goto("/books/status?tab=next");
      await hydrated(row(page, DECK).locator(".status-toggle"));
      await expectCoverBox(row(page, DECK), DECK);
      await expectNoHorizontalScroll(page);
      await expectNoAxeViolations(page, AXE);
      await screenshot(page, info, `status-covers-up-next-${width}-${colorScheme}`);
    }
  }
});

test("with Show covers off, every Done box is the placeholder with its initials, and no image is requested (AC-1)", ONCE, async ({ page, baseURL }) => {
  const asked = await fakeCovers(page);
  await page.context().addCookies([{ name: COVERS_COOKIE, value: "off", url: baseURL! }]);
  await openDone(page);
  const rows = await panel(page).locator("article.row").count();
  await expect(panel(page).locator("article.row > .rcv.none")).toHaveCount(rows);
  for (const b of DONE) {
    await expect(row(page, b).locator("> .rcv")).toHaveText(b.initials);
  }
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  // A moment for any image the page was going to ask for.
  await page.waitForTimeout(500);
  expect(asked, "image requests").toEqual([]);
  await expect(panel(page).locator("img")).toHaveCount(0);
});

test("the Done tab's images load lazily, and a cover arriving moves no row: scrolled end to end, it shifts under 0.1 (AC-2)", ONCE, async ({ page }) => {
  await withSql(async (sql) => {
    for (let i = 1; i <= DEEP; i++) {
      // Newest finish first: number 1, the oldest day, draws last of the dated books.
      const day = new Date(Date.UTC(1901, 0, i)).toISOString().slice(0, 10);
      await insert(sql, seed(`deep-${i}`, `E2E Sc Deep ${String(i).padStart(3, "0")}`, "read", day, true, "ESD"));
    }
  });
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) {
        if (!e.hadRecentInput) (window as unknown as { shift: number }).shift += e.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  // A slow host, so the images arrive while the page scrolls rather than before.
  const asked = await fakeCovers(page, 150);
  await page.goto("/books/status?tab=done");
  await hydrated(panel(page).locator("article.row .status-toggle").first());
  const last = `${HOST}/sc-deep-1.png`;
  const bottom = panel(page).locator("article.row").filter({ has: page.locator(".row-title", { hasText: "E2E Sc Deep 001" }) });
  await expect(bottom.locator("> .rcv img")).toHaveAttribute("loading", "lazy");
  // The covers near the top have been asked for; the bottom one, far below the fold, has not.
  await expect.poll(() => asked.length).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  expect(asked).not.toContain(last);

  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += window.innerHeight / 2) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
  });
  await bottom.scrollIntoViewIfNeeded();
  await expect.poll(() => asked).toContain(last);
  await expect(bottom.locator("> .rcv")).toHaveClass("cv rcv");
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.1);
});
