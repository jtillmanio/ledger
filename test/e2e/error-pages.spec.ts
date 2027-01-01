// @area: shared
// Task 6.84, part 1 of 2 (TASK-389, SA-92): *Try again* on an error page asks the server again, in a real
// browser on the TEST database. A read is made to fail by a value in this spec's own rows that Postgres
// can't work with, so no table or view is touched and no other spec can notice: `/parked` multiplies the
// page count by the words per page, and the book's page takes a read's start from its finish. The press on
// every error page is test/error-pages.test.tsx.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { testSql, type TestSql } from "../db";
import { computedStyle, hydrated } from "./helpers";

// Both tests write: once, in w390-light.
const ONCE = { tag: "@at-w390-light" };
const BOOK = { id: "e2e-ep-book", title: "E2E Ep Parked", pages: 300, finished: "2025-01-09" };

async function db<T>(fn: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await fn(sql);
  } finally {
    await sql.end();
  }
}

/** Its status and its read go with it. */
const clean = () => db((sql) => sql`DELETE FROM books WHERE id = ${BOOK.id}`);
const pages = (n: number) => db((sql) => sql`UPDATE books SET page_count = ${n} WHERE id = ${BOOK.id}`);
const finished = (day: string) => db((sql) => sql`UPDATE read_events SET finished_on = ${day} WHERE book_id = ${BOOK.id}`);

test.beforeEach(async () => {
  await clean();
  await db(async (sql) => {
    await sql`INSERT INTO books (id, title, page_count) VALUES (${BOOK.id}, ${BOOK.title}, ${BOOK.pages})`;
    await sql`INSERT INTO book_status (user_id, book_id, status, parked_on)
              VALUES (${E2E_USER}, ${BOOK.id}, 'parked', '2025-02-01')`;
    await sql`INSERT INTO read_events (user_id, book_id, started_on, started_on_precision, finished_on, finished_on_precision)
              VALUES (${E2E_USER}, ${BOOK.id}, '2025-01-01', 'exact', ${BOOK.finished}, 'exact')`;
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

test("Try again asks again, and the page comes back once its read works", ONCE, async ({ page }) => {
  let documents = 0;
  page.on("request", (r) => {
    if (r.resourceType() === "document") documents += 1;
  });
  const line = page.getByRole("alert").filter({ hasText: "Couldn't load what you've parked." });
  const again = page.getByRole("button", { name: "Try again" });
  const book = page.getByRole("link", { name: BOOK.title });
  try {
    await pages(2147483647);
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

    await pages(BOOK.pages);
    await again.click();
    await expect(book).toBeVisible();
    await expect(line).toHaveCount(0);
    expect(documents).toBe(1);
  } finally {
    await pages(BOOK.pages);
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
