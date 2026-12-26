# Test audit: the exact breaks

The edit behind each finding in `docs/review/test-audit.md`, by finding ID. Grep
the ID, read its block, make the edit, run the tests, then restore the file.

- `-` is the text to find and `+` is what replaces it. Often it is only part of a line, so match the text, not the whole line. No `+` means delete it.
- A finding with several blocks needs them all at once.
- Matched against `main` at `bf1ff422` (2026-12-26). *Moved on* marks a break whose text had changed by then: make the same break in the code as it is now. *In two places* means the text is there twice: the audit broke the one at the line the report gives.
- Never commit a break.

## P1

### E2-park-writes-dnf

`src/db/writes.ts`

```diff
- const saved = await saveBookStatus(userId, { bookId, status: "parked" });
+ const saved = await saveBookStatus(userId, { bookId, status: "dnf" });
```

### E2-start-drops-plan

`src/db/writes.ts`

```diff
- let unplanned: PlanPrior[] = [];
-   if (status === "parked") {
+ let unplanned: PlanPrior[] = [];
+   if (status === "parked" || (status === "reading" && before?.status === "to_read")) {
```

### E3-second-tap

`src/components/TitleStatus.tsx`

```diff
- if (s.status === c.status) return;
```

`src/components/SeasonStatus.tsx`

```diff
- if (status === c.status) return;
```

### E3-shelf-row-edits

`src/components/ShelfTitles.tsx`

```diff
- write({ titleId, note: text })
+ write({ titleId, note: null })
```

`src/components/ShelfTitles.tsx`

```diff
- write({ titleId, remove: true })
+ write({ titleId, to: 1 })
```

### E3-title-controls

`src/components/TitleStatus.tsx`

```diff
- { status: status === "dropped" ? null : "dropped" }
+ { status: null }
```

`src/components/TitleStatus.tsx`

```diff
- write({ titleId }, { rating: r }
+ write({ titleId }, { rating: null }
```

`src/components/WatchWrite.tsx`

