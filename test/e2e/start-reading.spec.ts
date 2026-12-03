// @area: books
// Task 5.30: a book found in the Library starts in one tap. With a search typed, a To read or Unlisted row
// carries *Start reading*; every To read and Unlisted row's `⋯` offers *Start reading* and *Start listening*.
// One tap is the badge's own write with today's start and no date step; the toast says so and offers
// *Change date* (the row's *Started*, on *Today*) and Undo. The books are made here under a word the rest of
// the suite doesn't use, and put back before every test, since each one writes.
import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E_USER } from "../../scripts/lib/e2e.mjs";
import { today } from "../../src/lib/finish-date";
import { testSql, type TestSql } from "../db";
import {
  FEEL, contrastFailures, expectNoAxeViolations, expectNoHorizontalScroll, hydrated, screenshot, toastSettled,
} from "./helpers";

const AXE = [
  "button-name", "link-name", "color-contrast", "aria-allowed-attr", "aria-allowed-role", "aria-prohibited-attr",
  "aria-valid-attr-value", "aria-hidden-focus", "landmark-unique", "duplicate-id-aria", "target-size", "label",
  "nested-interactive",
];
/** AC-1's Check: at 390 and 1280. */
const AT_390_AND_1280 = { tag: ["@at-w390-light", "@at-w1280-light"] };
/** Writes and reads back once. */
const ONCE = { tag: "@at-w390-light" };

/** Every book matches `zephyrine`; none is planned but the two of AC-3. The genre lists them without a search. */
const WORD = "zephyrine";
const GENRE = "Zephyrinecore";
const B = {
  toRead: { id: "e2e-onetap-to-read", title: "E2E Zephyrine To Read Book", status: "to_read" },
  unlisted: { id: "e2e-onetap-unlisted", title: "E2E Zephyrine Unlisted Book", status: "unlisted" },
  read: { id: "e2e-onetap-read", title: "E2E Zephyrine Read Book", status: "read" },
  reading: { id: "e2e-onetap-reading", title: "E2E Zephyrine Reading Book", status: "reading" },
  listening: { id: "e2e-onetap-listening", title: "E2E Zephyrine Listening Book", status: "listening" },
  dnf: { id: "e2e-onetap-dnf", title: "E2E Zephyrine Stopped Book", status: "dnf" },
  parked: { id: "e2e-onetap-parked", title: "E2E Zephyrine Parked Book", status: "parked" },
  planBadge: { id: "e2e-onetap-plan-badge", title: "E2E Zephyrine Planned Badge Book", status: "to_read" },
  planTap: { id: "e2e-onetap-plan-tap", title: "E2E Zephyrine Planned Tap Book", status: "to_read" },
} as const;
const IDS = Object.values(B).map((b) => b.id);
/** A quarter no other spec plans in. */
const QUARTER = "2029-Q4";

async function db<T>(work: (sql: TestSql) => Promise<T>): Promise<T> {
  const sql = testSql();
  try {
    return await work(sql);
  } finally {
    await sql.end();
  }
}

const clean = () => db(async (sql) => {
  await sql`DELETE FROM read_events WHERE book_id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM reading_plan WHERE book_id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM book_status WHERE book_id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM book_genres WHERE book_id = ANY(${IDS}::text[])`;
  await sql`DELETE FROM books WHERE id = ANY(${IDS}::text[])`;
});

test.beforeEach(async () => {
  await clean();
  await db(async (sql) => {
    for (const b of Object.values(B)) {
      const inProgress = b.status === "reading" || b.status === "listening";
      await sql`INSERT INTO books (id, title) VALUES (${b.id}, ${b.title})`;
      await sql`INSERT INTO book_genres (book_id, genre) VALUES (${b.id}, ${GENRE})`;
      await sql`INSERT INTO book_status (user_id, book_id, status, parked_on, started_on, started_on_precision, finished_on, finished_on_precision)
        VALUES (${E2E_USER}, ${b.id}, ${b.status}, ${b.status === "parked" ? "2026-10-01" : null},
                ${inProgress ? "2026-09-01" : null}, ${inProgress ? "exact" : "none"},
                ${b.status === "read" ? "2026-03-17" : null}, ${b.status === "read" ? "exact" : "none"})`;
    }
    await sql`INSERT INTO reading_plan (user_id, book_id, period, ordinal) VALUES
      (${E2E_USER}, ${B.planBadge.id}, ${QUARTER}, 1), (${E2E_USER}, ${B.planTap.id}, ${QUARTER}, 2)`;
  });
});
test.afterAll(clean);

const row = (page: Page, title: string) =>
  page.locator("article.book-row").filter({ has: page.locator(".row-title", { hasText: new RegExp(`^${title}$`) }) });
