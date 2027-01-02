---
id: TASK-425
title: 6.110 Let a note go
status: Ready
depends_on: []
size: M
model: sonnet
autonomy: attended
ui: true
lane: shell
merge: 4
plan_status: approved
planned_at_commit: 4b67f350
---

# TASK-425 — 6.110 Let a note go

## Goal

You can throw away a note you jotted, and get it back if you didn't mean to.

## Context

- Roadmap: `docs/05-roadmap.md` § 6.110 (M21; screen audit, batch AB). Feature F-16. Its **Check:** is AC-1, verbatim; the owner agrees it by merging or edits it first.
- **The finding**, SA-95 in `docs/review/screen-audit.md` § *Inbox*, checked on `main` at `ef0dad9f`: a note's one button is *Resolve*, and `/api/inbox` has only POST.
- **Storage:** `inbox.resolved_at` set, with `book_id`, `run_id`, `title_id` and `artist_id` all null. No schema change, and never a hard delete (hard rule 4). The comment above the table in `src/db/schema.ts` says what resolving means: add this case to it.
- **Undo reopens only what this removed.** `reopenNote` in `src/db/inbox-writes.ts` already checks that the same thing resolved the note; a note removed and since resolved elsewhere must be refused.
- *Settled by the owner, 2026-12-31 (D-296), so don't ask again:* *Remove* is a grey text button beside *Resolve*. The rule that lets *Remove* be red (`.claude/rules/ui.md`) isn't needed here: the owner chose grey.
- At 360px the note shares its row with both buttons: TASK-401 (6.91) puts *Resolve*'s choices on their own line. Whichever is second fits the first.
- A write follows `src/db/write-base.ts` and the browser sends it as the other Inbox writes do; TASK-371 changes that, TASK-376 moves the inbox writes, and TASK-231 and TASK-263 change the page.
- Design: `design/mockups.html` § `capture` draws only *Resolve*: draw *Remove* there in the same PR.
- *From TASK-412 (6.100, PR #764):* below 768px every `.row.note .btn` is already 44px tall (the rule after `.sk-head`
  in `globals.css`, with `.sk-btn` for the loading row), so *Remove* there needs no height of its own; the frames in
  `design/mockups.html` § `capture` draw that height inline. (arrived after the plan was approved)

## Acceptance criteria

- [ ] AC-1 (roadmap **Check:**, verbatim):
(proposed; the owner agrees it by merging or edits it first)
in the browser (0.11) at 360, 390 and 1280px: pressing *Remove* on a note takes
it off the list and the counts go down by one; *Undo* puts it back in its place
with its text and kind; after a reload a removed note stays gone and a restored
one is there; the note's row is still in the table; axe passes.
- [ ] AC-2: `DELETE /api/inbox` with an open note's id answers 200 and sets `resolved_at`; an unknown id and one already resolved answer 404 and change nothing; without a session, 401.
- [ ] AC-3: Given a note removed and then resolved by an add in another tab, *Undo* is refused with a reason and the add's link stays.
- [ ] AC-4: After *Remove*, focus is on the next note's *Remove*, or on the page's heading when none is left.
- [ ] AC-5: Given a refused save, the note is still there and a message says so with *Retry*.
- [ ] AC-6: The note's row meets the UX floor (`docs/04-design.md` § 10): 44px targets on a phone, a name that says which note, no sideways scroll at 360px; screenshots at each `ui.viewports` width.

## Out of scope

- Editing a note, or a list of removed ones.
- Removing the Inbox's other rows (a review, a quarter to plan).
- What the navigation counts (roadmap 6.102).

## Files likely touched

- `src/db/inbox-writes.ts`, `src/app/api/inbox/route.ts`, `src/db/schema.ts` (a comment)
- `src/app/inbox/page.tsx`, `src/components/Capture.tsx`, `src/app/globals.css`
- `design/mockups.html`, `design/mockups-index.md`

## Verification

- Automated: `test/inbox.test.ts`, `test/inbox.test.tsx`, `test/session-gate.test.ts`; a browser test of *Remove* and *Undo*.
- Manual: jot *test*, press *Remove*, then *Undo* → expected: the note goes, then comes back where it was.

## Follow-ups

_Work noticed during this task and deliberately left out. Each bullet ends `→ <path> § <section>` (where it was placed) or `→ not tracked: <reason>`. See `.claude/skills/track-follow-ups/classify.md`; the PR's Follow-ups section is copied from here._

## Plan

_Planned on 2026-12-31 against `main` at `4b67f350`. The owner approves it by merging the PR that adds it, before any code._

**What changes:** each note gets a grey *Remove* beside *Resolve*. It takes the note off the list at once, with *Undo*. The row stays in the table: `resolved_at` is set and all four links are null, which is what *removed* means.

**Steps**