```diff
-       fail({ label: `${label} didn't save`, retry: () => void write(target, fields, label) });
```

### E3-watched-day

`src/components/TitleStatus.tsx`

```diff
- (day === null || day === localToday() ? {} : { watchedOn: day === "" ? null : day })
+ ({})
```

### U2-overage-move-year

`src/db/writes.ts`

```diff
- o.year = ${year} AND o.past_rule
+ ${year}::int IS NOT NULL AND o.past_rule
```

### U2-undo-accept-year

`src/db/writes.ts`

```diff
- db.delete(planAcceptance).where(eq(planAcceptance.year, year))
+ db.delete(planAcceptance).where(sql`${year}::int IS NOT NULL`)
```

### U2-undo-many-dnf

`src/db/writes.ts`

```diff
- inArray(bookStatus.status, ["read", "dnf"])
+ inArray(bookStatus.status, ["read"])
```

### U2-undo-many-notes

`src/db/writes.ts`

```diff
- const gone = await tx.delete(bookStatus).where(and(mine(statused), isNull(bookStatus.rating), isNull(bookStatus.notes),
+ const gone = await tx.delete(bookStatus).where(and(mine(statused), isNull(bookStatus.rating),
```

### U3-started-undo-follow

`src/db/writes.ts`

```diff
-     if (had?.state !== "reading") return false;
-     const [reviewed]
+     void had;
+     const [reviewed]
```

### U4-mark-dead-issue

`src/app/api/progress/issue/route.ts`

```diff
- and(eq(issues.id, runIssues.issueId), isNull(issues.deletedAt))
+ eq(issues.id, runIssues.issueId)
```

### U4-mark-dead-run

`src/app/api/progress/issue/route.ts`

```diff
- and(eq(runs.id, runIssues.runId), isNull(runs.deletedAt))
+ eq(runs.id, runIssues.runId)
```

### U4-range-401

`src/app/api/progress/range/route.ts`

```diff
-   if (!userId) return unauthorized();
-   const { runId, placementIds, mode
+   const { runId, placementIds, mode
```

### U4-rule-scoped

`src/db/writes.ts`

```diff
- and(eq(volumeRules.series, rule.series), isNull(volumeRules.runId),
-         isNull(
+ and(eq(volumeRules.series, rule.series),
+         isNull(
```

### U4-sheet-dates

`src/components/RangeSheet.tsx`

```diff
-         ...(mode === "date" && { date }),
```

`src/components/RangeSheet.tsx`

```diff
-         ...(mode === "spread" && { from, to }),
```

### U4-sheet-spread-from

`src/components/RangeSheet.tsx`

```diff
- { from, to }),
+ { from: to, to }),
```

### U4-spread-middle

`src/db/writes.ts`

```diff
- ELSE round(p.k * (${to}::date - ${from}::date)::numeric / (p.n - 1))::int
+ ELSE (p.k / (p.n - 1)) * (${to}::date - ${from}::date)
```

### U4-spread-one

`src/db/writes.ts`

```diff
- CASE WHEN p.n = 1 THEN ${to}::date - ${from}::date
+ CASE WHEN p.n = 1 THEN 0
```

### U4-spread-order

`src/db/writes.ts`

```diff
- (ROW_NUMBER() OVER (ORDER BY ri.sequence) - 1)::int AS k
+ (ROW_NUMBER() OVER (ORDER BY ri.id) - 1)::int AS k
```

### U6-cs-author-change

`src/db/calibre-sync.ts`

```diff
-           set.authorId = authorId;
```

### U6-cs-latestreadid

`src/db/calibre-sync.ts`

```diff
- .orderBy(sql`${readEvents.finishedOn} DESC NULLS LAST`, desc(readEvents.id)).limit(1);
-   return row?.id ?? null;
- }
-
- /** The latest-logged
+ .orderBy(desc(readEvents.id)).limit(1);
+   return row?.id ?? null;
+ }
+
+ /** The latest-logged
```

### U6-cs-month-precision

`src/db/calibre-sync.ts`

```diff
- rec.dateRead!.length === 4 ? "approximate" : rec.precision === "approximate" ? "approximate" : "exact") : "none";
+ rec.dateRead!.length === 4 ? "approximate" : "exact") : "none";
```

### U8-follow-undo-rating

`src/db/music-writes.ts`

```diff
- eq(albumStatus.status, "to_listen"), isNull(albumStatus.rating), isNull(albumStatus.notes)))
+ eq(albumStatus.status, "to_listen")))
```

### U8-follow-undo-state

`src/db/music-writes.ts`

```diff
- if (!now || !sameRow(now, change.after)) return false;
+ if (!now) return false;
```

### U8-hide-mixed

`src/db/music-writes.ts`

```diff
- if (rows.some((r) => r.status !== "to_listen")) throw new NotToListen();
+ if (rows.length > 0 && rows.every((r) => r.status !== "to_listen")) throw new NotToListen();
```

### U8-listen-today-utc

`src/db/music-writes.ts`

```diff
- const on = listenedOn === undefined ? today(now) : listenedOn;
+ const on = listenedOn === undefined ? now.toISOString().slice(0, 10) : listenedOn;
```

### U8-music-401

`src/app/api/music/status/route.ts`

```diff
- if (!(await apiUserId())) return unauthorized();
-   const body = await req.json().catch(() => null);
-   if (typeof body
+ const body = await req.json().catch(() => null);
+   if (typeof body
```

### U8-reopen-link

`src/db/writes.ts`

```diff
- .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId),
-       "bookId" in link ? eq(inbox.bookId, link.bookId)
-         : "runId" in link ? eq(inbox.runId, link.runId)
-         : "titleId" in link ? eq(inbox.titleId, link.titleId) : eq(inbox.artistId, link.artistId)));
+ .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId)));
```

### U8-resolve-twice

`src/db/writes.ts`

```diff
- .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId), isNull(inbox.resolvedAt)))
+ .where(and(eq(inbox.id, noteId), eq(inbox.userId, userId)))
```

### U8-undo-hide-some

`src/db/music-writes.ts`

```diff
- if (rows.length !== ids.length) return false;
-     const had
+ if (rows.length === 0) return false;
+     const had
```

### N1-add-undo-notes

`src/db/writes.ts`

```diff
- eq(bookStatus.status, "to_read"),
-     isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn));
+ eq(bookStatus.status, "to_read"),
+     isNull(bookStatus.rating), isNull(bookStatus.finishedOn));
```

### N1-add-undo-shelved

`src/db/writes.ts`

```diff
- others.length + shelved.length + planned.length
+ others.length + planned.length
```

### P7-copy-undo-notes

`src/db/writes.ts`

```diff
-       isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn), isNull(bookStatus.startedOn),
+       isNull(bookStatus.rating), isNull(bookStatus.finishedOn), isNull(bookStatus.startedOn),
```

### P8-add-undo-film-event

`src/db/watch-writes.ts`

```diff
- if (change.film.event !== null && (await newestEvent(tx, filmFound)) !== change.film.event) return false;
```

## P2

### E2-even-all-q1

`src/lib/plan-rail.ts` (*Moved on*)

```diff
- const share = total / 4;
+ const share = total;
```

### E2-plan-page-figures

`src/app/books/plan/page.tsx`

```diff
- `${total.books} ${total.books === 1 ? "book" : "books"} · ${kWords(total.plannedWords)} of ${kWords(total.capacity)}`
+ `${total.books} ${total.books === 1 ? "book" : "books"} · ${kWords(total.capacity)} of ${kWords(total.plannedWords)}`
```

`src/lib/plan-rail.ts`

```diff
- text: `${kWords(words)} of room ${where}`
+ text: `${kWords(words * 2)} of room ${where}`
```

### E2-planned-no-figures

`src/db/writes.ts`

```diff
- : { books: Number(budget?.books ?? 0), words: Number(budget?.planned_words ?? 0), carried: 0 };
+ : { books: 0 * Number(budget?.books ?? 0), words: 0 * Number(budget?.planned_words ?? 0), carried: 0 };
```

### E2-started-deck-front

`src/db/writes.ts`

```diff
- await placeInPlan(userId, bookId, "on_deck", tx);
-     const [{ ordinal }]
+ await placeInPlan(userId, bookId, "on_deck", tx);
+     await tx.execute(sql`UPDATE reading_plan SET ordinal = CASE WHEN book_id = ${bookId} THEN 1 ELSE ordinal + 1 END WHERE user_id = ${userId} AND period = 'on_deck'`);
+     const [{ ordinal }]
```

### E2-suggest-least-room

`src/app/books/plan/page.tsx`

```diff
- q.capacity - q.plannedWords > best.capacity
+ q.capacity - q.plannedWords < best.capacity
```

### E2-universe-started-follow-only

`src/db/queries.ts`

```diff
- OR p.follow_state IN ('tracking', 'reading') OR EXISTS (
-         SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
-         WHERE sb.universe_id = p.universe_id AND sb.deleted_at IS NULL
-           AND ss.status IN ('read', 'reading', 'listening', 'dnf')))
+ OR p.follow_state IN ('tracking', 'reading'))
```

`src/db/queries.ts`

```diff
- FILTER (WHERE p.follow_state IN ('tracking', 'reading') OR EXISTS (
-              SELECT 1 FROM books sb JOIN book_status ss ON ss.book_id = sb.id AND ss.user_id = ${userId}
-              WHERE sb.universe_id = p.universe_id AND sb.deleted_at IS NULL
-                AND ss.status IN ('read', 'reading', 'listening', 'dnf')))::int
+ FILTER (WHERE p.follow_state IN ('tracking', 'reading'))::int
```

### E3-add-retry-noop

`src/components/WatchSearch.tsx`

```diff
- fail({ label, retry: () => void add(r) });
+ fail({ label, retry: () => {} });
```

### E3-franchise-verbs

`src/components/FranchiseEdit.tsx`

```diff
- send({ name: next }
+ send({ name }
```

`src/components/FranchiseTree.tsx`

```diff
- body: { chronology: null }
+ body: { chronology: 1 }
```

`src/components/FranchiseTree.tsx`

```diff
- body: { remove: true }
+ body: { remove: false }
```

`src/components/AddToFranchise.tsx`

```diff
- undo: async () => { await undoFranchiseChange(res.body.change); router.refresh(); }
+ undo: async () => { router.refresh(); }
```

### E3-issue-fail-rollback

`src/components/IssueRecord.tsx`

```diff
- if (!saved) put(p);
```

### E3-nest-undo

`src/components/FranchiseEdit.tsx` (*Moved on*)

```diff
- undo: async () => { await undoFranchiseChange(res.body.change); router.refresh(); }
+ undo: async () => { router.refresh(); }
```

### E3-queue-add-undo

`src/components/QueueButton.tsx`

```diff
-           await queueCall("DELETE", { runId });
```

### E3-year-counts

`src/app/watch/page.tsx`

```diff
- {soFar.seasons.toLocaleString()}
+ {soFar.films.toLocaleString()}
```

### U2-accept-again-total

`src/db/writes.ts`

```diff
- set: { acceptedAt: sql`now()`, acceptedTotal }
+ set: { acceptedAt: sql`now()` }
```

### U2-accept-fits

`src/db/writes.ts`

```diff
- if (!row || Number(row.planned_words) <= Number(row.capacity)) return null;
+ if (!row) return null;
```

### U2-added-eastern

`etl/views.sql`

```diff
- (p_today - 89)::timestamp AT TIME ZONE 'America/New_York'
+ (p_today - 89)::timestamp AT TIME ZONE 'UTC'
```

`etl/views.sql`

```diff
- (p_today + 1)::timestamp AT TIME ZONE 'America/New_York'
+ (p_today + 1)::timestamp AT TIME ZONE 'UTC'
```

### U2-deck-rank

`etl/views.sql`

```diff
- ORDER BY l.ordinal, b.id
+ ORDER BY b.id
```

### U2-draft-deleted

`src/db/queries.ts`

```diff
- WHERE b.deleted_at IS NULL AND NOT ${plannedIn(who)}
+ WHERE NOT ${plannedIn(who)}
```

### U2-draft-new-genre-year

`src/db/queries.ts`

```diff
- AND extract(year FROM r.finished_on) = extract(year FROM ${today}::date)
+ AND extract(year FROM r.finished_on) <= extract(year FROM ${today}::date)
```

### U2-draft-route-drop

`src/app/api/plan/draft/route.ts`

```diff
- const ask = { seed: Number(seed), drop, filters: parsed.filters };
+ const ask = { seed: Number(seed), drop: [] as string[], filters: parsed.filters };
```

### U2-genre-order

`src/db/queries.ts`

```diff
- ORDER BY r.family DESC, r.path
+ ORDER BY r.path
```

### U2-overage-read-year

`src/db/queries.ts`

```diff
- AND o.year = ${year} AND o.past_rule
+ AND ${year}::int IS NOT NULL AND o.past_rule
```

### U2-page-suggest-past

`src/app/books/plan/page.tsx`

```diff
- const ahead = open.filter((q) => year > thisYear || (q.quarter ?? 0) >= focus);
+ const ahead = open.filter((q) => year >= thisYear || (q.quarter ?? 0) >= focus);
```

### U2-rail-own-capacity

`src/components/PlanRail.tsx` (*in two places*)

```diff
- scale, capacity: cap.capacity });
+ scale, capacity });
```

### U2-sheet-deleted

`etl/views.sql`

```diff
-   WHERE b.deleted_at IS NULL
-     AND NOT EXISTS (SELECT 1 FROM plan_period pp
-                     WHERE pp.user_id = p_user AND pp.book_id = b.id
-                       AND (pp.period = p_target
+   WHERE true
+     AND NOT EXISTS (SELECT 1 FROM plan_period pp
+                     WHERE pp.user_id = p_user AND pp.book_id = b.id
+                       AND (pp.period = p_target
```

### U2-togo-parked

`etl/views.sql`

```diff
- AND (es.status IS NULL OR es.status IN ('to_read', 'unlisted', 'parked')))::int AS to_go
+ AND (es.status IS NULL OR es.status IN ('to_read', 'unlisted')))::int AS to_go
```

### U3-carried-start

`src/db/queries.ts`

```diff
-
-           AND bs.started_on_precision <> 'none' AND bs.started_on < ${quarterStart(into)}::date))
+ ))
```

### U3-carry-order

`src/db/writes.ts` (*Moved on*)

```diff
- inArray(bookStatus.status, IN_PROGRESS), isNull(books.deletedAt)))
-     .orderBy(readingPlan.ordinal);
+ inArray(bookStatus.status, IN_PROGRESS), isNull(books.deletedAt)))
+     .orderBy(readingPlan.bookId);
```

### U3-close-deleted

`src/db/queries.ts`

```diff
-     FROM reading_plan rp
-     JOIN book_status bs ON bs.user_id = rp.user_id AND bs.book_id = rp.book_id
-     JOIN books b ON b.id = rp.book_id AND b.deleted_at IS NULL
-     LEFT JOIN authors a ON a.id = b.author_id
-     WHERE rp.user_id = ${userId} AND rp.ordinal IS NOT NULL AND (
+     FROM reading_plan rp
+     JOIN book_status bs ON bs.user_id = rp.user_id AND bs.book_id = rp.book_id
+     JOIN books b ON b.id = rp.book_id
+     LEFT JOIN authors a ON a.id = b.author_id
+     WHERE rp.user_id = ${userId} AND rp.ordinal IS NOT NULL AND (
```

### U3-close-order

`src/db/queries.ts`

```diff
- ORDER BY kind, rp.ordinal`;
+ ORDER BY kind, b.id`;
```

### U3-days-guessed-finish

`src/db/queries.ts`

```diff
- CASE WHEN lr.started_on_precision = 'exact' AND lr.finished_on_precision = 'exact'
-                 THEN lr.finished_on - lr.started_on END AS days_taken,
-            CASE WHEN st.status = 'dnf'
+ CASE WHEN lr.started_on_precision = 'exact'
+                 THEN lr.finished_on - lr.started_on END AS days_taken,
+            CASE WHEN st.status = 'dnf'
```

### U3-deck-deleted

`src/db/writes.ts` (*Moved on*)

```diff
- const [next] = await tx.select({ id: books.id, title: books.title }).from(books)
-       .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
-       .where(and(
-         eq(LEVEL[kind], id), isNull(books.deletedAt),
+ const [next] = await tx.select({ id: books.id, title: books.title }).from(books)
+       .leftJoin(bookStatus, and(eq(bookStatus.bookId, books.id), eq(bookStatus.userId, userId)))
+       .where(and(
+         eq(LEVEL[kind], id),
```

### U3-deck-sub-order

`src/db/writes.ts`

```diff
- { kind: "subseries", position: books.subseriesPosition },
+ { kind: "subseries", position: books.title },
```

### U3-done-deleted

`src/db/queries.ts`

```diff
-     JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
-     LEFT JOIN authors a     ON a.id = b.author_id
-     LEFT JOIN book_series s ON s.id = b.series_id
-     LEFT JOIN book_universes u ON u.id = b.universe_id
-     -- A Read book's latest read
+     JOIN books b ON b.id = st.book_id
+     LEFT JOIN authors a     ON a.id = b.author_id
+     LEFT JOIN book_series s ON s.id = b.series_id
+     LEFT JOIN book_universes u ON u.id = b.universe_id
+     -- A Read book's latest read
```

### U3-genres-order

`src/db/queries.ts`

```diff
- .sort((x, y) => y.books - x.books || x.genre.localeCompare(y.genre)),
-     pace:
+ .sort((x, y) => x.genre.localeCompare(y.genre)),
+     pace:
```

### U3-inflight-deleted

`src/db/queries.ts`

```diff
- JOIN books b ON b.id = st.book_id AND b.deleted_at IS NULL
-     LEFT JOIN book_position bp
+ JOIN books b ON b.id = st.book_id
+     LEFT JOIN book_position bp
```

### U3-pace-in-hand

`etl/views.sql`

```diff
- COALESCE(SUM(w.words) FILTER (WHERE w.status <> 'read'), 0)::int  AS left_words
+ COALESCE(SUM(w.words) FILTER (WHERE w.status = 'to_read'), 0)::int  AS left_words
```

### U3-parked-title

`src/db/queries.ts`

```diff
- ORDER BY st.parked_on, b.title, b.id`
+ ORDER BY st.parked_on, b.id`
```

### U3-plan-page-carry

`src/app/books/plan/page.tsx`

```diff
- const carried = await carryOnRender(userId, day, carrySkipped(params.carry));
+ const carried = null as Awaited<ReturnType<typeof carryOnRender>>;
```

### U3-rest-order-get

`src/db/queries.ts`

```diff
- o.past AND o.status = 'to_read'
-     ORDER BY o.ordinal`;
+ o.past AND o.status = 'to_read'
+     ORDER BY o.book_id`;
```

### U3-rest-order-move

`src/db/writes.ts`

```diff
- AND NOT (p.reread AND ${to === "on_deck"}::boolean)
-       ORDER BY r.ordinal`);
+ AND NOT (p.reread AND ${to === "on_deck"}::boolean)
+       ORDER BY r.book_id`);
```

### U3-started-words

`etl/views.sql`

```diff
-        COALESCE(b.word_count, CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END),
-        COALESCE(CASE WHEN b.word_count IS NOT NULL THEN b.word_count_source = 'estimated' ELSE b.page_count >= 50 END, false),
-        n.status IS NOT DISTINCT FROM 'unlisted',
+        b.page_count,
+        false,
+        n.status IS NOT DISTINCT FROM 'unlisted',
```

### U4-catalog-year

`src/db/queries.ts`

```diff
-           AND (${year}::int IS NULL OR i.label ~ (' [(]' || ${year}::int || '[)] #[^#]+$'))
```

### U4-get-order

`src/db/queries.ts`

```diff
- ORDER BY ri.sequence`,
-   ]);
+ ORDER BY ri.id`,
+   ]);
```

### U4-match-removed

`src/db/queries.ts`

```diff
- LEFT JOIN run_issues ri ON ri.issue_id = i.id AND ri.deleted_at IS NULL
-     LEFT JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
-     WHERE i.deleted_at IS NULL AND lower
+ LEFT JOIN run_issues ri ON ri.issue_id = i.id
+     LEFT JOIN runs r ON r.id = ri.run_id AND r.deleted_at IS NULL AND NOT r.placeholder
+     WHERE i.deleted_at IS NULL AND lower
```

### U4-max-suggestions

`src/lib/bulk-parse.ts`

```diff
- MAX_SUGGESTIONS = 5;
+ MAX_SUGGESTIONS = 50;
```

### U4-metron-401

`src/app/api/metron/search/route.ts`

```diff
-   if (!(await apiUserId())) return unauthorized();
```

### U4-metron-404

`src/lib/metron.ts`

```diff
- res.status === 404 ?
+ res.status === 410 ?
```

### U4-metron-auth

`src/lib/metron.ts`

```diff
- `Bearer ${token}`
+ `Token ${token}`
```

### U4-metron-rank

`src/lib/issue-search.ts`

```diff
- rank(a.r) - rank(b.r)
-       || (
+ (
```

### U4-metron-year

`src/lib/metron.ts`

```diff
-     if (year !== null) p.set("series_year_began", String(year));
```

### U4-onend-fail

`src/components/Undo.tsx`

```diff
-     ended(replaced);
-     present({ id: ++ids.current, label, until
+     present({ id: ++ids.current, label, until
```

### U4-onend-notify

`src/components/Undo.tsx`

```diff
-     ended(replaced);
-     present({ id: ++ids.current, label, detail
+     present({ id: ++ids.current, label, detail
```

### U4-queue-restore-again

`src/db/writes.ts`

```diff
- return back === "queued" ? moveQueued(userId, runId, ordinal) : back;
+ return back === "queued" ? ordinal : back;
```

### U4-rule-order

`src/lib/bulk-parse.ts`

```diff
-         Number(a.runId === null) - Number(b.runId === null) ||
-         Number(a.issueFrom === null && a.issueTo === null) -
-           Number(b.issueFrom === null && b.issueTo === null),
+         Number(a.issueFrom === null && a.issueTo === null) -
+           Number(b.issueFrom === null && b.issueTo === null) ||
+         Number(a.runId === null) - Number(b.runId === null),
```

### U4-scroll-press

`src/components/IssueRow.tsx`

```diff
- e.clientY - press.current.y) > 10) endPress
+ e.clientY - press.current.y) > 10000) endPress
```

`src/components/IssueRow.tsx`

```diff
-             onPointerCancel={endPress}
```

### U4-search-removed

`src/db/queries.ts`

```diff
- LEFT JOIN run_issues ri ON ri.issue_id = h.id AND ri.deleted_at IS NULL
+ LEFT JOIN run_issues ri ON ri.issue_id = h.id
```

### U4-soft-ready

`etl/views.sql`

```diff
-       THEN 'ready_hard'
-     ELSE 'ready_all'
-   END                                                           AS readiness
+       THEN 'ready_all'
+     ELSE 'ready_all'
+   END                                                           AS readiness
```

### U6-cs-owned-wanted

`src/db/calibre-sync.ts`

```diff
- WHERE c.book_id = b.id AND c.state = 'own'), '{}') AS owned
+ WHERE c.book_id = b.id), '{}') AS owned
```

### U6-cs-start-after

`src/db/calibre-sync.ts`

```diff
-             if (!(e instanceof StartAfterFinish)) throw e;
+             throw e;
```

### U8-artist-update

`src/db/music-catalog.ts`

```diff
- .onConflictDoUpdate({ target: artists.mbid, set: fields })
+ .onConflictDoUpdate({ target: artists.mbid, set: { mbid: artist.mbid } })
```

### U8-follow-list-order

`src/db/music-writes.ts`

```diff
- ORDER BY al.first_release_date, al.title, al.id`
+ ORDER BY al.id`
```

### U8-followed-deleted

`src/db/music-writes.ts`

```diff
- .where(and(inArray(artists.mbid, mbids), isNull(artists.deletedAt)));
+ .where(inArray(artists.mbid, mbids));
```

### U8-last-run-order

`src/db/queries.ts`

```diff
- ORDER BY p.completed_at DESC, r.id LIMIT 1
+ ORDER BY p.completed_at ASC, r.id LIMIT 1
```

### U8-lucene

`src/lib/musicbrainz.ts`

```diff
- encodeURIComponent(lucene(query))
+ encodeURIComponent(query)
```

### U8-note-too-long

`src/lib/inbox.ts`

```diff
- return s && s.length <= MAX_NOTE ? s : undefined;
+ return s ? s : undefined;
```

### U8-rank-deleted

`src/db/writes.ts`

```diff
- .innerJoin(books, and(eq(books.id, readEvents.bookId), isNull(books.deletedAt)))
-     .where(and(eq(readEvents.userId, userId), isNotNull(readEvents.yearRank),
+ .innerJoin(books, eq(books.id, readEvents.bookId))
+     .where(and(eq(readEvents.userId, userId), isNotNull(readEvents.yearRank),
```

### U8-tracks-removed-album

`src/db/music-writes.ts`

```diff
- .where(and(eq(albums.id, albumId), isNull(albums.deletedAt)));
+ .where(eq(albums.id, albumId));
```

### U8-tracks-update

`src/db/music-catalog.ts`

```diff
- .onConflictDoUpdate({
-       target: [albumTracks.albumId, albumTracks.position],
-       set: { recordingMbid: sql`excluded.recording_mbid`, title: sql`excluded.title`, lengthMs: sql`excluded.length_ms` },
-     });
+ .onConflictDoNothing();
```

### N1-add-undo-planned

`src/db/writes.ts`

```diff
- shelved.length + planned.length + copied.length
+ shelved.length + copied.length
```

### P4-sugg-release-today

`etl/views.sql`

```diff
-     AND r.release_date > to_char(p_today, 'YYYY-MM-DD')
+     AND r.release_date >= to_char(p_today, 'YYYY-MM-DD')
```

### P4-sugg-fav-deleted

`etl/views.sql`

```diff
-   FROM read_events r JOIN books fb ON fb.id = r.book_id AND fb.deleted_at IS NULL
+   FROM read_events r JOIN books fb ON fb.id = r.book_id
```

### P4-sugg-togo-deleted

`etl/views.sql`

```diff
-           WHERE e.series_id = n.series_id AND e.deleted_at IS NULL AND e.series_position < n.series_position
+           WHERE e.series_id = n.series_id AND e.series_position < n.series_position
```

### P4-sugg-ondeck-status

`etl/views.sql`

```diff
-   WHERE l.level = 'on_deck' AND b.status = CASE WHEN l.reread THEN 'read' ELSE 'to_read' END
+   WHERE l.level = 'on_deck'
```

### P5-settings-401

`src/app/api/settings/route.ts`

```diff
- if (!userId) return unauthorized();
```

### P6-unlisted-genres

`src/db/queries.ts`

```diff
- WHERE l.depth = 1 AND (st.status IS NULL OR st.status NOT IN ('unlisted', 'parked'))
+ WHERE l.depth = 1
```

### P7-shelf-undo-followed

`src/db/title-shelf-writes.ts`

```diff
-     if (created && (rest.length > 0 || shelf.description !== null || !(await unfollowed(tx, shelfId)))) return false;
+     if (created && (rest.length > 0 || shelf.description !== null)) return false;
```

### P8-watch-future

`src/db/watch-writes.ts`

```diff
- if (watchedOn && isFuture(watchedOn, now)) throw new RefusedWatch("a watch day can't be after today");
```

### P9-name-undo-changed

`src/db/writes.ts`

```diff
-     if (is.title !== now.title || is.authorId !== now.authorId || is.titleByHand !== now.titleByHand || is.authorByHand !== now.authorByHand) {
+     if (is.title !== now.title) {
```

### P9-name-undo-taken

`src/db/writes.ts`

```diff
-     if (had && (await nameTaken(tx, change.bookId, prior.title, had.name))) return false;
+     if (had && (await nameTaken(tx, change.bookId, prior.title, had.name))) void had;
```

### P15-login-next

`src/app/api/login/route.ts` (*Moved on*)

```diff
- next.startsWith("/") ? next : "/"
+ next
```

### P15-login-httponly

`src/app/api/login/route.ts`

```diff
- httpOnly: true, secure: true,
+ httpOnly: false, secure: false,
```

### P23-redate-undo-start

`src/db/writes.ts`

```diff
-       if (row.startedOn !== after.startedOn || row.startPrecision !== after.startPrecision) return false;
+
```

### P24-shelf-desc-undo

`src/db/writes.ts`

```diff
-     if (shelf.description !== change.description) return false;
+
```

## P3

### E2-pace-text

`src/lib/plan-rail.ts`

```diff
- about ${kWords(Math.max(0, pace.fits))} fits by
+ about ${kWords(pace.left)} fits by
```

### E2-universe-page-nav

`src/components/nav/items.ts`

```diff
- currentOn: /^\/books\/universes$/,
+ currentOn: /^\/books\/universes/,
```

### E3-pager-touch

`src/components/useShelfPager.ts`

```diff
- setPager(fine && contained && el
+ setPager(contained && el
```

### E3-rate-retry-once

`src/components/WatchSearch.tsx` (*Moved on*)

```diff
-       if (retried.current) return;
```

### E3-seasons-fail-writes

`src/db/watch-seasons.ts`

```diff
-         failed.push({ titleId: t.id, reason: a.reason });
+         await db.update(titles).set({ fetchedAt: new Date() }).where(eq(titles.id, t.id));
+         failed.push({ titleId: t.id, reason: a.reason });
```

### U4-next-ms

`src/components/MarkButton.tsx`

```diff
- NEXT_MS = 1300
+ NEXT_MS = 5000
```

### U4-queue-lock

`src/db/writes.ts`

```diff
-     await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`ledger:queue:${userId}`}))`);
```

### U8-emeter-colour

`src/app/globals.css`

```diff
- .prog-item .emeter i{display:block;height:100%;border-radius:var(--r-full);background:var(--ready)}
+ .prog-item .emeter i{display:block;height:100%;border-radius:var(--r-full);background:var(--ink)}
```

### P3-draft-over-empty

`src/lib/plan-draft.ts`

```diff
- sheet.left < 0 && sheet.picks.length > 0 ?
+ sheet.left < 0 ?
```

### P4-sugg-page-floor

`etl/views.sql`

```diff
-                   CASE WHEN b.page_count >= 50 THEN b.page_count * COALESCE(rs.words_per_page, 275) END) AS words
+                   CASE WHEN b.page_count >= 1 THEN b.page_count * COALESCE(rs.words_per_page, 275) END) AS words
```

### P9-pos-undo-status

`src/db/writes.ts`

```diff
-     if (!row || !IN_PROGRESS.includes(row.status) || row.percent !== percent) return false;
+     if (!row || row.percent !== percent) return false;
```

### P13-seasons-gone

`src/db/watch-seasons.ts`

```diff
-       .where(and(eq(titles.id, id), isNull(titles.deletedAt))).for("update");
+       .where(eq(titles.id, id)).for("update");
```

### P17-parse-long

`src/lib/book-parse.ts`

```diff
- [title, author, series].some
+ [title].some
```

### P18-mig-new-nodown

`scripts/lib/migrations.mjs`

```diff
- : ", NO down file");
+ : ", down file present");
```

### P25-finish-order

`src/lib/finish-series.ts`

```diff
- p <= places[i - 1]
+ p < places[i - 1]
```

### P30-issue-this-run

`src/db/queries.ts`

```diff
-       ORDER BY (ri.run_id = ${runId}) DESC, r.title, ri.run_id
+       ORDER BY r.title, ri.run_id
```