const badge = (r: Locator) => r.getByRole("button", { name: /^Status: / });
const startButton = (r: Locator) => r.getByRole("button", { name: /^Start reading/ });
const toast = (page: Page) => page.locator(".toast");
const status = (id: string) => db(async (sql) => {
  const [r] = await sql`SELECT status, started_on::text AS started_on, started_on_precision AS precision
    FROM book_status WHERE user_id = ${E2E_USER} AND book_id = ${id}`;
  return r ? { status: r.status, started_on: r.started_on, precision: r.precision } : null;
});

async function search(page: Page) {
  await page.goto(`/books/list?q=${WORD}`);
  await hydrated(startButton(row(page, B.toRead.title)));
}

/** The row's `⋯`, open: its items' names. */
async function menuItems(page: Page, r: Locator, title: string) {
  const more = r.getByRole("button", { name: `More for ${title}` });
  await hydrated(more);
  await more.click();
  const items = await page.getByRole("menu", { name: `More for ${title}` }).getByRole("menuitem").allTextContents();
  await page.keyboard.press("Escape");
  return items;
}

test("one tap starts a To read book from a search; Undo, Change date, a Read row, the ⋯ and Listening (AC-1)", AT_390_AND_1280, async ({ page }) => {
  await search(page);
  const r = row(page, B.toRead.title);

  // A Read row shows no button.
  await expect(row(page, B.read.title)).toHaveCount(1);
  await expect(startButton(row(page, B.read.title))).toHaveCount(0);

  await expect(badge(r)).toHaveText("Status: to read");
  await startButton(r).click();
  await expect(badge(r)).toHaveText("Status: reading");
  // No date step: nothing opened on the row.
  await expect(r.getByRole("group", { name: "Started" })).toHaveCount(0);
  await expect(toast(page).locator(".toast-label")).toHaveText(`${B.toRead.title}: reading`);
  await expect(toast(page).locator(".toast-detail")).toHaveText("Started today");
  await expect.poll(() => status(B.toRead.id)).toEqual({ status: "reading", started_on: today(), precision: "exact" });
  await expectNoAxeViolations(page, AXE);

  // Undo puts it back To read, with no start.
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(badge(r)).toHaveText("Status: to read");
  await expect.poll(() => status(B.toRead.id)).toEqual({ status: "to_read", started_on: null, precision: "none" });
  await expect(startButton(r)).toBeVisible();

  // Again, then *Change date* opens *Started* on *Today*.
  await startButton(r).click();
  await expect(badge(r)).toHaveText("Status: reading");
  await toast(page).getByRole("button", { name: "Change date" }).click();
  const started = r.getByRole("group", { name: "Started" });
  await expect(started).toBeVisible();
  await expect(started.getByRole("radio", { name: "Today" })).toBeChecked();
  await expect(started.getByRole("radio", { name: "Today" })).toBeFocused();
  await expectNoAxeViolations(page, AXE);
  // Esc keeps the day.
  await page.keyboard.press("Escape");
  await expect(started).toHaveCount(0);
  await expect.poll(() => status(B.toRead.id)).toEqual({ status: "reading", started_on: today(), precision: "exact" });

  // In flight → Reading lists it.
  await page.goto("/books/status");
  await expect(page.locator('section[data-flight="reading"] .row-title', { hasText: B.toRead.title })).toHaveCount(1);

  // Without a search: a To read row's ⋯ holds both verbs, and *Start listening* lists it under Listening.
  await page.goto(`/books/list?genre=${GENRE}`);
  const other = row(page, B.planTap.title);
  expect(await menuItems(page, other, B.planTap.title)).toEqual(expect.arrayContaining(["Start reading", "Start listening"]));
  // No search, no button.
  await expect(startButton(other)).toHaveCount(0);
  const more = other.getByRole("button", { name: `More for ${B.planTap.title}` });
  await more.click();
  await page.getByRole("menuitem", { name: "Start listening" }).click();
  await expect(badge(other)).toHaveText("Status: listening");
  await expect.poll(() => status(B.planTap.id)).toEqual({ status: "listening", started_on: today(), precision: "exact" });
  await page.goto("/books/status");
  await expect(page.locator('section[data-flight="listening"] .row-title', { hasText: B.planTap.title })).toHaveCount(1);
  await expect(page.locator('section[data-flight="reading"] .row-title', { hasText: B.planTap.title })).toHaveCount(0);
});