1. Write the tests below and see them fail.
2. `src/db/inbox-writes.ts`, three changes:
   - `removeNote(userId, noteId)`: sets `resolvedAt` to `now()` and the four links to null, `WHERE` the id and user match and `resolved_at IS NULL`. Returns the id, or null.
   - `restoreNote(userId, noteId)`: sets `resolvedAt` to null, `WHERE` the id and user match, `resolved_at IS NOT NULL` and all four links are null. Returns the id, or null.
   - `resolveNote`: also claims a *removed* note, so its `WHERE` accepts `resolved_at IS NULL` **or** all four links null. An add from another tab then links the note, and *Undo* is refused (AC-3). A note already linked is still refused. Say all this in its comment.
   - One update each, no transaction: no other row is involved.
3. `src/app/api/inbox/route.ts`, in the shape of its `POST`:
   - `DELETE { id }`: 401 with no session, 400 when `id` isn't a positive whole number, 404 when `removeNote` gives null, else `{ ok: true }`.
   - `PATCH { id }`: the undo. 401 and 400 as above; 409 with *This note was resolved somewhere else, so it stays as it is.* when `restoreNote` gives null, else `{ ok: true }`.
4. `src/db/schema.ts`: the comment above `inbox` says a resolved note with no link was removed. A comment only: `npm run db:generate` must write no migration.
5. `src/components/Capture.tsx`: a client component `RemoveNote({ id, text })`.
   - A `<button type="button" className="note-remove" aria-label={"Remove: " + text}>Remove</button>`.
   - A press calls `send("/api/inbox", "DELETE", { id })` (`src/lib/send.ts`). A second press while one is going does nothing.
   - On success, in order: find where focus goes (the `.note-remove` in the next note's row; when this was the last row, the one before it; with no note left, the `h1`), move it there (with TASK-418's focus helper, if it is on `main` by then), `push({ label: "Note removed", detail: text, undo })` from `useUndo`, then `router.refresh()`.
   - `undo` sends the `PATCH`, throws `refusedUndo(answer)` when refused, as `AddToTitleShelf.tsx` does, else calls `router.refresh()`.
   - On any failure: `fail({ label: "Couldn't remove the note.", retry })`. The list isn't changed before the answer, so the note is still there.
6. `src/app/inbox/page.tsx`: in the notes' `<li>` only, wrap what is there for *Resolve* and the new `RemoveNote` in one `<span className="note-verbs">`. All three forms of *Resolve* keep working: the picker, the link and the held button. Give the `h1` `tabIndex={-1}` unless TASK-419 already has. The other rows (a review, a quarter to plan) get no *Remove*.
7. `src/app/globals.css`, by the `.row.note` rules:
   - `.note-remove`: no background or border, `color:var(--muted)`, `min-height:44px`, `min-width:44px`, the text size of `.btn.sm`; 32px high from 768px. It keeps the shared focus ring. Never `--danger` or `--brand`.
   - `.note-verbs`: a wrapping flex row, aligned to the end. If TASK-401 has given *Resolve*'s choices a line of their own, keep that.
   - A note's *Resolve* is 32px high on a phone today; AC-6 asks 44px, so raise it there too.
8. `design/mockups.html` § `capture`: *Remove* on every note row in the phone, tablet and desktop frames, and a sentence in the notes on the toast and on focus. Then `npm run mockups:index`.

**Files not in the list above:** `test/e2e/inbox.spec.ts`, new: no browser test covers this page yet. No table is added, so the export is unchanged.

**Tests**

- AC-1, `test/e2e/inbox.spec.ts` at 360, 390 and 1280px: remove the middle one of three notes; the list, *Unresolved* and the dashboards' count go down by one; *Undo* puts it back in its place with its text and kind; reload after each; axe passes. `test/inbox.test.ts`: the row is still in the table.
- AC-2, `test/inbox.test.ts`: "DELETE removes an open note"; an unknown id and a resolved one give 404 and change nothing; a bad id 400; no session 401 for `DELETE` and `PATCH`.
- AC-3, `test/inbox.test.ts`: "removed, then resolved by an add: Undo answers 409 and the link stays". A second test: a linked note is never claimed again.
- AC-4 and AC-5, `test/inbox.test.tsx`: focus goes to the next *Remove*, to the one before when the last row went, and to the heading when none is left; a refused save keeps the note and offers *Retry*, and *Retry* sends again.
- AC-6, in the browser spec: 44px targets on a phone, the name says which note, no sideways scroll at 360px with a 200-letter note; screenshots at each width.

**Choices this plan makes**

- When the note removed was last in the list, focus goes to the note before it. AC-4 names only the next note and the empty list.
- If an add claims a removed note and that add is then undone, the note comes back to the Inbox as open.

**Risks**

- TASK-401 and TASK-419 change this page and its styles. Whichever comes second fits the first.
- The page refresh could lose focus if the next row is drawn anew. The rows keep `key={n.id}`, and the browser spec checks focus after the refresh.

**Size:** M, 11 files. **Follow-ups:** none expected.

## Review log

_Filled by /implement-task. One line per round._

## Blocked

_Only if status is Blocked: what failed, what was tried, best hypothesis, decision needed._

## Metrics

- Verify rounds:
- Review rounds:
- First-pass AC FAILs:
- Plan revisions after approval:
