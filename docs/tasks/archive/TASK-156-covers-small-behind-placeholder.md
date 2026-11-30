---
id: TASK-156
title: 4.3b Covers load small, behind their placeholder
status: Done
depends_on: []
size: M
model: opus
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 87f294b
---

# TASK-156 — 4.3b Covers load small, behind their placeholder

## Goal

A cover box shows its placeholder until the image has arrived, and the image it fetches is a small one sized to the box.

## Context

- Roadmap: `docs/05-roadmap.md` § 4.3b Covers load small, behind their placeholder (M16 in `docs/06-tasklist.md`). Feature F-33. Its **Check:** is AC-1, verbatim; proposed in PR #342 and agreed when it merged (2026-11-25).
- Owner intake, 2026-11-24 (*covers take a second to come in*).
- **What exists.** `src/components/CoverImage.tsx` is the one component that draws a cover's `<img>` (task 4.3, F-33): the server sends the placeholder, and after hydration the image replaces it at once when *Show covers* is on and data isn't reduced (`src/lib/covers.ts`). The URL is Hardcover's (or Metron's) full-size image, hotlinked (D-94); `src/components/Cover.tsx` draws the 40×60, 28×42 and art boxes.
- **The decision for the plan:** how the small image is made. A resize the CDN offers (if Hardcover's or Metron's does), Next's image optimizer (`next/image` or its loader; its cost on Vercel's plan stated), or a stored thumbnail (a schema change: asks first). The cover URL in the database is unchanged either way.
- **Budget.** The Library and the dashboard are in `scripts/perf/budget.json`.
- Rules: `.claude/rules/ui.md` (motion tokens; reduced motion). UX floor: `docs/04-design.md` § 10. The UX floor. Decisions: D-94.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim):
in the
browser (0.11), with cover responses held back: a Library row's cover box shows
the placeholder, and its bounding box is the same before and after the image
is released; once released, the image shows. The image requested for a 40-px
box is at most 80 px wide. A cover that fails leaves the placeholder. The
Library stays within its budget in `scripts/perf/budget.json`.
- [x] AC-2: Given *Show covers* off or `prefers-reduced-data`, no cover image is requested on any screen, as before (`test/e2e/covers-reduced-data.spec.ts` still passes).
- [x] AC-3: Given a 28-px and an art box, each requests an image at most twice its CSS width.
- [x] AC-4: Covers meet the UX floor (`docs/04-design.md` § 10. The UX floor): no layout shift from the swap (CLS unchanged in the measured run), any fade from the motion tokens and none under reduced motion, and screenshots at 360px and 1280px, light and dark.

## Out of scope

- Changing which covers the backfill stores (4.2) or adding covers where none are drawn.
- A stored thumbnail without the owner's yes (a schema change).

## Files likely touched

- `src/components/CoverImage.tsx` — the placeholder until `onLoad`; the small URL.
- `src/lib/covers.ts` — the URL for a box's width.
- `next.config.ts` — only if the optimizer is the choice (`images.remotePatterns`).
- `src/app/globals.css` — the swap, tokens only.
- `test/covers.test.tsx` — the placeholder until load, the URL's width.
- `test/e2e/covers.spec.ts` — AC-1 with held responses, AC-3, AC-4.

## Verification

