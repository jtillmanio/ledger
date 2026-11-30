# Books screens: server time against development

Task 0.14f (TASK-150; owner intake 2026-11-24, *some db calls seem to take a second*). 0.14c measures what a page
costs the browser on the preview; this file times the server's side of every books screen against the
**development** database, cold and warm, and names a cause for each screen over 500 ms warm.

**How it is measured.** `npm run perf:server` (`scripts/perf/server-timing.mjs`) starts `next dev` with the app's
dev-only query log on (`LEDGER_QUERY_LOG`, `src/lib/query-log.ts`: each query's send and settle time, never in
production), signs in, and loads every books route in `scripts/perf/routes.mjs` once to compile it. Then, per route,
it waits past Neon's five-minute suspend, loads the route cold, and loads it warm three times, keeping the median. A
load's queries are grouped into waves by the query budget's rule (a wave starts when nothing is in flight,
`test/query-budget.test.ts`). The script never connects to a database itself and refuses an env file with
`LEDGER_LIVE=true`; production is never timed.

**Reading it.** *Response* is the whole request as the script saw it, so it includes `next dev`'s rendering, which is
slower than a production build's; *DB* is the time the page spent waiting on queries. A page's query count here can
be above its budget in `test/query-budget.test.ts`: the budget counts the page function, this counts the whole
request (the layout's reads too). A cold load assumes nothing else touched the development database during the wait.
A route whose path is the owner's data (a shelf, a series, an author, a universe, a book) takes the first matching
link on the page that lists it, as the preview's measurement does.

## Causes

**Warm, one route is over 500 ms: the Library (`/books/list`), and its cause is rendering, not the database.**
Warm, it took 4399 ms (first run) and 2733 ms (second), of which the database was 90 and 92 ms: four queries in one
wave, the slowest under 100 ms, so there is no query to `EXPLAIN` and no wave to merge. The page draws its first 500
books (`libraryBooks`, `LIMIT 500`): 1.29 MB of HTML from `next dev`. The same page from a production build
(`next build`, `next start`, the same database, three loads by hand on 2026-11-30) answered in 145–156 ms with
1.09 MB, and a filtered Library (`?status=reading`, 73 KB) in 144 ms under `next dev`: the time is the development
renderer drawing 500 rows. What that page weighs in the browser is 0.14c's (the `library` budget in
`scripts/perf/budget.json`). No fix is made here.

**Cold, every route waits about a second for the database to wake.** After six minutes idle, the first load's
queries took 707–1217 ms in all (second run: 806–929 ms), against 13–90 ms warm, whatever the route: the same
cost on a one-query page (Add, 707 ms) as on the dashboard's fifteen queries (874 ms), so it is the compute
starting, not any query. One wake took longer: the universe page's first-run cold load spent 7737 ms on two queries,
and the same load in the second run took 806 ms. This is the *some db calls seem to take a second* of the intake:
the first screen after a quiet spell. Whether production should suspend is a Neon setting, so it went to the owner
(Follow-ups).

**Not measured: a shelf's page (`/books/shelves/[id]`).** The development database has no shelf (`/books/shelves`
draws *No shelves*), and the app has no way to delete one, so making one to time would leave development changed.
Its budget is two queries in one wave (`test/query-budget.test.ts`), the same reads as Shelves (14 ms warm).

**Fixes made here: none.** No route's warm time is a query or a wave, so there is no one-query fix and no fixed route
for a second run to show under 500 ms. The second run below rechecks the two outliers: the Library (still rendering)
and the universe's slow wake (not repeated).

## Run: first run (2026-11-30)

Development database through `next dev` (port 3150); 6 min idle before each cold load; warm is the median of 3 loads. Times in ms. *Response* is the whole request as the script saw it (dev rendering included); *DB* is the summed query waves; *Waves* lists each as queries and ms. *Over* marks a route whose warm response is over 500 ms.

| Route | Path | Cold response | Cold DB | Cold waves | Warm response | Warm DB | Warm waves | Over |
|---|---|---|---|---|---|---|---|---|
| books | `/books` | 1004 | 874 | 15q 874 | 179 | 68 | 15q 68 |  |
| library | `/books/list` | 6641 | 2546 | 4q 2546 | 4399 | 90 | 4q 90 | **over** |
| plan | `/books/plan` | 1020 | 879 | 6q 879 | 126 | 34 | 6q 34 |  |
| books-status | `/books/status` | 886 | 788 | 6q 788 | 106 | 38 | 6q 38 |  |
| releases | `/books/releases` | 1305 | 1217 | 2q 1217 | 79 | 13 | 2q 13 |  |
| shelves | `/books/shelves` | 1315 | 1200 | 2q 1200 | 85 | 14 | 2q 14 |  |
| shelf | `/books/shelves/[id]` | no link matching a[href^="/books/shelves/"] on /books/shelves, so no /books/shelves/[id] to measure |  |  | no link matching a[href^="/books/shelves/"] on /books/shelves, so no /books/shelves/[id] to measure |  |  |  |
| universes | `/books/universes` | 969 | 853 | 3q 853 | 128 | 36 | 3q 36 |  |
| series | `/books/series` | 1196 | 974 | 3q 974 | 242 | 32 | 3q 32 |  |
| series-page | `/books/series/a-court-of-thorns-and-roses` | 1011 | 840 | 2q 840 | 154 | 19 | 2q 19 |  |
| author | `/books/authors/sarah-j-maas` | 996 | 814 | 2q 814 | 178 | 16 | 2q 16 |  |
| universe | `/books/universes/american-gods` | 7870 | 7737 | 2q 7737 | 130 | 17 | 2q 17 |  |
| books-add | `/books/add` | 792 | 707 | 1q 707 | 86 | 17 | 1q 17 |  |
| top | `/books/top` | 877 | 784 | 3q 784 | 101 | 17 | 3q 17 |  |
| book | `/book/a-court-of-thorns-and-roses-sarah-j-maas` | 971 | 843 | 3q 843 | 105 | 38 | 3q 38 |  |

## Run: second run (recheck: universe cold, Library warm) (2026-11-30)

Development database through `next dev` (port 3150); 6 min idle before each cold load; warm is the median of 3 loads. Times in ms. *Response* is the whole request as the script saw it (dev rendering included); *DB* is the summed query waves; *Waves* lists each as queries and ms. *Over* marks a route whose warm response is over 500 ms.

| Route | Path | Cold response | Cold DB | Cold waves | Warm response | Warm DB | Warm waves | Over |
|---|---|---|---|---|---|---|---|---|
| books | `/books` | 1095 | 869 | 15q 869 | 154 | 71 | 15q 71 |  |
| library | `/books/list` | 3699 | 929 | 4q 929 | 2733 | 92 | 4q 92 | **over** |
| universe | `/books/universes/american-gods` | 970 | 806 | 2q 806 | 116 | 17 | 2q 17 |  |
