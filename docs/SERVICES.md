# Outside services, accounts and tokens

Every service outside this repo that the Ledger depends on: what it does, which
account it lives under, which keys it needs, and **where each key is stored**.
Why a source was chosen over its alternatives is in
[02-architecture.md](02-architecture.md) § 10; how to set each one up the first
time is in [START-HERE.md](START-HERE.md) (step numbers below).

**No values in this file, ever.** The repo is public. This file says *where* a
value lives; the value itself lives in that store and in your password manager.
Keep one entry per row of the [token table](#every-token-and-where-it-lives) in
the password manager, named the same, so the two lists can be compared.

Checked against the repo on 2026-10-28 (`gh secret list`, `gh variable list`,
`.env.example`, the workflows and the ETL scripts). Vercel's environment
variables were not checked from here: compare them by hand with
[§ Vercel](#vercel).

## At a glance

| Service | What it does for the Ledger | Account | Keys | Plan | Status |
|---|---|---|---|---|---|
| [GitHub](#github) | Code, CI, Release, the backup runner, Dependabot | `jtillmanio` | `gh` CLI login; the Actions secrets | Free | In use |
| [Neon](#neon) | Postgres: production, development, test, one branch per PR preview | Neon project `ledger` | Connection strings; `NEON_API_KEY` | Free (10 branches; suspends after 5 idle minutes) | In use |
| [Vercel](#vercel) | Hosting, a preview per PR | Team `justin-tillman`, project `ledger` | `VERCEL_TOKEN`; `VERCEL_AUTOMATION_BYPASS_SECRET` | Hobby (non-commercial) | In use |
| [Cloudflare R2](#cloudflare-r2) | Nightly database dumps | Cloudflare account, bucket `ledger-backups` | `R2_BACKUPS_ACCESS_KEY_ID` + `R2_BACKUPS_SECRET_ACCESS_KEY` | Free tier (10 GB; 90 dumps of ~1 MB) | In use |
| [Anthropic](#anthropic-claude) | Claude Code locally; Claude's PR review and `@claude` in Actions; the design canvas and design system (claude.ai artifacts) | Your Claude subscription | `CLAUDE_CODE_OAUTH_TOKEN` | Subscription | In use |
| [Metron](#metron) | Comics metadata backfill; *Add issues* search | metron.cloud account | `METRON_USERNAME` + `METRON_PASSWORD` (or `METRON_API_TOKEN`) | Free: 20 a minute, 5,000 a day | In use |
| [Hardcover](#hardcover) | Book metadata, replacing Open Library (D-94) | hardcover.app account | `HARDCOVER_API_TOKEN` | Free: 60 a minute, 5,000 a day | In use (ETL, 1.14b; *Add books* search, 1.4f) |
| [Open Library](#open-library) | The older book covers, as image URLs; *Add books* and the ETL ask Hardcover (D-94) | None | None | Free | Retired as an API (6.19); its covers still load |
| [Marvel Fandom wiki](#marvel-fandom-wiki) | Story titles Metron lacks; a few issue covers | None | None | Free | In use (ETL; covers in the app) |
| [wsrv.nl](#wsrvnl) | Small copies of the covers, at twice each box's width (4.3b, D-192) | None | None | Free | In use (the app's cover images) |
| [Calibre](#calibre) | Word counts, series, read dates from your ebook library | None: a local app | `CALIBRE_LIBRARY` (a folder path, not a secret); the sync's `CALIBRE_SYNC_URL`, `CALIBRE_SERVER_URL`, `CALIBREDB`, `CALIBRE_SYNC_READS` | Free | In use (ETL; the sync, 4.4) |
| [Google Sheets](#google-sheets) | `Comics.xlsx`, the comics record until 1.28. `Books.xlsx` is history since the books cutover (1.26, 2026-12-02) | Your Google account | None: exported by hand | Free | Comics only, until 1.28 |
| [TMDB](#tmdb) | Films and TV (Phase 8): Watch search, titles, seasons, credits | themoviedb.org account | `TMDB_API_KEY` | Free, non-commercial; credit TMDB on screen | In use (8.1, 8.2) |
| [MusicBrainz](#musicbrainz) | Music (Phase 9): artist search, discographies, tracklists; covers from the Cover Art Archive | None | `MUSICBRAINZ_CONTACT` (a contact for the User-Agent, not a secret) | Free: one request a second, a real User-Agent | In use (9.1, 9.2) |

Comic Vine, Google Books and the Marvel API appear in architecture § 10 as
alternatives. Nothing calls them, and they need no account.

## Every token and where it lives

There are six places a value can live. A key that appears in two of them has
to be changed in both.

| Store | What it is | How to see what's there |
|---|---|---|
| **`.env`** | Your machine, the **development** database (never production) | Open it; `.env.example` names every key |
| **`.env.live`** | Your machine, production's connection string only. Read only by `-EnvFile .env.live` | Open it yourself; Claude never reads it |
| **`.ui-passcode`** | Your machine, `.env`'s `APP_PASSCODE` line and nothing else, so Claude's ui-verifier can sign in to `npm run dev` without reading `.env`. Gitignored; you make it. START-HERE Step 14 can put production's passcode in `.env`: decide then whether to copy it here | Open it |
| **GitHub Actions** | Repo → Settings → Secrets and variables → Actions | `gh secret list`, `gh variable list` (names only) |
| **Vercel** | Project → Settings → Environment Variables, per scope (Production, Preview, Development) | The dashboard |
| **Neon ↔ Vercel integration** | Writes each preview's `DATABASE_URL` itself | Neon console → Integrations |

| Key | What it's for | `.env` | `.env.live` | GitHub | Vercel | Where it comes from |
|---|---|---|---|---|---|---|
| `DATABASE_URL` | The database the app or script talks to | Dev branch | Production | Secret (production) | Production + Development (production); Preview comes from the Neon integration | Neon → project → Connection details, pooled |
| `TEST_DATABASE_URL` | The only database tests may truncate | Test branch or local `*_test` | — | — (CI uses its own throwaway Postgres) | — | Neon test branch, or local Postgres |
| `OWNER_ID`, `OWNER_NAME` | Who you are (not secret) | ✓ | ✓ | — | All scopes | You choose |
| `APP_PASSCODE` | The passcode at sign-in | ✓ (and `.ui-passcode`) | — | Secret: the **Preview** passcode, for Lighthouse | Two values: your real one in Production, a second one in Preview + Development | You choose. Never put the Production one in GitHub |
| `SESSION_SECRET` | Signs the session cookie | ✓ | — | Secret (unused, see [Loose ends](#loose-ends)) | A different value in each scope | `openssl rand -base64 32` |
| `LEDGER_LIVE` | `true` makes `load` and `rebuild` refuse | `false` | `false` until cutover, then `true` | Variable, same rule | — | You set it (Step 14) |
| `LEDGER_COMICS_LIVE` | `true` makes `load:comics` refuse (1.29); `LEDGER_LIVE` doesn't | `false` | `false` until the comics cutover, then `true` | — (Release doesn't read it) | — | You set it (Step 14b) |
| `LEDGER_LIVE_DB_HOST` | Production's host, so a preview refuses to build against it (not secret) | — | — | — | Preview only | The host part of production's `DATABASE_URL` |
| `NEON_API_KEY` | Release's snapshots; deleting PR branches; `npm run db:refresh` (development from production) | ✓ (optional, for `db:refresh`) | — | Secret | — | Neon → Account settings → API keys (`ledger-release`) |
| `NEON_PROJECT_ID` | Which Neon project (not secret) | ✓ (optional, for `db:refresh`) | — | Variable | — | Neon → project → Settings → General |
| `VERCEL_TOKEN` | Release asks for a build and promotes it; `preview.yml` asks for a PR's preview | — | — | Secret | — | Vercel → Account Settings → Tokens (`ledger-release`, team-scoped) |
| `VERCEL_SCOPE` | The Vercel team name (not secret) | — | — | Variable: `justin-tillman` | — | Your `vercel.com/<team>/ledger` URL |
| `VERCEL_AUTOMATION_BYPASS_SECRET` | Gets automation past Vercel's login wall | ✓ (for `scripts/perf`, `scripts/release.mjs` run locally, and `npm run calibre:sync` against production) | — | Secret | — | Vercel → project → Deployment Protection → Protection Bypass for Automation |
| `PRODUCTION_URL` | Where Release and the backup ask `/api/health` (not secret) | — | — | Variable | — | Vercel project → Domains |
| `R2_BACKUPS_ACCESS_KEY_ID`, `R2_BACKUPS_SECRET_ACCESS_KEY` | Write the backup bucket, and only it | — | — | Secrets | — | Cloudflare → R2 → Manage API tokens (Object Read & Write, `ledger-backups` only) |
| `R2_ACCOUNT_ID`, `R2_BUCKET` | Which Cloudflare account and bucket (not secret) | — | — | Variables | — | Cloudflare → R2 overview |
| `CLAUDE_CODE_OAUTH_TOKEN` | Claude's PR review and `@claude` workflows | — | — | Secret | — | `/install-github-app` in Claude Code, or `claude setup-token` |
| `MERGE_APP_ID`, `MERGE_APP_KEY` | The GitHub App the merge gate merges with and `lane-issues.yml` opens issues with (D-287): its Client ID (not secret) and its private key | — | — | Variable; Secret | — | GitHub → Settings → Developer settings → GitHub Apps |
| `AUTO_MERGE` | The merge gate's switch: `off`, `report` or `on` (not secret). Only you change it | — | — | Variable | — | You set it ([AUTO-MERGE.md](AUTO-MERGE.md)) |
| `UPKEEP` | Upkeep's own switch: `on` runs the weekly check (`upkeep.yml`), and lets Dependabot's small updates merge themselves and lanes run the cleanup and docs jobs, while `AUTO_MERGE` is `on` too (not secret). Only you change it | — | — | Variable | — | You set it ([UPKEEP.md](UPKEEP.md)) |
| `LIGHTHOUSE_MODE`, `LIGHTHOUSE_MONTHLY_CAP` | Whether Lighthouse runs by itself (`on`; unset is off), and how many automatic runs a month measure (100 when unset; D-158; not secret) | — | — | Variables, both may be unset | — | You set them ([GIT-PR.md](GIT-PR.md)) |
| `METRON_USERNAME`, `METRON_PASSWORD` (or `METRON_API_TOKEN`) | Metron backfill; *Add issues* search | ✓ | — | — | Production (and Preview, to search on a preview) | Your metron.cloud login |
| `HARDCOVER_API_TOKEN` | Hardcover lookups (1.14b: `enrich:books`, `calibre`'s series check); *Add books* search (1.4f); the in-app backfill (4.2) | ✓ | — | — | Production (and Preview, to search on a preview) | hardcover.app → your account → the API page |
| `CALIBRE_LIBRARY` | The Calibre library folder (not secret) | ✓ | — | — | — | The folder holding `metadata.db` |
| `CALIBRE_SYNC_URL` | The app `npm run calibre:sync` signs in to (4.4; not secret) | ✓ (empty: `http://localhost:3000`) | — | — | — | The app's URL: local dev, a preview or production |
| `CALIBRE_SERVER_URL` | Calibre's content server on your PC, which the sync writes through while it answers (not secret) | ✓ (empty: `http://localhost:8080`) | — | — | — | Calibre → Preferences → Sharing over the net |
| `CALIBREDB` | Where `calibredb` is (not secret) | ✓ (empty: on PATH, else `C:\Program Files\Calibre2`) | — | — | — | Calibre's install folder |
| `CALIBRE_SYNC_READS` | `true` lets the sync write the Ledger's reads into Calibre | `false` | — | — | — | You set it at the books cutover (1.26) |
| `TMDB_API_KEY` | TMDB for Watch (8.1: `src/lib/tmdb.ts`; search and add, 8.2) | ✓ | — | — | Production (and Preview, to search on a preview) | themoviedb.org → Settings → API (the API key, or the API Read Access Token) |
| `MUSICBRAINZ_CONTACT` | The contact MusicBrainz's User-Agent must carry (9.1: `src/lib/musicbrainz.ts`; not secret, but the repo is public, so it lives here and not in code) | ✓ | — | — | Production (and Preview, to search on a preview) | You choose: an email address or a URL MusicBrainz can reach you at |

## GitHub

- **Account:** `jtillmanio`; the repo is `jtillmanio/ledger` (public, 2026-10-23).
- **On your machine:** the `gh` CLI's login (`gh auth status`). Claude Code uses
  it to push and open PRs.
- **In Actions:** the secrets and variables in the token table. Workflows:
  `ci.yml` (no secrets), `lighthouse.yml`, `release.yml`, `backup.yml`,
  `neon-preview-cleanup.yml`, `preview.yml`,
  `claude.yml`, `claude-pr-review.yml`, `merge-gate.yml`,
  `lane-issues.yml`, `upkeep.yml` (no secrets).
- **The merge app:** a GitHub App on your account, installed on this repo only,
  that merges the PRs the gate lets through and opens the lanes' issues, so
  that GitHub notifies you. To stop it, set `AUTO_MERGE` to `off`; to cut it
  off, uninstall the App.
- **Dependabot** opens dependency PRs, and the merge gate merges the small ones
  while `UPKEEP` is `on` ([AUTO-MERGE.md](AUTO-MERGE.md) § Dependency updates).
  It runs without the repo's secrets; its previews' Neon branches are swept
  daily like any other PR's.
- **If it lapses:** a `gh` login expires rarely; `gh auth login` again.

## Neon

- **Account:** your Neon login; one project (`NEON_PROJECT_ID`).
- **Branches:** `main` is production. Then development (`.env`), `test`
  (`TEST_DATABASE_URL`), one `preview/<git branch>` per open PR, and Release's
  snapshots. The free plan allows 10.
- **Keys:** each branch's connection string, and `NEON_API_KEY` (account-wide)
  for Release and `neon-preview-cleanup.yml`, and in `.env` for
  `npm run db:refresh`, which resets the development branch from production.
- **The Vercel integration** (Neon → Integrations → Vercel) creates each PR's
  branch and gives the preview its `DATABASE_URL`. Nothing to copy by hand.
- **If a password is reset:** Neon → Roles → reset. Then update every store
  holding that branch's string: for production, the GitHub `DATABASE_URL`
  secret, Vercel's Production `DATABASE_URL` and `.env.live`.
- **Setup:** START-HERE Steps 6, 10e (API key), 10f (integration); the test
  branch under *Test database*.

## Vercel

- **Account:** team `justin-tillman`, project `ledger`, Hobby plan.
- **Environment variables** to compare with the dashboard:

  | Key | Production | Preview | Development |
  |---|---|---|---|
  | `DATABASE_URL` | production | from the Neon integration | ✓ |
  | `OWNER_ID`, `OWNER_NAME` | ✓ | ✓ | ✓ |
  | `APP_PASSCODE` | your real passcode | second passcode | second passcode |
  | `SESSION_SECRET` | its own value | its own value | its own value |
  | `LEDGER_LIVE_DB_HOST` | — | ✓ | — |
  | `METRON_USERNAME`, `METRON_PASSWORD` | ✓ | optional | — |
  | `TMDB_API_KEY` | ✓ | optional | — |
  | `MUSICBRAINZ_CONTACT` | ✓ | optional | — |
  | `HARDCOVER_API_TOKEN` | ✓ | optional | — |

- **Two tokens, both in GitHub:** `VERCEL_TOKEN` (an account token, scoped to
  the team; Release uses it to build and promote, and `preview.yml` to ask for previews) and `VERCEL_AUTOMATION_BYPASS_SECRET`
  (the project's bypass for its own login wall; Release, Lighthouse and the
  backup use it, and `npm run calibre:sync` from your `.env` once it points at
  production).
- **If `VERCEL_TOKEN` lapses:** Release's *Plan* step fails with 401 or 403,
  and every PR's *Preview* check goes red.
  Make a new one (Step 10e.2) and replace the secret. Vercel asks for an expiry
  when you create a token; note it in the password manager.
- **Setup:** START-HERE Steps 10b, 10e, 10f.

## Cloudflare R2

- **Account:** your Cloudflare login; bucket `ledger-backups`.
- **Token:** one R2 API token, Object Read & Write on that bucket only. Cloudflare
  shows the secret once, at creation.
- **What uses it:** `backup.yml` only, nightly at 04:00 Eastern. It keeps the
  newest 90 dumps.
- **If it lapses:** the nightly backup goes red at the upload. Make a new token
  (Step 10d.2) and replace both `R2_BACKUPS_*` secrets.
- **Getting a dump back:** the Cloudflare dashboard → R2 → `ledger-backups`.
  START-HERE 10d, *Restoring by hand*.

## Anthropic (Claude)

- **Account:** your Claude subscription. Claude Code on your machine signs in
  with it directly.
- **In Actions:** `CLAUDE_CODE_OAUTH_TOKEN`, set 2026-10-08 by
  `/install-github-app`. `claude-pr-review.yml` reviews a PR when it opens
  ready or leaves draft, and again when the label `review:again` is added; it
  fails when no real review ran (D-278). `claude.yml` answers `@claude`
  in comments. Both skip, not fail, when the secret is missing.
- **If it lapses:** the review job fails on authentication. Run
  `claude setup-token` and replace the secret.
- **Design:** the [Ledger canvas](https://claude.ai/artifact/UYEoW99o3cm13kYGYWpHPH)
  (the drawings) and the
  [Ledger design system](https://claude.ai/artifact/2rUye3qEeu2arnmh85vFFj)
  (colours, fonts, rules), private claude.ai artifacts on the same account. No
  key: nothing in the repo calls them. They replace standalone Claude Design,
  which closes by 2026-12-14 ([04-design.md](04-design.md) § 1).

## Metron

- **Account:** metron.cloud, free.
- **Keys:** `METRON_USERNAME` + `METRON_PASSWORD` (HTTP Basic), what `.env` uses
  today. `METRON_API_TOKEN` wins if set.
- **What uses it:** `npm run enrich`, `enrich:details` and `enrich:refresh`
  (`etl/enrich_comics.py`, cached in `etl/.metron-cache.sqlite`), and *Add
  issues* search in the app (`src/lib/metron.ts`), which needs them in Vercel.
- **Limits:** 20 requests a minute, 5,000 a day. The ETL waits out a 429.
- **If you change the password:** update `.env` and Vercel.

## Hardcover

- **Account:** hardcover.app, free.
- **Key:** `HARDCOVER_API_TOKEN`, a personal token, server-side only (D-94),
  in `.env` (named in `.env.example`) and Vercel. Without it `enrich:books`
  runs only `--offline`, `calibre` checks series from the cache, and *Add
  books* searches your library alone and says *Hardcover isn't set up here*,
  and the backfill (`POST /api/books/backfill`) refuses with a 503.
  The browser suite's server gets a placeholder (`scripts/lib/e2e.mjs`), never
  the real one.
- **What uses it:** `npm run enrich:books` and `npm run calibre`'s series
  check (1.14b, `etl/enrich_books.py`, both cached in
  `etl/.hardcover-cache.sqlite`); and *Add books* search (1.4f,
  `src/lib/hardcover.ts`, cached in the `hardcover_cache` table), and the
  backfill of books with no Hardcover id (4.2, `src/db/backfill.ts`, the same
  client and cache), which need it in Vercel.
- **Limits and terms:** 60 requests a minute, bursts of 10, 5,000 a day. The
  data may not train a public or commercial model. The API is "heavily in
  flux", so expect changes.

## Open Library

- **Retired** (task 6.19, D-94). Hardcover replaced it: *Add books* since 1.4f
  and the ETL since 1.14b. 6.19 removed its client, the `open_library_cache`
  table and `books.open_library_id`. It had no account and no key, so nothing
  is stored anywhere to revoke. A leftover `etl/.openlibrary-cache.sqlite` on
  disk is read by nothing and may be deleted.
- **Its covers still load.** About 1,750 books keep the `covers.openlibrary.org`
  image URL 1.14 stored (extract of 2026-10-25). The app draws a small copy
  of each through [wsrv.nl](#wsrvnl), which fetches it from Open Library.

## Marvel Fandom wiki

- **No account, no key.** `npm run titles:fandom` (`etl/fandom_titles.py`) reads
  `marvel.fandom.com`'s MediaWiki API with a `User-Agent`, for story titles
  Metron lacks. Cached in `etl/.fandom-cache.json`.
- **A few issue covers** (34 in the 2026-10-25 extract) are
  `static.wikia.nocookie.net` URLs. That host refuses wsrv.nl, so the app asks
  Fandom's own resize for them (`…/revision/latest/scale-to-width-down/<width>`,
  `coverSrc` in `src/lib/covers.ts`, D-192).

## wsrv.nl

- **No account, no key.** A free, open-source image cache and resizer on
  Cloudflare's network ([wsrv.nl](https://wsrv.nl/docs/)). Every cover box in
  the app asks it for the stored cover URL at twice the box's CSS width, never
  enlarged, as webp (`coverSrc` in `src/lib/covers.ts`, task 4.3b, D-192). The
  stored URLs (Metron's, Hardcover's, Open Library's) don't change.
- **What it sees:** the cover URLs you look at and your IP address, with no
  referrer (`referrerPolicy="no-referrer"`). It states no usage limits or
  terms (read 2026-11-29). The browser caches a copy for a year.
- **If it is down or refuses:** every cover shows its placeholder (the
  initials or the issue number) in the same box; nothing else breaks. The
  stored URLs are untouched, so moving to another resizer (or to stored
  thumbnails on R2) is a change to `coverSrc` alone.

## Calibre

- **No account.** The desktop app and your library folder; `CALIBRE_LIBRARY` in
  `.env` names the folder holding `metadata.db`.
- **What uses it:** `npm run calibre` (`etl/calibre.py`) reads a temporary copy
  and never writes the library. It needs the **Count Pages** plugin's word-count
  column and the `#read_date` column.
- `npm run calibre:sync` (`etl/calibre_sync.py`, task 4.4) reads the same copy,
  sends it to the app (`CALIBRE_SYNC_URL`, signed in with `APP_PASSCODE`, past
  Vercel Authentication with `VERCEL_AUTOMATION_BYPASS_SECRET`), and
  writes the Ledger's read flag, date read, status and owned formats back with
  `calibredb` (`CALIBREDB`): through the content server (`CALIBRE_SERVER_URL`)
  while the Calibre window is open, else in the library folder. Nothing is
  exposed to the internet: the server is on localhost. The reads wait for
  `CALIBRE_SYNC_READS=true` (1.26).

## Google Sheets

- **Account:** your Google account, which owns the two Sheets.
- **No key.** Nothing calls Google: you export `Comics.xlsx` by hand into
  `etl/data/`, then run the comics-only load (START-HERE § Until Step 14b).
  `Books.xlsx` is history since the books cutover (1.26, 2026-12-02), and
  `Comics.xlsx` will be after 1.28.

## TMDB

- **Account:** themoviedb.org, free, non-commercial.
- **Key:** `TMDB_API_KEY`, server-side only, in `.env` (named in
  `.env.example`) and Vercel. Either TMDB credential works: the v3 API key
  (sent as `api_key`) or the v4 API Read Access Token (sent as a Bearer
  header). Without it the client answers `unconfigured` and asks nothing.
- **What uses it:** `src/lib/tmdb.ts` (8.1): `/search/multi`, `/movie/{id}`
  and `/tv/{id}` with credits, read on a submit, never on a page render, and
  written to `titles`, `seasons`, `people` and `title_credits`
  (`src/db/watch-catalog.ts`); `/configuration` once per server instance for
  the image base. No database cache (D-213). Search and add are at `/watch/add`
  (8.2).
- **Condition:** every `/watch` page credits TMDB, and JustWatch for where to
  watch (`src/components/TmdbCredit.tsx`).
- **If it lapses:** a revoked key answers 401, which the client reports as
  `failed`; make a new one on the same settings page.

## MusicBrainz

- **Account:** none. MusicBrainz's data is CC0, and the Cover Art Archive
  needs nothing either.
- **Key:** none, but MusicBrainz requires a real `User-Agent` with a contact:
  `MUSICBRAINZ_CONTACT`, in `.env` (named in `.env.example`) and Vercel, sent
  as `Ledger/1.0 ( <contact> )`. Without it the client answers `unconfigured`
  and asks nothing.
- **What uses it:** `src/lib/musicbrainz.ts` (9.1): `/artist?query=`,
  `/artist/{mbid}`, `/release-group?artist=` (paged), `/release?release-group=`
  (to pick the canonical release, the earliest official one) and
  `/release/{mbid}?inc=recordings`, read on a submit, never on a page render,
  and written to `artists`, `albums` and `album_tracks`
  (`src/db/music-catalog.ts`). Covers are the Cover Art Archive's
  release-group front image (`coverartarchive.org/release-group/<mbid>/front-500`),
  stored as a URL and never fetched by the server. Search and follow are at
  `/music` and `/music/add` (9.2).
- **Condition:** one request a second (D-75). Every answer is kept in
  `musicbrainz_cache` for 7 days, and the table's `pace` row spaces requests a
  second apart across every serverless instance (D-53's approach).
- **If it lapses:** a 503 means it is busy or the pace was passed: the client
  answers `rate_limited` and waits out its `Retry-After` before the next
  request.

## When something breaks

| Symptom | Likely key | Fix |
|---|---|---|
| Release: *Plan* or *Promote* 401 or 403 | `VERCEL_TOKEN` expired or wrong team | New token, START-HERE 10e.2 |
| Release, backup or Lighthouse reaches Vercel's login page | `VERCEL_AUTOMATION_BYPASS_SECRET` | Regenerate in Vercel, replace the secret and your `.env` copy |
| Release or Neon cleanup: 401 from Neon | `NEON_API_KEY` | New key, START-HERE 10e.3 |
| Nightly backup red at the upload | `R2_BACKUPS_*` | New R2 token, START-HERE 10d.2 |
| Nightly backup red at `pg_dump` | GitHub `DATABASE_URL` | Check it matches production's current string |
| Lighthouse can't sign in | GitHub `APP_PASSCODE` ≠ Vercel's Preview passcode | Make them match; redeploy the preview |
| Claude's PR review fails on auth | `CLAUDE_CODE_OAUTH_TOKEN` | `claude setup-token`, replace the secret |
| *Add issues* search fails in production | Metron credentials missing in Vercel | Add them to Production, then build it again (START-HERE 10e) |
| Every cover is its placeholder, Show covers on | None: wsrv.nl is down or refusing | Check `https://wsrv.nl/?url=<a cover URL>&w=56` in a browser; [§ wsrv.nl](#wsrvnl) |
| `npm run enrich` gets 401 | Metron credentials in `.env` | Check the login at metron.cloud |

## Loose ends

Found while writing this, 2026-10-28. None blocks anything.

- **GitHub has a `SESSION_SECRET` secret that nothing reads.** `ci.yml` uses a
  fixed fake value instead. It can be deleted.
- **Vercel's Metron credentials are unconfirmed** from here. Check the
  dashboard against [§ Vercel](#vercel).