- Automated: `test/covers.test.tsx`; `test/e2e/covers.spec.ts` (held responses via `page.route`); `test/e2e/covers-reduced-data.spec.ts` unchanged.
- Manual: `npm run dev`, throttle the network, open the Library → expected: grey placeholders hold the boxes, then the covers appear in place with no jump.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- Candidate decision: every cover is fetched through wsrv.nl at twice its box's CSS width, Fandom's through its own resize (amends D-94's *hotlinked*; not chosen: Next's image optimizer, the sources' own sizes, stored thumbnails on R2) → docs/review/decisions.md § D-192 (approved at plan)
- `docs/02-architecture.md` § 7 called the covers hotlinked: they now come through wsrv.nl, still another origin and still unbudgeted → docs/02-architecture.md § 7. Non-functional requirements (approved at plan)
- ui-verifier could not sign in: the permission classifier refused its read of `APP_PASSCODE`, so the UI walk didn't run → not tracked: already tracked in docs/OWNER-CHECKLIST.md § Actions from follow-ups (from TASK-119, PR #318)
- AC-3 names only the 28-px and art boxes, narrower than the roadmap's *each box* (spec review R1) → not tracked: the roadmap entry is the contract and every box now meets it (revision 2, spec review R2 APPROVE)
- Compact density's 20-px row box asks for 56 px (2.8×) → not tracked: accepted by the owner at the plan gate

## Plan

*Approved 2026-11-29. The owner chose wsrv.nl for every cover (over native sizes plus wsrv, and over R2 thumbnails) and to keep the task whole (14 files, most of them one-line route swaps in specs).*

**Measured (2026-11-29).** Metron covers (10,094 issues) are 826×1280, ~136 KB, from DigitalOcean Spaces behind Cloudflare with no resize; Hardcover (98 books) ~323 wide, no resize (`/cdn-cgi/image/` 404s on both); Open Library (1,751 books) has fixed `-S` 37–38 px and `-M` 180 px; Fandom (34) resizes exactly. wsrv.nl gave the same Metron cover at 80×124, 4.9 KB. Next's optimizer is out: its requests are the page's own origin, which `scripts/perf` budgets (D-142), and on Hobby it stops at 5,000 transformations a month.

### Steps

1. `src/lib/covers.ts`: `coverSrc(url, cssWidth)` → `https://wsrv.nl/?url=<encoded url>&w=<2 × cssWidth>&we&output=webp` (`we`: never enlarged). *Revised 2026-11-29 (owner):* Fandom's host (`static.wikia.nocookie.net`, 34 covers) answers wsrv with 403, so a Fandom URL uses Fandom's own resize instead, `…/revision/latest/scale-to-width-down/<2 × cssWidth>` (its query kept).
2. `src/components/CoverImage.tsx`: the placeholder box is always drawn (the server HTML unchanged). When covers are allowed, the `<img src={coverSrc(url, width)}>` sits inside it, hidden until `onLoad` (a ref also checks `complete`, for an image that arrived before the handler); loaded, the box drops `.none` and the image shows; an error leaves the placeholder. `referrerPolicy="no-referrer"`, so wsrv isn't told the app's host.
3. `src/components/Cover.tsx`: the 40×60 `Cover` draws its image in a `cv` box like the others, so its placeholder sits under it; the *hotlinked* comments updated (also `IssueRow.tsx`'s one-line comment).
4. `src/app/globals.css`: `.cv{position:relative}`; `.cv>img` absolute, `inset:0`, `object-fit:cover`, `opacity:0`, `transition:opacity var(--dur-2) var(--ease-out)`; a loaded box's image is opaque. `--dur-*` are 0 under reduced motion. Replaces the `.rcv img`, `.cv.art>img` and `.detail-cover>img` rules.
5. `docs/SERVICES.md`: a wsrv.nl row (no key, free, Cloudflare CDN, what it sees); the Open Library row says its covers still load, through wsrv.
6. Tests (below).

### Files

- `src/lib/covers.ts`, `src/components/CoverImage.tsx`, `src/components/Cover.tsx`, `src/app/globals.css` (listed)
- `docs/SERVICES.md` (not listed: a new outside service, CLAUDE.md)
- `src/components/IssueRow.tsx` (not listed: a comment only)
- `src/components/TopBooks.tsx`, `ShelfBooks.tsx`, `ThisOrThat.tsx` (revision 2: pass their box's width to `Cover`)
- `src/components/IssueDetail.tsx` (not listed: `CoverImage`'s other caller moves to its `placeholder` and children props; its placeholder gains `none`, so its image stays transparent until it loads)
- `test/covers.test.tsx`, `test/e2e/covers.spec.ts` (listed)
- `test/e2e/helpers.ts` (not listed: `routeCovers(page, handler)` for `https://wsrv.nl/**`; `harness.spec.ts` runs too)
- Route or `src` swaps (not listed): `test/e2e/covers-reduced-data.spec.ts`, `test/e2e/dashboard-covers.spec.ts`, `test/e2e/books-dashboard.spec.ts`, `test/e2e/book-search.spec.ts`, `test/e2e/issue-search.spec.ts`, `test/add-book-sheet.test.tsx`

### Test strategy

- AC-1: `test/e2e/covers.spec.ts` *held cover responses*: wsrv route held → the Library row's box shows its initials and its image is hidden; box measured; released → the image shows, the box the same. The requested `w` for the 40-px `Cover` (`/books/top`) is ≤ 80 (browser) and `coverSrc(u, 40)` asks 80 (`test/covers.test.tsx`). An aborted route leaves the placeholder (the existing test, rerouted). Budget: wsrv is another origin, so own-origin requests don't move; the Lighthouse gate on the preview when its switch is on.
- AC-2: `covers-reduced-data.spec.ts` (route swapped only) and `test/covers.test.tsx`'s no-`<img>` tests, unchanged in substance.
- AC-3: `test/covers.test.tsx`: a 28-px row box asks 56, an art box 2 × w; `covers.spec.ts` checks the spine's request URLs and `dashboard-covers.spec.ts` a dashboard's.
- AC-4: the 381-row CLS test still under 0.1; `test/covers.test.tsx` reads `globals.css`: the fade is `--dur-2`, which is 0 under reduced motion; the screenshot test adds the held placeholder at 360 and 1280, light and dark.

### Risks

- Compact density's 20-px box loads the 56-px image (2.8×); AC-3 names the 28-px box, so accepted.
- The Check's *Library row* box is 28 px; its *40-px box* is `Cover` in a search result. Both are tested. *Revised 2026-11-29 (spec review R1):* `Cover` also draws in a 36-px `.qrow` (Top books, a shelf) and This or That's 48-px box, so it takes `w` (default 40) and those callers pass 36 and 48: each box asks at most twice its width, as the roadmap entry says (`TopBooks.tsx`, `ShelfBooks.tsx`, `ThisOrThat.tsx`, one line each).
- If wsrv.nl is down every cover is its placeholder, the same as a failed hotlink today.

## Review log

_Filled by /implement-task. One line per round._

- Touched specs R1 FAIL (covers.spec.ts reduced-motion test expected `0s`; globals.css turns every transition off under reduced motion, so the test now expects `none`) → R2 PASS (113) | Verify R1 PASS | CI R1 PASS (3cfddc4, every project)
- Spec R1 CHANGES (the 36-px `.qrow` covers asked 80, over twice their width) → fixed in 8b6605d (revision 2) | Verify R2 PASS, top-books and shelves specs PASS | Spec R2 APPROVE
- Audit R1 PASS (every AC test discriminating against 87f294b; the cached-image test is a guard, failing under a mutation) | UI R1 NOT RUN (ui-verifier couldn't sign in: the classifier refused its read of `APP_PASSCODE`; the browser suite's held-response tests cover the walk, and the owner's preview walk is open)
- Drift R2 update first (after accept: main took #367, both sides appended a decision row) → rebased on 2a01b96; `docs/review/decisions.md` resolved by keeping D-192 then main's D-193, next D-194 | Verify R3 1 FAIL (`books-dashboard.test.ts` capacity strip, a 5 s timeout under load, nothing to do with covers; 59/59 alone in 17 s) → Verify R4 PASS (2,941)
- Lighthouse: skipped, `LIGHTHOUSE_MODE` unset (D-158). The Library budget clause holds by construction: covers go to wsrv.nl, another origin, which `scripts/perf` never budgets, and the server HTML is unchanged

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (plus 2 rounds of touched specs)
- Review rounds: 2 (spec), 1 (audit), 1 (UI, not run)
- First-pass AC FAILs: 1 (AC-3's roadmap *each box*: the 36-px queue-row covers)
- Plan revisions after approval: 2 (Fandom's covers use Fandom's own resize: its host refuses wsrv; `Cover` takes its box's width, so the 36- and 48-px boxes ask 72 and 96)
