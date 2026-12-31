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
plan_status: approved
planned_at_commit: 9cc44190
---

# TASK-437 — 6.46 Signing in takes you where the link went, and nowhere else

## Goal

A link opened signed out lands, after the passcode, on exactly the page it named.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.46 (M21). Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **Half is done.** `POST /api/login` judges where `next` ends up and keeps it on this site since #624 (`destination`, `test/login-redirect.test.ts`), after this entry was written. That half needs only the Check's own three cases to be in the test.
- **What is left:** `src/proxy.ts` sets `next` to `pathname` alone. It also clones the visit's address, so the visit's own query stays on `/login` beside `next`: clear it, or a link holding its own `next` or `error` reaches the sign-in page.
- **A mistyped passcode** redirects to `/login?error=1`, dropping `next`, so the second try lands on `/`. The Check doesn't name it; it is AC-4 here because the entry's title promises it. *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* AC-4 stays.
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

_Planned on 2026-12-31 against `main` at `9cc44190`. The owner approves it by merging the PR that adds it, before any code._

**What planning found**

- The page needs no change: `src/app/login/page.tsx` already puts `next` from its address into the form.
- `next` is encoded once by `searchParams.set` and decoded once by the page, so `pathname + search` as the visit had it comes back unchanged.
- Next takes its own `_rsc` out of the address before the proxy sees it, so it never reaches `next`.
- `test/login-delay.test.ts` pins `/login?error=1` for refusals that have no `next`. They stay exactly that.

**Steps**

1. Tests first; see the new ones fail, except the Check's three outside addresses, which already pass.
2. `src/proxy.ts`: on the cloned address set `url.search = ""`, then `next` to `req.nextUrl.pathname + req.nextUrl.search`. Nothing else in the file changes.
3. `src/app/api/login/route.ts`: `refuse(req, next = "/")` waits its second as now, judges `next` with `destination`, and adds that result's path and query as `next` beside `error=1`; home adds nothing. A form that can't be read has no `next`. The wait stays before anything is judged, the same for every refusal (D-36).

**Files** (all in *Files likely touched*)

- `src/proxy.ts`: the redirect keeps the whole link.
- `src/app/api/login/route.ts`: a refusal keeps it too.
- `test/login-redirect.test.ts`, `test/session-gate.test.ts`: the tests below.

**Tests**

- AC-1: `login-redirect` "a signed-out link lands on its whole address": the proxy's answer for `/books/add?series=Foo&n=3&id=foo`, its `next` posted with the right passcode, the 303's address. The three outside addresses join the `goes home instead of` list.
- AC-2: same file, "the visit's own next and error stay inside next": `/login`'s query has the one key, and the sign-in lands on the page named.
- AC-3: same file, one row each for `%26`, `%23`, `%20` and `%C3%A9`.
- AC-4: same file with fake timers, as `login-delay` uses: pending at 999 ms, then `/login?error=1&next=…`; the right passcode then lands there; an outside `next` and `/a/..//example.org` never leave the site, on the refusal or on the second try. The page's sentence is checked by rendering `Login` with `error` and `next`, its hidden field holding `next`.
- AC-5: `session-gate` keeps its 401 cases and its `/api/export` address, unchanged; "the proxy's matcher leaves out" reads `config.matcher` for `/api/health`, `/favicon.ico` and `/robots.txt`. `routes.spec.ts` already asks for the last two in a browser.

**Risks**

- This is the sign-in path, so the owner merges it. The only new value sent back is one `destination` has already kept on this site.
- A cookie that is there but no longer valid goes to `/login` from the page itself, with no `next`: as today, and out of this Check.

**Size:** 2 source files, 2 tests. **Follow-ups:** none expected.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
