---
id: TASK-435
title: 6.44 A detail page loaded directly shows its own medium
status: Done
depends_on: []
size: S
model: sonnet
autonomy: unattended
ui: true
lane: pilot
merge: 2
plan_status: checked
planned_at_commit: 10869470
---

# TASK-435 — 6.44 A detail page loaded directly shows its own medium

## Goal

Opening a link to a book shows the books navigation, whatever you looked at last.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.44 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The function:** `mediumOf` (`src/lib/last-medium.ts`) reads the path's first segment. The bars, `ShellFrame.tsx` and `items.ts` all ask it, so one change reaches them all.
- **The other detail routes**, checked on `main` at `43e31874`: every one is under `/comics`, `/books`, `/watch` or `/music` but `/book/[id]`. The pages that span media (`/inbox`, `/parked`, `/progress`, `/settings`) have no medium, on purpose.
- **It changes the cookie too:** `src/proxy.ts` writes `ledger_medium` from the same function, so opening a book now makes Books the medium used last. That is what the cookie means (R1-13); a prefetch still writes nothing.
- A book's sheet opened over another screen has the path `/book/{id}` as well: over a comics page the bars turn to Books while it is open.
- Rules: `.claude/rules/ui.md`; D-178.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: `mediumOf("/book/x")` is `books`, and each detail route
outside `/comics`, `/books` and `/watch` answers its own medium; in the
browser (0.11) at 390 and 1280px, `/book/{id}` loaded with no
`ledger_medium` cookie shows *Books* in the bar and the sidebar.
- [x] AC-2: `mediumOf` answers null for `/inbox`, `/parked`, `/progress`, `/settings`, `/settings/calibre`, `/bookish/x` and `/`.
- [x] AC-3: Given `ledger_medium=comics`, a visit to `/book/{id}` answers with the cookie set to `books`; a request with a prefetch header sets nothing.
- [x] AC-4: A test walks `src/app` and fails when a detail route outside every medium's path has no medium.
- [x] AC-5: The bar, the rail and the sidebar on `/book/{id}` meet the UX floor (`docs/04-design.md` § 10): the current item is marked and named; screenshots at each `ui.viewports` width.

## Out of scope

- Which screen is marked inside Books for a book's page, beyond what `currentItem` does today.
- *Start on* (6.25).

## Files likely touched

- `src/lib/last-medium.ts`
- `test/nav-items.test.tsx`, `test/e2e/shell.spec.ts`

## Verification

- Automated: `mediumOf`'s cases and the route walk under `npm test`; the two widths in `test/e2e/shell.spec.ts`.
- Manual: clear the site's cookies but the session's, open a book's link → expected: *Books* in the bar.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- `mediumOf` now answers for a book's page: TASK-396's AC-3 and part of its AC-1 need only a check, and `/` then opening Books is still its own → docs/tasks/TASK-396-books-controls-that-mislead.md § Context
- A book's page now draws Books' ten items in the icon rail, so it has the short-window fault `/books` has → docs/tasks/TASK-438-short-window-icon-rail.md § Context
- At 1280 × 800 the 224px sidebar draws *Search · Ctrl K* 20px and *Settings* 21px tall on every Books screen, under the 24px floor; found by ui-verifier, there before this task → docs/tasks/TASK-438-short-window-icon-rail.md § Context

## Plan

Lane plan (`docs/AUTO-MERGE.md`), written against `10869470`. Planning ran a throwaway browser probe on the unchanged
code (since deleted); what it showed is marked *probed*. An agent that didn't write the plan checked it; its four findings
are settled in the text below.

