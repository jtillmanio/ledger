---
id: TASK-271
title: 9.8 Artist lists by genre, Someday, and genres you approve (6 of 6) — Up next's Start next, and Situation from the backlog
status: Ready
depends_on: [TASK-267, TASK-269, TASK-270, TASK-240, TASK-241, TASK-243]
size: M
model: sonnet
autonomy: attended
ui: true
lane: music
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-271 — 9.8 Artist lists by genre, Someday, and genres you approve (6 of 6) — Up next's Start next, and Situation from the backlog

## Goal

The music dashboard's Up next ends with the next artist of each of your genre lists, ready to start, and *Artists to get into* shows those same next artists.

## Context

- Roadmap: `docs/05-roadmap.md` § 9.8 (M25), and § 9.6's note *From the 2026-12-17 intake (D-245)*. Feature F-55. Its **Check:** is AC-1, verbatim. **This part's merge ticks 9.8.**
- **Split, 6 of 6.** TASK-267 to TASK-270 built the lists, genres and their screens.
- **Up next** (D-245): 9.6 built *Continue* then *New* (TASK-240's reads, TASK-241's shelf, TASK-243's tab) and left room for this third group, **Start next**: each list's first artist, in the backlog's list order (TASK-267's answer to its question 2), with *Start* (TASK-230's follow write to `listening`, which takes the artist off the list, with an Undo). An artist is not an album, so the group is drawn as MR-D15's *Artists · listening* group is in In flight. *New* still shows the New group alone. The status tab's count equals the rows it shows (`.claude/rules/ui.md`).
- **Situation**, *Artists to get into* (TASK-240, TASK-241): each list's next artist, in list order, replacing the order TASK-240's plan chose (D-242).
- **The frames** are TASK-266's dashboard variant (Up next with three groups; Situation from the backlog), which win on layout and copy.
- Nothing is stored (hard rule 2). Every read is one statement in `src/db/music-queries.ts`, as TASK-240's are, and `/music`'s query budget (`test/query-budget.test.ts`) holds.
- Decisions: D-242, D-245, MR-D15, MR-Q10. Design: `docs/04-design.md` § 10. The UX floor, § 12. The dashboards; `.claude/rules/ui.md`.
- *From TASK-266 (9.8, PR #505):* `musicdash` keeps 9.0's Up next and Situation; the variant `musicupnext` draws D-245's, and this part redraws `musicdash` from it when it builds it (the variant can then go, with its index row and its `docs/review/copy-pass.md` line).
- *From TASK-361 (6.71, PR #641):* no test ties `docs/review/copy-pass.md` to the index any more, so the variant's line there can stay when the variant goes.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim; this part proves none of the Check's clauses (TASK-267, TASK-268 and TASK-269 prove them); its merge ticks 9.8):
with the test database: three artists followed at `want`, two put on
*Metal* in the order B, A. The backlog shows *Metal* with B then A, B marked
*next*; Someday holds C alone. Starting B takes it off *Metal* (A is first,
ordinal 1), and its Undo puts B first again. An artist whose MusicBrainz genre
is *progressive metal*, with the mapping *progressive metal → Metal*, is
suggested *Metal* and has no genre until it is accepted; once accepted,
*Metal*'s *Add from Someday* lists it before an artist with no genre. Moving an
artist on a list keeps the ordinals contiguous, the export test passes with the
new tables, and at 360px the list screen's controls are 44px in both themes
with no axe violation.
- [ ] AC-2: Given lists *Metal* (B, A) and *Jazz* (D), and an artist followed as `listening` with one to-listen album, Up next reads *Continue* (that album), then *Start next* with B and D in the backlog's list order; A is not in it (`npm test` over the read).
- [ ] AC-3: *Start* on B from Up next moves B under *Artists · listening* in In flight, puts A under *Start next*, and the toast's Undo restores both.
- [ ] AC-4: Situation's *Artists to get into* lists B and D, each list's next artist; with no lists it shows its empty state, never Someday's artists.
- [ ] AC-5: `/music/status`'s Up next count equals the rows it shows, with *Start next*'s artists, and `/music`'s query budget passes; the dashboard meets the UX floor (`docs/04-design.md` § 10. The UX floor) for the new group: contrast in light and dark, *Start* at least 44px with a name, screenshots at each `ui.viewports` width.

## Out of scope

- *Continue* and *New* (TASK-240, built).
- Suggesting artists from outside the lists (D-245, *not chosen*).
- The lists' own screens (TASK-269).

## Files likely touched

- `src/db/music-queries.ts` — *Start next* and Situation's read
- `src/app/music/page.tsx`, `src/components/QueueShelf.tsx` — the group on the dashboard
- `src/app/music/status/page.tsx` — the group in the tab
- `test/music-dashboard.test.ts`, `test/query-budget.test.ts` — the reads, the budget
- `test/e2e/music-dashboard.spec.ts` — *Start* and its Undo

## Verification

- Automated: `test/music-dashboard.test.ts`, `test/query-budget.test.ts`, `test/e2e/music-dashboard.spec.ts`; `npm run test:no-e2e`.
- Manual: `npm run dev` with two lists → expected: Up next ends with *Start next*, each list's first artist; *Start* moves the artist to In flight, Undo puts it back.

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
