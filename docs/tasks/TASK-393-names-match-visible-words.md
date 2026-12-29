---
id: TASK-393
title: 6.86 A button answers to the words on it
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 3
plan_status: none
planned_at_commit:
---

# TASK-393 — 6.86 A button answers to the words on it

## Goal

Saying the words on a button presses it, and a screen reader landing on a setting's number hears the number.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.86 (M21; screen audit, batch C). Feature F-45. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The findings**, in `docs/review/screen-audit.md`, checked on `main` at `ef0dad9f`:
  - SA-09 (§ *Buttons on several comics screens*): `QueueButton.tsx` names *Read next* `Read ${title} next`. `IssueRecord.tsx` shows *✓ read · Dec 2026* on a button always named *Mark read in (run), issue 5 of 60*.
  - SA-59 (§ *Settings*; owner: put the number in the name): `Stepper.tsx`'s number button is named `Edit ${noun}`. Its value is said by the `<output>` beside it, so the plan says whether that is then heard twice.
  - L-12 (`docs/05-roadmap.md` § *Later*): *Finished it* is named *Finished (title)* in `ThumbBar.tsx`. (`FinishBook.tsx` shows *Finished*, so its name already holds its word.)
- **The issue's read button** is a toggle (`aria-pressed`) with a fixed name, which is the usual pattern. Proposed: its name starts with what it shows (*Read · Dec 2026, in Hickman FF, issue 5 of 60*; *Mark read in …*) and `aria-pressed` goes, since the name now says the state. **Settle at the plan gate.**
- **Where the test goes:** `test/e2e/routes.spec.ts` › *no same-origin link on any page answers 404* already opens every page once. Running the one axe rule there costs little browser time (D-277: a PR fails for adding more than 1 minute). Several specs already list the rule for their own screen.
- **What the rule can't see:** axe skips a button whose words are only symbols, and judges a page as it stands, so the pressed state and open sheets need their own assertions.
- Specs that find a button by its old name change with it: `test/e2e/issue-detail.spec.ts`, `test/e2e/settings.spec.ts`, `test/e2e/queue.spec.ts` among them.
- TASK-371 (Ready) changes how these files send a write; TASK-391 changes the *In Up next* line in `QueueButton.tsx`. Whichever is built later rebases.
- Rules: `.claude/rules/ui.md`; UX floor `docs/04-design.md` § 10 (an accessible name on every control).
- *Settled in the lanes PR, so don't ask again:* the read button's name starts with what it shows, and `aria-pressed` goes.

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 390 and 1280px: axe's `label-content-name-mismatch`
finds nothing on any page the route test visits, but for the next-issue strip's
*1 / 8*, excused by name; *Read next* on a run, the read button on an issue and
*Finished it* each have an accessible name that contains the words shown, before
and after a press; and *45* in Settings is named *45, edit minutes a day*.
- [ ] AC-2: Every number in Settings, and each in *Fill the plan*, has a name that starts with the value shown and changes with it: press *+* once and the name holds the new number.
- [ ] AC-3: Given the names are put back as they were on `main`, the sweep over every page fails and names the page and the button.
- [ ] AC-4: § *Later* L-12 in the roadmap keeps only `scrollable-region-focusable`.
- [ ] AC-5: The controls meet the UX floor (`docs/04-design.md` § 10): nothing visible moves or changes its words; axe passes at each width it is run at.

## Out of scope

- The next-issue strip (*1 of 8* for *1 / 8*).
- The *Up next* shelf that scrolls and can't take focus (L-12).
- What any button shows.

## Files likely touched

- `src/components/QueueButton.tsx`, `src/components/IssueRecord.tsx`, `src/components/Stepper.tsx`, `src/components/ThumbBar.tsx`
- `test/e2e/routes.spec.ts`, and the specs that use the old names
- `docs/05-roadmap.md` § *Later* L-12

## Verification

- Automated: `test/e2e/routes.spec.ts` (the sweep), `test/e2e/settings.spec.ts`, `test/e2e/issue-detail.spec.ts`.
- Manual: with Windows Voice Access on, say *click Read next* on a run → expected: the run goes to the top of Up next.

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
