---
id: TASK-437
title: 6.46 Signing in takes you where the link went, and nowhere else
status: Ready
depends_on: [TASK-308]
size: S
model: opus
autonomy: attended
ui: false
lane: shell
merge: owner
plan_status: none
planned_at_commit:
---

# TASK-437 — 6.46 Signing in takes you where the link went, and nowhere else

## Goal

A link opened signed out lands, after the passcode, on exactly the page it named.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.46 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Half is done.** `POST /api/login` judges where `next` ends up and keeps it on this site since #624 (`destination`, `test/login-redirect.test.ts`), after this entry was written. That half needs only the Check's own three cases to be in the test.
- **What is left:** `src/proxy.ts` sets `next` to `pathname` alone. It also clones the visit's address, so the visit's own query stays on `/login` beside `next`: clear it, or a link holding its own `next` or `error` reaches the sign-in page.
- **A mistyped passcode** redirects to `/login?error=1`, dropping `next`, so the second try lands on `/`. The Check doesn't name it; it is AC-4 here because the entry's title promises it. **Strike AC-4 if you'd rather not.**
- `/login` puts `next` in a hidden field (`src/app/login/page.tsx`). Whatever carries it back is judged by the same `destination`.
- This is the sign-in path, so security applies: nothing from `next` is ever sent anywhere but this site (D-36 keeps the one-second wait).

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
`npm test`: a signed-out `GET /books/add?series=Foo&n=3&id=foo` redirects to
`/login` with `next` holding the path and the whole query, and a right
passcode then answers a 303 to that same URL; `next` as `//example.org/x`,
`/\example.org` and `https://example.org` each answer a 303 to `/`.
- [ ] AC-2: Given a signed-out `GET /books/list?next=//example.org&error=1`, `/login`'s own query holds only `next`, and the sign-in then lands on that same page of this site.
- [ ] AC-3: Given a query with `&`, `#`, a space and a non-Latin letter, each encoded, it comes back unchanged after signing in.
- [ ] AC-4: Given a wrong passcode with a `next`, the page says *That passcode didn't match.* and a right one then lands on that `next`; a wrong one still waits a second.
- [ ] AC-5: A signed-out `POST` to `/api/...` still answers 401, and `/api/health`, `/favicon.ico` and `/robots.txt` still don't redirect.

## Out of scope

- How the sign-in page looks.
- Remembering a form that was being filled when the session ended.

## Files likely touched

- `src/proxy.ts`
- `src/app/api/login/route.ts`
- `test/login-redirect.test.ts`, `test/session-gate.test.ts`

## Verification

- Automated: `test/login-redirect.test.ts` and `test/session-gate.test.ts`.
- Manual: signed out, open a series page's gap link → expected: after the passcode, Add books has the series and number filled.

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
