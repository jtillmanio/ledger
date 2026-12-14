---
id: TASK-206
title: 8.10 People: director and cast pages
status: Ready
depends_on: [TASK-201, TASK-191]
size: M
model: sonnet
autonomy: attended
ui: true
plan_status: none
planned_at_commit:
---

# TASK-206 — 8.10 People: director and cast pages

## Goal

Every director, creator and cast member has a page listing the titles in your watchlist that credit them, by role, with how many you've watched; from it you can look up their other work and add it.

## Context

- Roadmap: `docs/05-roadmap.md` § 8.10 People: director and cast pages (M24). Feature F-54. Its **Check:** is AC-1, verbatim.
- Backlog intake, 2026-10-20 (the owner's shelf ideas *Christopher Nolan* and *Spielberg*). Depends on 8.1 and 8.3. **Not split:** a page, its read, one TMDB call through a route, and links from rows and sheets are API and UI in about eight files; sized M rather than the entry's S for the links, the route and the shelf action.
- **The page**, `/watch/person/[id]` (frame B31, `design/MR-B2-Watch-screens-2.dc.html`): the titles in your watchlist crediting the person (`title_credits`), grouped by role, in release order, each with its status, and `watched / listed` in mono. Opening it never calls TMDB.
- **Links:** every director, creator and cast name on a row (TASK-187) or a sheet (TASK-191) links here.
- ***Their other work*** is a search you start: a route calling `/person/{id}/combined_credits` (added to `src/lib/tmdb.ts`), each result with *Add* through TASK-184's add.
- Nothing creates a person page: every credited person has one. To keep one on hand, save 8.3's person filter as a view (TASK-190) or copy the page into a shelf: 8.6 says *Add these to a shelf…* reaches a person page *once 8.10 lands*, and 8.6 lands first, so this task adds it (TASK-201's bulk add).
- Studios and networks get 8.3's filters and saved views, not pages (data model 2.5d).
- Decisions: D-74; data model 2.5d, 2.20. Design: B31.
- *From TASK-187 (8.3, PR #444):* the watch list's row names a film's director and a show's creator on its second line (*Directed by …*, *Created by …*; `src/components/TitleRow.tsx`, `watchList()`'s `person`) as plain text: this task makes the name the link to that person's page, and the read would then carry the person's id beside the name.
- *From TASK-202 (8.6, PR #485):* *Add these to a shelf…* is `src/components/AddToTitleShelf.tsx`: pass it `titleIds` in the page's order. It opens `TitleShelfSheet` (B18) and makes one write with one undo. B18's per-shelf *N of these already on it*, and a submit that counts only the new titles (*Add 5 to …*), need each shelf's member ids in `GET /api/watch/shelves`. 8.6 doesn't do that: its button counts every title shown, and its toast says how many were already on the shelf. This page's picker would show the same thing, so this task may add the member ids.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this task proves the whole Check):
a person credited as director on two listed films and as cast on
one show renders three rows under two roles. A name on a film's sheet links to
the page. Opening the page makes no TMDB call, and *Their other work* makes
one.
- [ ] AC-2: Given a person credited as director on two listed films, one watched, that role's count reads `1 / 2` in mono, with each film's status.
- [ ] AC-3: *Their other work* lists results not already in the watchlist, each with *Add*; adding one puts it on the page under its role.
- [ ] AC-4: *Add these to a shelf…* on the page puts its titles on a title shelf in page order, with one Undo.
- [ ] AC-5: The person page meets the UX floor (`docs/04-design.md` § 10. The UX floor): loading and error drawn, and *Their other work*'s pending and error, every name link and *Add* a real control with a name and ≥ 24px, contrast in light and dark, screenshots at each `ui.viewports` width.

## Out of scope

- Pages for studios or networks (filters and views instead).
- A people search or index.

## Files likely touched

- `src/app/watch/person/[id]/page.tsx` (new), `loading.tsx`, `error.tsx` — the page
- `src/db/queries.ts` — the person's titles
- `src/lib/tmdb.ts`, `src/app/api/watch/person/[id]/route.ts` (new) — *Their other work*
- `src/components/TitleRow.tsx`, `src/components/TitleDetail.tsx` — name links
- `test/e2e/person.spec.ts` (new)

## Verification

- Automated: `test/e2e/person.spec.ts` (three rows under two roles, the sheet's name link, no TMDB call on open and one on *Their other work*).
- Manual: `npm run dev`, a film's sheet → its director → expected: B31's page.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Written by /plan-batch or /implement-task Phase 1. Approved by the user (plan_status: approved) before any code is written._

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
