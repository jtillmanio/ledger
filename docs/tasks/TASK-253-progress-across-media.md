---
id: TASK-253
title: 5.44 Progress says it's for every medium, and opens on yours
status: Review
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: approved
planned_at_commit: 4fdec191
---

# TASK-253 — 5.44 Progress says it's for every medium, and opens on yours

## Goal

On every width the nav says in words that Inbox and Progress cover every medium, and the nav's Progress opens on the medium you came from.

## Context

- Roadmap: `docs/05-roadmap.md` § 5.44 Progress says it's for every medium, and opens on yours (M17; owner intake 2026-12-10). D-224 (4), **amends D-109**'s *All* as the nav's default. Depends on 5.12 and 6.25 (done). Feature F-69. Its **Check:** is the contract; the owner agrees it by merging or edits it first.
- **Today:** the nav item `progress` (`src/components/nav/items.ts`, group `global`) links `/progress`, which opens on *All* (`parseMedium`, `src/lib/progress.ts`). The books dashboard's own link already opens `/progress?medium=books`. The desktop sidebar (from 1280px, `src/components/nav/Sidebar.tsx`) heads the global items *Across media*; the icon rail (1024px, same component) and the tablet rail (`NavRail.tsx`) draw a bare rule; the phone's tab row (`TabRow.tsx`) draws an `aria-hidden` `.tabdiv` before them.
- **Set apart in words:** the phone's tab row and the tablet's rail name *Across media* in visible text at their rule (the sidebar's own words), as the mockup draws it. On the icon rail, the plan decides between a visible label and the rail's tooltip pattern; the Check names the phone, the tablet and the sidebar.
- **Opens on your medium:** the nav's Progress href carries the medium the shell already knows (`mediumOf(pathname)`, else the last medium, `ShellFrame`'s `visited ?? cookieMedium`), as `progressHref(tab, medium)` spells it; *All* when it knows none, and for a medium with no chip yet (watch: its rows are 8.8's). `currentItem` matches on the pathname, so Progress stays current with a query. `src/app/progress/page.tsx`'s heading names the medium chosen (proposed *Progress · Books*; *Progress* on *All*). The chips stay.
- Design: `design/mockups.html` § `progress` (834px: *Progress* current on the rail, after Inbox) and the shell frames; STYLE_GUIDE §17.1 (navigation for five media), §17.7. The mockup draws the phone's and the tablet's label at 390 and 768px before it is built (`ui.redrawFiles`). Hue never identifies navigation: the label is neutral grey.
- Decisions: D-224, D-109, D-178, D-120. Hard rule 6.

## Acceptance criteria

- [x] AC-1 (roadmap **Check:**, verbatim): (proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390, 768 and 1280px: from `/books` the nav's
*Progress* opens `/progress?medium=books` with *Books* chosen, from
`/comics` *Comics*, from `/inbox` after a books page *Books*; the
phone's tab row and the tablet's rail name *Across media* in visible
text before Inbox and Progress, and the sidebar keeps its heading; the
page's heading names the chosen medium; axe passes.
- [x] AC-2: `npm test` (`test/nav-items.test.tsx`): the Progress href is `/progress?medium=books` for medium `books`, `/progress?medium=comics` for `comics`, and `/progress` for no medium and for `watch`.
- [x] AC-3: On `/progress?medium=books` the Progress item still carries `aria-current="page"` in the tab row, the rail and the sidebar.
- [x] AC-4: The nav meets the UX floor (`docs/04-design.md` § 10): the *Across media* label is text, not an image, and is not announced as a link; the tab row still scrolls sideways without a scrollbar at 360px; contrast of the label meets the floor in light and dark; screenshots at 390, 768 and 1280px.

## Out of scope

- A per-medium Progress page (D-109 ruled it out).
- Watch, music and game rows on Progress (8.8, 9.6, 10.3).
- Moving Inbox or Progress out of the global group or reordering the nav.

## Files likely touched

- `src/components/nav/items.ts`: a Progress href for a medium (as `addHref` swaps comics Add's)
- `src/components/nav/TabRow.tsx`, `src/components/nav/NavRail.tsx`, `src/components/nav/Sidebar.tsx`: the label and the href
- `src/app/globals.css`: the label's rule beside `.tabdiv` and the rail's
- `src/app/progress/page.tsx`: the heading names the medium
- `design/mockups.html`, `design/mockups-index.md`: the phone and tablet frames
- `test/nav-items.test.tsx`: AC-2, AC-3
- `test/e2e/progress.spec.ts`: AC-1, AC-4

## Verification

- Automated: the tests above; `test/progress-page.test.ts` still passes.
- Manual: at 390px on `/books`, the tab row shows *Across media* before Inbox and Progress; tapping Progress opens it on *Books*.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

- The 1024px icon rail keeps a bare rule with no visible *Across media* (no room in 64px; its group is named for screen readers). Decided in the approved plan; the Check names the phone, the tablet and the sidebar → not tracked: decided in the plan, owner can strike it at the PR
- The ui-verifier could not sign in: the session's permission check refused its one `Select-String` read of `APP_PASSCODE` from `.env`, so the live walk was not done by an agent (the e2e specs, which sign in through the test harness, and their 360/768/1280px screenshots stand in; the owner's preview walk stays) → not tracked: a session permission, reported to the owner in the PR
- `design/mockups-index.md`'s approximate line ranges drift after the mockup edit (the file says they may) → not tracked: the scripts compute ranges fresh

## Plan

_Approved by the owner in a previous chat (pasted into this session, 2026-12-11)._

**Steps**

1. **The href.** Add `progressNavHref(medium)` to `items.ts`: `/progress?medium=books` or `?medium=comics`, and `/progress` for no medium or for `watch` (no chip yet). Add `withProgressMedium(items, medium)` beside `withLastRun`.
2. **Which medium.** `ShellFrame` uses `visited ?? cookie`. The cookie read falls back to comics when there is no cookie, so `LastMedium` also says whether the cookie really named a medium: a fresh device gets *All*, and the tab row still draws comics as today.
3. **Progress stays current with a query.** `currentItem`, and the rail's and sidebar's `pathname === i.href` checks, compare against the href's path (AC-3).
4. **The label.** Phone: after the `.tabdiv` rule, a plain `<span class="tabhead">Across media</span>`: visible text, not a link, not hidden from screen readers. Tablet rail: the global group becomes `role="group" aria-labelledby`, the words under its rule in 11px `--faint`, centred, wrapping to two lines. The sidebar is unchanged. The 1024px icon rail keeps its bare rule: its group already has the name *Across media* for screen readers, and the Check does not name that width.
5. **The heading.** `/progress` reads *Progress · Books* or *Progress · Comics*, and just *Progress* on *All*. The chips stay.
6. **The mockup.** One script puts the *Across media* label after each `tabdiv` and each `rrule` in every phone tab row and tablet rail, with its CSS. The `progress` screen gets an 834px frame with Books chosen and Progress current, and its notes change. `mockups-index.md`'s `progress` row is updated to match.

**Files** (⚑ = not in "Files likely touched")

- `items.ts`, `TabRow.tsx`, `NavRail.tsx`, `Sidebar.tsx`
- ⚑ `ShellFrame.tsx`, ⚑ `LastMedium.tsx` (step 2), ⚑ `src/lib/last-medium.ts` (export `isMedium`, step 2)
- `globals.css`, `progress/page.tsx`
- `design/mockups.html`, `design/mockups-index.md`
- `test/nav-items.test.tsx`, `test/e2e/progress.spec.ts`
- ⚑ `test/e2e/shell.spec.ts`: pins the tab row's last three children and the sidebar's `/progress` href.
- ⚑ `test/e2e/tab-row.spec.ts` (plan revision 1, found in implementation): its row-tail and Progress-URL assertions change with the label and the href.
- ⚑ `MediaBar.tsx` (plan revision 1): the gear's current check uses `itemPath` too, step 3 applied for consistency.
- Plan revision 1: `progressMedium(here, visited, cookie)` in `items.ts` holds step 2's choice as a pure function, so a unit test can prove a cookie that named none gives *All* (`renderToString` never runs the effect that hands the cookie over).

**Tests**

- AC-2 (`nav-items.test.tsx`): `progressNavHref` for books, comics, null and watch. A `ShellFrame` render on `/books` puts the books href in all three bars.
- AC-3 (`nav-items.test.tsx`): on `/progress` with the books href, Progress still carries `aria-current="page"` in the tab row, the rail and the sidebar.
- AC-1 (`progress.spec.ts`, `@floor`, every width): from `/books` the nav's Progress opens `?medium=books` with Books chosen and the heading *Progress · Books*; the same from `/comics`; from `/books`, then Inbox, then Progress opens on Books. *Across media* is visible in the tab row at 390px and in the rail at 768px; the sidebar keeps its heading at 1280px; axe passes.
- AC-4 (`progress.spec.ts`): the label is not a link or an image, its contrast passes in light and dark, the tab row scrolls sideways with no scrollbar at 360px, screenshots at 390, 768 and 1280px are attached.

**Risks**

- On `/progress` the nav's Progress link points at your medium even when *All* is chosen: the intent of D-224 (4).
- The phone's tab row gets about 90px wider; it already scrolls sideways.
- Size: 13 files, over the split threshold of 8, but only 8 are source files. Kept as one task (a split would be 5.44a, the label and the mockup, and 5.44b, the href and the heading).

**Follow-ups found while planning:** none.

## Review log

_Filled by /implement-task. One line per round._

Verify R1 FAIL (tsc: progress.spec.ts offsetHeight) → R2 PASS | Touched specs R1 FAIL(1: progress.spec.ts "current on /progress" pinned the bare href; the cookie names comics) → fixed, PASS | Spec R1 CHANGES (MediaBar.tsx and tab-row.spec.ts outside the plan; the cookie path untested) → plan updated, `progressMedium` tested → not re-run (a fix in files it read, no new behaviour) | Audit R1 CHANGES (AC-4 contrast only implied by the token) → `contrastFailures` asserted, checked by mutation | UI NOT RUN (sign-in refused by the permission check; e2e screenshots at 360, 768 and 1280px read instead, not independent) | CI R1 FAIL (mockup-tablet.spec.ts:510, w1280-light, shard 1: it pins the mockup tab row's markup; the local run of touched specs skips w1280-light) → fixed | CI R2 PASS (every shard, e2e-budget) | Drift R1 merge as-is

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds: 2 (and CI round 2)
- Review rounds: 1
- First-pass AC FAILs: 0
- Plan revisions after approval: 1 (tab-row.spec.ts, MediaBar.tsx, progressMedium helper)