**What planning found (don't rediscover it)**

1. *One line of code is the whole change.* `MediaBar`, `NavRail`, `Sidebar` (through `mediumFor`), `ShellFrame` and
   `src/proxy.ts` all call `mediumOf`. None of them needs an edit.
2. *Don't touch these, whatever the reason:* `src/proxy.ts` (only the owner merges it) and anything in
   `src/components/`, `src/app/` or `design/` (level 3 or the owner's; this task is `merge: 2`). If one seems needed,
   stop with the outcome `question`.
3. *The fault, probed:* with no `ledger_medium` cookie, `/book/e2e-unlisted` has no `data-medium` on `.app`, the
   phone's button reads *Comics, switch medium*, no medium is current in the rail's well, and the 1024px switch and the
   1280px sidebar show Comics. The response sets no cookie.
4. *What it will look like, probed on `/books/list`:* at all six `ui.viewports` sizes the bars pass axe with
   `shell.spec.ts`'s `RULES` and nothing scrolls sideways. A book's page gets those same bars.
5. *Nothing inside Books is marked on a book's page.* No Books item has `holdsDetail`, so `currentItem` gives none: the
   medium is marked, not a screen. That is as on `/books/authors/[id]`, and out of scope here. So at 1280px the sidebar
   has the open *Books* row (`aria-expanded="true"`) and no `aria-current`. Don't add one.
6. *A page walker exists:* `listPages` and `pagePattern` in `scripts/perf/lib/perf.mjs` (typed in `perf.d.mts`, used by
   `test/perf.test.ts`). Import them. `pagePattern` drops route groups and keeps slots, so the intercepted copies start
   with `/@modal/`; leave those out, since they are the same addresses again.
7. *A prefetch in a request test answers 307*, to the same address with `?_rsc=`. The test still proves the point,
   probed: with `rsc: 1` alone the 307 sets the cookie, and with `next-router-prefetch` added it doesn't.
8. *A guard is lost, so step 5 replaces it.* The rail and sidebar must not follow the cookie, which streams in after the
   first paint and would move the page (comment in `ShellFrame.tsx`). What catches that today is `book-detail.spec.ts`'s
   no-shift test, because `/book/{id}` has no medium. Now it will have one.

**Steps**

1. **Tests first:** write the tests below, run them, and see the ones marked *fails on `main`* fail as described.
2. **`src/lib/last-medium.ts`**, `mediumOf`:

   ```ts
   /**
    * The medium a path is under (`/comics`, `/books/list`), or null for any other. A book's own page is `/book/{id}`,
    * singular, so it is named here (task 6.44). A new detail page outside every medium's path is named here too:
    * test/redirect.test.ts walks src/app and fails until it is.
    */
   export function mediumOf(pathname: string): Medium | null {
     const first = pathname.split("/")[1];
     if (first === "book") return "books";
     return isMedium(first) ? first : null;
   }
   ```

   Compare the whole segment, never a prefix (`/bookish/x` stays null). Not a plain object as a lookup: `/constructor`
   would find something in it.
3. **`docs/02-architecture.md` § 5, the `/` row:** it says the cookie is written "under `/comics` or `/books`". Change
   that to "under a medium's path, or for a book's page (`mediumOf`; 6.44)". Nothing else in the row changes.
4. **`test/e2e/shell.spec.ts`, the comment above the `after /books, /inbox draws Books …` test:** it cites book-detail's
   no-shift test on `/book/<id>`. Drop that citation, keep the reason, and say that the end of this test holds the rule.
5. **The same test, a guard at its end:** before its last `page.goto("/comics")`, visit `/books`, then `/inbox` by
   `page.goto`. Wait until `.bar .medbtn` has `data-medium="books"` (the cookie has streamed in; the attribute can be
   read while the bar is hidden), then `await check("Comics")`: the rail, the switch and the sidebar have not followed
   it. Put `test.setTimeout(60_000)` at the top of this test, which now makes three passes on the default 30 s. The new
   part passes on `main`: it guards. Prove it once by passing `visited ?? cookieMedium` to `NavRail` and `Sidebar` in
   `ShellFrame.tsx`, seeing it fail, and putting the file back.
6. Run the checks under *Verification of this plan*.

**Files**

| File | Why |
|---|---|
| `src/lib/last-medium.ts` | Step 2 |
| `test/redirect.test.ts` | `mediumOf`, the walk and the proxy's cookie. *Not in "Files likely touched"*: it already holds every `mediumOf` and `proxy()` test |
| `test/nav-items.test.tsx` | The three bars from the first paint |
| `test/e2e/shell.spec.ts` | The bars in a browser, the screenshots, and steps 4 and 5 |
| `test/e2e/routes.spec.ts` | The cookie over HTTP. *Not in "Files likely touched"*: it holds the prefetch test for `/books/list` |
| `docs/02-architecture.md` | Step 3. *Not in "Files likely touched"*: the change makes the sentence more wrong |

Level 2 (`src/lib`; the rest is tests and docs). No schema, stored date, dependency, service or key. No mockup is
redrawn: `design/mockups.html` § `bookdetail` already draws Books' bar over a book. No new spec file, so
`shard-times.json` stays as it is.

**Test strategy**

| AC | Test |
|---|---|
| AC-1, AC-4 | `test/redirect.test.ts`, *the medium helpers*: `"a book's own page is Books' (6.44, AC-1)"`: `mediumOf("/book/x")` is `books`. *Fails on `main`* (null) |
| AC-1, AC-4 | Same place: `"every detail page in src/app answers its own medium (6.44, AC-1, AC-4)"`, with the helper below. Over `detailMedia(listPages("src/app"))`: the keys include `/comics/[runId]/issue/[issueId]`, `/watch/title/[id]/season/[n]` and `/book/[id]` (the walk reaches nested pages); each pattern under `/<medium>/` answers that medium; and the rest, as one object, `toEqual({ "/book/[id]": "books" })`. *Fails on `main`* (`null` for `/book/[id]`) |
| AC-4 | Same place: `"a detail page outside every medium's path shows up with none (6.44, AC-4)"`: `detailMedia(["books/page.tsx", "film/[id]/page.tsx", "@modal/(.)film/[id]/page.tsx"])` is `{ "/film/[id]": null }`. It passes on `main`: it proves the walk would catch a new page |
| AC-2 | Same place: `"a page that spans media, or only starts like one, has none (6.44, AC-2)"`: null for `/inbox`, `/parked`, `/progress`, `/settings`, `/settings/calibre`, `/bookish/x` and `/`. It passes on `main`: it guards. Prove it once with `first?.startsWith("book")` in step 2's line: `/bookish/x` fails |
| AC-3 | `test/redirect.test.ts`, *proxy() writes the cookie*: `"sets books for a book's own page, over comics (6.44, AC-3)"`: `proxy(request("/book/some-book", { ...session, ledger_medium: "comics" }))` sets the cookie to `books`. *Fails on `main`* (no cookie). The matcher test beside it covers the prefetch headers for every path |
| AC-3 | `test/e2e/routes.spec.ts`, after the prefetch test, tagged `ONCE`: `"opening a book makes Books the medium you last touched, and a prefetch of it doesn't (6.44)"`. With the `request` fixture: `get("/comics")`; then `/book/${E2E_UNLISTED_ID}` with the two header sets of the test above it and `maxRedirects: 0`, no `set-cookie` from either; then the plain visit, status 200 and `set-cookie` matching `/^ledger_medium=books;/`. *Fails on `main`* at the last line |
| AC-1, AC-5 | `test/nav-items.test.tsx`, *the frame*: `"a book's own page draws Books in all three bars, from the first paint (6.44)"`: `nav.pathname = "/book/x"`, `renderToString(<ShellFrame inbox={null}>…)`: `.app` has `data-medium="books"`; `mediumButton(html)` contains `>Books<`; in the `rail-well` group the one `aria-current="page"` link is to `/books`; the open `mrow` button (`aria-expanded="true"`) reads *Books*; and `href="/comics/runs"` is nowhere. *Fails on `main`*. Reuse the regular expressions of `"the books Dashboard is on …"` and `between` |
| AC-1, AC-5 | `test/e2e/shell.spec.ts`, in the describe *the tablet rail, the icon rail's menu and the sidebar (6.25)* (it has `BOOKS`, `RULES`, `switchButton`, `THEMES`): the test below. *Fails on `main`* at 360 (*Comics, switch medium*) |

The helper, above *the medium helpers* in `test/redirect.test.ts`:

```ts
/** Each detail page's address ("/book/[id]") and the medium of a visit there. A slot's pages (`@modal`) are the same addresses again. */
const detailMedia = (pages: string[]) => Object.fromEntries(
  pages.map(pagePattern).filter((p) => p.includes("[") && !p.startsWith("/@"))
    .map((p) => [p, mediumOf(p.replace(/\[[^\]]+\]/g, "x"))]));
```

The browser test: `"a book opened directly, with no medium cookie, names Books in the bar, the rail, the switch and the
sidebar; axe (6.44, AC-1, AC-5)"`, tagged `THEMES` (so it runs in light and in dark; `screenshot()` and axe don't switch
the theme themselves in a test tagged `@at-…`), `test.setTimeout(60_000)`. For each of 360 × 780, 390 × 844, 412 × 915,
768 × 1024, 1024 × 768 and 1280 × 800: set the size, `context.clearCookies({ name: MEDIUM_COOKIE })`, then
`page.goto("/book/" + E2E_UNLISTED_ID)`. Clear it before every load, since each load now sets it. Wait for the `h1`
(`E2E_UNLISTED_TITLE`), then:

- under 768: `.bar .medbtn` is visible with the accessible name *Books, switch medium*; `.tabrow` has a link to
  `/books/list` and none to `/comics/runs`.
- 768: in `nav.rail`, the group named *Medium* has one `[aria-current="page"]`, reading *Books*; the rail links to
  `/books/list` and not to `/comics/runs`.
- 1024: `switchButton(page)` has the accessible name *Books, switch medium*.
- 1280: in `.side ul.side-media`, the button *Books* is visible with `aria-expanded="true"`, and its row's links read
  `BOOKS.map((i) => i.sideLabel ?? i.label)`.
- every size: `expectNoHorizontalScroll(page)` and `screenshot(page, testInfo, "book-direct-" + width)`.
- at 390, 768, 1024 and 1280: `expectNoAxeViolations(page, RULES, nav)`, with `nav` one of `.bar`, `nav.rail`, `nav.side`.

`E2E_UNLISTED_ID` and `E2E_UNLISTED_TITLE` are exported by `test/e2e/helpers.ts`: add both to `shell.spec.ts`'s import
and the first to `routes.spec.ts`'s. `global-setup.ts` seeds that book, and no spec deletes it; `e2e-book-1` and `-2` are removed and put
back by `releases.spec.ts`. The new tests only read.

*Test-audit findings:* none. `docs/review/test-audit.md` lists nothing on `last-medium.ts`.

**Verification of this plan**

- First `node scripts/test-files.mjs test/redirect.test.ts test/nav-items.test.tsx test/e2e/shell.spec.ts
  test/e2e/routes.spec.ts`, then `verify.full`. No other browser spec: CI runs the rest.
- Tell the test-auditor which tests pass on the pre-task code by design: the AC-2 one, the made-up page one (AC-4) and
  step 5's guard. Each has its proof above.
- For ui-verifier (`ui: true`), on the development database, reading only: at 390 and 1280px take a book's
  address from the Library, **then open `/comics`** (so the cookie says comics; the Library set it to books, which would
  hide the fault), then load the address → *Books* in the bar and the sidebar. Then open `/` → `/books`. If the browser
  tool can clear one cookie (`page.context().clearCookies({ name: "ledger_medium" })`, keeping `rt_session`), load it
  once more with none; `document.cookie` can't, since it is `httpOnly`. The screenshots for the other widths are the browser test's, from CI.

**Risks / open questions**

- *A sheet over a page that spans media.* A book's sheet opened from `/parked` has the path `/book/{id}`, so the bars
  turn to Books, and after it closes that page keeps Books as the medium visited last. A film's or a show's sheet does
  the same there already, with Watch, and the task's Context says it of a comics page.
- *A book's page now links ten Books screens where it linked Comics' few,* so it may prefetch a little more. The other
  Books pages draw the same bars. Lighthouse is off (`LIGHTHOUSE_MODE` unset), so nothing measures it: say so in the PR.
- *A spec elsewhere that opens a book and then reads the medium* would change. Planning grepped `test/` for the bars'
  selectors and the cookie and found none; CI's full run settles it.
- No open question for the owner.

**Size check:** 6 files, one of them code. No split.

**Judgment calls, for the PR**

- AC-5's *the current item* is read as the medium: a book's page marks no screen inside Books (finding 5).
- `docs/02-architecture.md` is corrected in this PR rather than queued for the owner's approval.
- Step 5 adds a guard no AC asks for, because this change would leave that rule untested.

**Follow-ups, placed at close-out**

- `docs/tasks/TASK-396-books-controls-that-mislead.md` § Context: `mediumOf` is done, with the names of the tests that
  hold it, so its AC-3 and the *opened directly* half of its AC-1 need only a check; still its own: `/` then opens Books.
- `docs/tasks/TASK-438-short-window-icon-rail.md` § Context: a book's page now draws Books' ten items in the icon rail
  too, so it has the short-window fault as `/books` does.

## Review log

_Filled by /implement-task. One line per round._

- Tests before the change: 4 vitest and 2 browser tests failed as the plan says. Guards proved by a temporary break, then restored: step 5's (rail and sidebar given the cookie) failed at its new line; AC-2's (`startsWith("book")`) failed on `/bookish/x`.
- Verify R1 PASS (`verify.full`; the four touched test files, specs in `w390-light` and `w360-light`)
- Spec R1 APPROVE | Audit R1 PASS | UI R1 PASS (phone-390 and desktop-1280; the other four widths seen in the browser test's local screenshots, light). ui-verifier noted the short sidebar rows under *Follow-ups*

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 1
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 0
