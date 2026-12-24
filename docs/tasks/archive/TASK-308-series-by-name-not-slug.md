---
id: TASK-308
title: 5.19 A series whose id isn't the slug of its name is reachable by hand
status: Done
depends_on: [TASK-142]
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 6d27e21a
---

# TASK-308 — 5.19 A series whose id isn't the slug of its name is reachable by hand

## Goal

Adding a book by hand to a series puts it in the series you named, or the one whose page you came from, even when two series have look-alike names.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.19 (M17; from TASK-142, PR #347). Feature F-38. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Stop and ask at plan time:** two series with one name and no id given. The Check leaves the branch to the owner: refuse with a reason under *Series*, or land in the one whose author matches. Proposed: the author's when exactly one matches, else refuse. The answer is recorded in `.claude/rules/schema.md`.
- **The write** is `createBooks` (`src/db/writes.ts`): its `seriesOf` takes `seriesId` when a row has one, else `slug(series)`. Every add that creates a book goes through it (By hand, a Hardcover result, a paste), so one rule serves all of them; the plan says what each does with a refusal.
- **Where the `-x` ids come from:** `freshId` (`src/db/calibre-sync.ts`). A new series made by hand needs a free id too, when its slug is taken by a series of another name.
- **The gap row:** `handHref` and `handParam` (`src/lib/book-add.ts`), used by `src/components/SeriesBooks.tsx` and read by `src/app/books/add/page.tsx`. The URL is untrusted: an id is used only if it is a real series. Links shared without an id keep working by name.
- If the owner edits *Series* in the form after arriving with an id, the typed name decides, not the id.
- Size M, not the roadmap's S: the write, the route, the link and the form.
- Decisions: D-90 (Calibre owns a book's groupings), D-61. Rules: `.claude/rules/schema.md`, `.claude/rules/ui.md`. Design: `design/mockups.html` § `add`, § `series`. No new frame.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a series *Foo* (id `foo`) and a series *Foo.* (id `foo-x`,
which slugs to `foo` too), each with a gap at #3. A By hand add opened
from `foo-x`'s gap row lands the book in `foo-x` at #3 and none in `foo`;
the same from `foo`'s lands in `foo`. Typing *Foo.* in By hand with no id
lands the book in `foo-x` and creates no third series. Two series both
named *Foo*, with no id given, are refused with a reason under *Series*
or land in the one whose author matches, as the decision recorded in
`.claude/rules/schema.md` says (the owner picks the branch before this
is built).
- [x] AC-2: Given a link with a series id that no series has, *By hand* opens with the link's name filled in and the add resolves by name, with no error.
- [x] AC-3: Given *By hand* opened from `foo-x`'s gap row, when *Series* is changed to another series' name before adding, then the book lands in that other series.
- [x] AC-4: Given a series typed in another case or with extra spaces, the add lands in the existing series and creates none.
- [x] AC-5: Given a new series whose slug another series already has under a different name, the add creates it under its own id, and both series keep their own books.
- [x] AC-6: *By hand* meets the UX floor (`docs/04-design.md` § 10): a refusal is said under *Series*, tied to the field, with what was typed kept; 44px targets on the phone; screenshots at each `ui.viewports` width.

## Out of scope

- Renaming or merging series.
- The same question for subseries, universes and authors.

## Files likely touched

- `src/db/writes.ts`: `createBooks`' series resolution
- `src/lib/book-add.ts`: `handHref`, `handParam`
- `src/app/api/books/route.ts`: the id accepted, the refusal answered
- `src/components/SeriesBooks.tsx`, `src/components/ByHand.tsx`, `src/components/AddBooks.tsx`, `src/app/books/add/page.tsx`
- `.claude/rules/schema.md`: the rule the owner picks
- `test/book-add-hand.test.ts`, `test/series-page.test.ts`

## Verification

- Automated: `test/book-add-hand.test.ts` (the Check's fixtures, the case and spacing, the refusal), `test/series-books.test.tsx` (the gap row's link).
- Manual: in `npm run dev`, open a series with a gap, press *Add* on the gap row and add a book → expected: it fills that gap on that page.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: a series is found by its name, never its slug; two with one name go to the author's or are refused → docs/review/decisions.md § D-276 (approved at plan; #548 and #550 took D-274 and D-275)
- Signing in drops a link's query (`src/proxy.ts` keeps the path alone), so a gap row's link opened signed out would land on a bare *Add books*; and `next=//host` leaves the site after a sign-in (`src/app/api/login/route.ts`) → docs/05-roadmap.md § 6.46 (new; Check proposed)
- Two series that differ only in punctuation or accents can't be merged in the app → not tracked: merging series is out of this task's scope, and the owner hasn't asked for it
- The browser suite's new-test time: one floor test and one at 390px → not tracked: `e2e-growth` is on at the owner's word
- This worktree's test database filled with files Postgres left behind (over 200,000) and was recreated → not tracked: this machine's state, not the repo's

## Plan

_Approved at the task's start ("approve plan with recommendations", 2026-12-23)._

**The owner's branch (two series with one name, no id given):** the author's when exactly one is theirs, else refused with a reason under *Series*, writing nothing.

**Steps**

1. `createBooks` (`src/db/writes.ts`) resolves a series by its name (`seriesNameKey`: the write's own cleaning, case aside), never by slug. One match is it; several with one name go to the author's when exactly one is theirs, else `AmbiguousSeries` is thrown, so the transaction keeps nothing (as `ClosedQuarter`). No match makes one, under the slug or the first free `-x` id. A `seriesId` the Calibre sync passes is used as it is.
2. A typed book's `seriesId` (from the link) is used only when that series exists **and has the name sent**; otherwise the name decides.
3. The routes answer `AmbiguousSeries` with a 409, `reason: 'series'`. What each add does with it: *By hand* says it under *Series*, focus there, everything typed kept; a Hardcover result and a checked list say the same words in their error line; a paste too, its lines kept.
4. `handHref` carries the id (`&id=`); `handParam` reads it as untrusted; the page and the form pass it on. The form sends it only while *Series* still holds the name it arrived with, and never after the first add.
5. The Calibre sync finds a series by its exact name before `key()`, which reads *Foo* and *Foo.* as one: AC-5 lets an add make such a pair, and a sync would otherwise move one's books to the other.
6. `.claude/rules/schema.md` states the rule.

**Files:** `src/db/writes.ts`, `src/lib/book-add.ts`, `src/app/api/books/route.ts`, `src/components/SeriesBooks.tsx`, `src/components/ByHand.tsx`, `src/components/AddBooks.tsx`, `src/app/books/add/page.tsx`, `.claude/rules/schema.md`; not in "Files likely touched": `src/app/api/books/bulk/route.ts` and `src/components/PasteBooks.tsx` (the refusal's words), `src/db/calibre-sync.ts` (step 5). Tests: `test/book-add-hand.test.ts`, `test/series-by-name.test.ts` (new: the write needs the database, and book-add-hand has none), `test/series-books.test.tsx`, `test/add-book-sheet.test.tsx`, `test/calibre-sync.test.ts`, `test/e2e/series.spec.ts`.

**Size:** 10 source files, over the 8-file guide, kept whole: the routes and the paste need a few lines each to say the refusal, and a split would ship a refusal some screens word wrongly.

**Test strategy**

- AC-1, AC-2, AC-4, AC-5: `test/series-by-name.test.ts` through `POST /api/books` and `/bulk`; the link's half in `test/book-add-hand.test.ts` and `test/series-books.test.tsx`.
- AC-3: the write (`series-by-name`) and the form (`add-book-sheet`).
- AC-6: `add-book-sheet` (under *Series*, tied, kept) and `test/e2e/series.spec.ts` (floor, 44px, screenshots); ui-verifier at each `ui.viewports` width.

**Plan revision (1, in review):** `src/app/globals.css` and `ByHand.tsx`: at 360px the button bar covered all but the first line of the refusal, so a field's reason is scrolled clear of it, the iPhone inset and the desktop sheet included. The refusal's words name what works for every add.

**Risks:** a name that only shares a slug (*Mistborn: Era One*, *Mistborn (Era One)*) is now its own series, as AC-5 asks; before, it joined the other.

## Review log

Verify R1 PASS | CI R1 PASS | Spec R1 APPROVE (5 notes: 4 taken) | Schema R1 APPROVE (3 minor: all taken) | Verify R2 PASS | CI R2 PASS | Audit R1 CHANGES (AC-3's tests passed on the old code) → fixed | Verify R3 PASS (the worktree's test database was bloated: recreated) | UI R1 NOT RUN (auto mode's deny rule on `.env` blocks the dev passcode) → walked by the session instead, not independently, with a throwaway spec on the TEST database: every AC, AC-6 at 360, 390, 412, 768, 1024 and 1280 in light and dark; it found the button bar over the reason at 360 → fixed, with a check in `series.spec.ts` | Verify R4 PASS | Audit R2 PASS | Spec R2 APPROVE (2 notes on the scroll margin: both taken) | CI R3 PASS | CI R4 PASS | Drift: rebased on 5c801393, then 6a0e17e7 (#548) at close-out, then fa9f5cd7 (#550) at accept with the short check (D-275) | Verify R5 PASS (rebased; then only the decision's ID changed, in two comments and the docs: tsc, lint and the tests that read them re-run) | Claude PR review: no issues (first commit only) | Close-out check: CHANGES (D-274 taken by PR #548) → renumbered, D-276 in the end | CI R5 PASS (e8617700) | Verify R6: 5,313 passed, one unrelated ESLint-loading test timed out on a slow machine and passed alone

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 6
- Review rounds: 2
- First-pass AC FAILs: 1 (AC-6 at 360px)
- Plan revisions after approval: 1