test("an Unlisted book starts from a search, and Undo puts it back Unlisted, not To read (AC-2)", ONCE, async ({ page }) => {
  await search(page);
  const r = row(page, B.unlisted.title);
  await expect(badge(r)).toHaveText("Status: unlisted");
  await startButton(r).click();
  await expect(badge(r)).toHaveText("Status: reading");
  await expect.poll(() => status(B.unlisted.id)).toEqual({ status: "reading", started_on: today(), precision: "exact" });
  await toast(page).getByRole("button", { name: "Undo" }).click();
  await expect(badge(r)).toHaveText("Status: unlisted");
  await expect.poll(() => status(B.unlisted.id)).toEqual({ status: "unlisted", started_on: null, precision: "none" });
  // Its ⋯ offers the verbs too.
  expect(await menuItems(page, r, B.unlisted.title)).toEqual(expect.arrayContaining(["Start reading", "Start listening"]));
});

test("a planned book's plan row ends as a start from the badge leaves it (AC-3)", ONCE, async ({ page }) => {
  const plan = () => db(async (sql) => Object.fromEntries((await sql`SELECT book_id, period FROM reading_plan
    WHERE user_id = ${E2E_USER} AND book_id = ANY(${[B.planBadge.id, B.planTap.id]}::text[])`).map((p) => [p.book_id, p.period])));
  await search(page);

  // From the badge (D-131): Reading, then Esc on *Started* keeps today.
  const viaBadge = row(page, B.planBadge.title);
  await badge(viaBadge).click();
  await viaBadge.getByRole("group", { name: `Status of ${B.planBadge.title}` }).getByRole("button", { name: "Reading" }).click();
  await expect(viaBadge.getByRole("group", { name: "Started" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => status(B.planBadge.id)).toEqual({ status: "reading", started_on: today(), precision: "exact" });

  // In one tap.
  const viaTap = row(page, B.planTap.title);
  await startButton(viaTap).click();
  await expect.poll(() => status(B.planTap.id)).toEqual({ status: "reading", started_on: today(), precision: "exact" });

  // The same write, so the same plan outcome: each book's plan row is where the other's is.
  const after = await plan();
  expect(after[B.planTap.id]).toBe(after[B.planBadge.id]);
});

test("no Start on a Reading, Listening, DNF, Parked or Read row, button or ⋯ (AC-4)", ONCE, async ({ page }) => {
  await search(page);
  for (const b of [B.reading, B.listening, B.dnf, B.parked, B.read]) {
    const r = row(page, b.title);
    await expect(r).toHaveCount(1);
    await expect(startButton(r)).toHaveCount(0);
    const items = await menuItems(page, r, b.title);
    expect(items.filter((i) => i.startsWith("Start"))).toEqual([]);
  }
  // The To read row beside them has both: the check above can see them.
  expect(await menuItems(page, row(page, B.toRead.title), B.toRead.title))
    .toEqual(expect.arrayContaining(["Start reading", "Start listening"]));
});

test("Start reading meets the floor: named, 44px on the phone and 32px from the tablet, focus kept on the row (AC-5)", FEEL, async ({ page }, info) => {
  await search(page);
  const r = row(page, B.toRead.title);
  const button = startButton(r);
  await expect(button).toHaveAccessibleName(`Start reading ${B.toRead.title}`);
  expect(await button.evaluate((el) => el.tagName)).toBe("BUTTON");
  const width = page.viewportSize()!.width;
  const box = (await button.boundingBox())!;
  expect(Math.round(box.height)).toBeGreaterThanOrEqual(width < 768 ? 44 : 32);
  if (width >= 768) expect(Math.round(box.height)).toBeLessThan(44);
  await expectNoHorizontalScroll(page);
  await expectNoAxeViolations(page, AXE);
  expect(await contrastFailures(page)).toEqual([]);
  await screenshot(page, info, "start-reading-search");

  await button.click();
  await expect(badge(r)).toHaveText("Status: reading");
  // The button leaves with the status; focus stays on the row, on its badge.
  await expect(button).toHaveCount(0);
  await expect(badge(r)).toBeFocused();
  for (const name of ["Change date", "Undo"]) {
    const b = toast(page).getByRole("button", { name });
    await expect(b).toBeVisible();
    expect(await b.evaluate((el) => (el as HTMLButtonElement).type)).toBe("button");
    expect(Math.round((await b.boundingBox())!.height)).toBeGreaterThanOrEqual(44);
  }
  await toastSettled(page);
  await expectNoAxeViolations(page, AXE);
  await screenshot(page, info, "start-reading-toast");

  await toast(page).getByRole("button", { name: "Change date" }).click();
  await expect(r.getByRole("group", { name: "Started" }).getByRole("radio", { name: "Today" })).toBeFocused();
  await expectNoHorizontalScroll(page);
  await screenshot(page, info, "start-reading-change-date");
});
