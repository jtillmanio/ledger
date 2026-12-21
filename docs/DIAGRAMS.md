# Diagrams

Mermaid source, renders on GitHub and in most editors. Keep these current — they
are the fastest way to give a new session accurate context.

---

## 1. Comics data model

```mermaid
erDiagram
    USERS ||--o{ ISSUE_PROGRESS : marks
    USERS ||--o{ EDITION_PROGRESS : owns
    USERS ||--o{ RUN_QUEUE : "queues, in order"
    RUNS  ||--o{ RUN_QUEUE : "queued as up next"
    USERS ||--o{ INBOX : jots
    RUNS  ||--o{ INBOX : "resolves a comics note"

    TRACKS ||--o{ RUN_TRACKS : groups
    RUNS   ||--o{ RUN_TRACKS : "belongs to"
    RUNS   ||--o{ RUN_ISSUES : places
    ISSUES ||--o{ RUN_ISSUES : "placed in"
    ERAS   ||--o{ RUN_ISSUES : sections
    ISSUES ||--o{ ISSUE_CREDITS : "credited on"
    CREATORS ||--o{ ISSUE_CREDITS : "worked on"
    RUNS   ||--o{ PREREQS : requires
    RUNS   ||--o{ PREREQS : "is required by"
    TRACKS ||--o{ BLOCKS : "divided into"
    BLOCKS ||--o{ RUNS : orders

    RUN_ISSUES ||--o{ ISSUE_PROGRESS : "read state, per run"
    EDITIONS ||--o{ EDITION_PROGRESS : "owned state"

    EVENTS ||--o{ EVENT_RUNS : touches
    RUNS   ||--o{ EVENT_RUNS : "touched by"
    RUNS   ||--o| EVENTS : "is home of"

    USERS {
        text id PK
        text name
    }
    TRACKS {
        text id PK
        text name
        text publisher
    }
    BLOCKS {
        text id PK "avengers-b2"
        text track_id FK
        int  number "order within the track"
        text name "nullable until named"
    }
    RUNS {
        text id PK "your slug: hickman-ff"
        text title
        text why "2-4 sentences"
        text why_source "hand|claude"
        int  tier "1-5 priority"
        text block_id FK "nullable"
        int  sequence "position in block"
        bool spine
        bool placeholder "forward-declared"
        ts   deleted_at
    }
    ERAS {
        int  id PK
        text run_id FK
        int  ordinal "order within the run"
        text name "Days of Future Past"
    }
    ISSUES {
        text id PK "fantastic-four-1961-570"
        text label UK "Fantastic Four (1961) #570"
        int  metron_id "enrichment, not unique"
        date cover_date "run_span derives years"
        text cover_date_source "metron|hand"
        text story_title
        text story_title_source "metron|hand"
        text cover_url
    }
    RUN_ISSUES {
        int  id PK "the placement, task 0.8"
        text run_id FK
        int  sequence "reading order, UNIQUE with run_id"
        text issue_id FK "one issue, many runs"
        text type "core|recommended|optional"
        text notes
        int  era_id FK "nullable, task 0.3"
    }
    CREATORS {
        text id PK "jonathan-hickman"
        text name
        int  metron_id UK
    }
    ISSUE_CREDITS {
        text issue_id FK
        text creator_id FK
        text role "writer|artist|inker|colorist|letterer|cover"
        text source "metron|hand"
    }
    PREREQS {
        text run_id FK
        text prereq_run_id FK
        text type "hard|soft"
    }
    ISSUE_PROGRESS {
        text user_id FK
        int  placement_id FK "run_issues.id, never issues.id"
        ts   completed_at
    }
    RUN_QUEUE {
        text user_id FK
        text run_id FK
        int  ordinal "1..n, contiguous, authored"
        ts   added_at
    }
    EDITIONS {
        text id PK
        text title
        text book_type "Omnibus|TPB"
        text issues_text
    }
    EDITION_PROGRESS {
        text user_id FK
        text edition_id FK
        bool collected
        bool read
    }
    EVENTS {
        text id PK
        text name
        int  year
        text verdict
        text home_run_id FK
    }
    INBOX {
        int  id PK "quick capture, task 1.4b"
        text user_id FK
        text raw_text "the only thing required"
        text kind "books|comics|watch, NULL = Unsure"
        ts   created_at
        ts   resolved_at "stamped by the add that resolves it"
        text book_id FK "set null; see section 2"
        text run_id FK "set null; at most one link"
    }
```

## 2. Books data model

```mermaid
erDiagram
    USERS ||--o{ BOOK_STATUS : reads
    USERS ||--o{ READING_PLAN : plans
    USERS ||--o| READING_SETTINGS : configures
    USERS ||--o{ SHELVES : curates

    AUTHORS     ||--o{ BOOKS : wrote
    AUTHORS     ||--o{ BOOK_SERIES : wrote
    BOOK_SERIES ||--o{ BOOKS : contains
    BOOKS       ||--o{ BOOK_STATUS : "read state"
    BOOKS       ||--o{ READING_PLAN : "planned into"
    BOOKS       ||--o| RELEASES : "comes out"
    BOOKS       ||--o{ SHELF_BOOKS : "listed on"
    SHELVES     ||--o{ SHELF_BOOKS : holds
    BOOKS       ||--o{ EXTERNAL_LISTS : "named by"
    USERS       ||--o{ INBOX : jots
    BOOKS       ||--o{ INBOX : "resolves a books note"
    USERS       ||--o{ READ_EVENTS : "reading log"
    BOOKS       ||--o{ READ_EVENTS : "each read"
    READ_EVENTS |o--o{ READ_EVENTS : "reread_of"
    BOOKS       ||--o{ BOOK_COPIES : "owned or wanted as"
    BOOK_COPIES |o--o{ READ_EVENTS : "which copy it was"
    BOOKS       ||--o{ BOOK_SOURCE_NAMES : "what a source calls it"

    READING_SETTINGS {
        text user_id PK
        int  minutes_per_day
        int  words_per_minute
    }
    AUTHORS {
        text id PK
        text name
    }
    BOOK_SERIES {
        text id PK
        text name
        text author_id FK
        int  total_books
    }
    BOOKS {
        text id PK
        text title
        text author_id FK
        text series_id FK
        real series_position
        int  word_count
        text word_count_source "stated|estimated"
        int  page_count
        text cover_url
        bool title_by_hand "a title you typed: no sync replaces it (5.56)"
        bool author_by_hand "an author you typed (5.56)"
        ts   deleted_at
    }
    BOOK_SOURCE_NAMES {
        text book_id FK "only for a book with a typed name"
        text source "hardcover|calibre"
        text title "what that source calls it; the sync matches on it"
        text author
        bool hidden "Keep mine; cleared when the source's name changes"
    }
    BOOK_STATUS {
        text user_id FK
        text book_id FK
        text status "to_read|reading|read|dnf"
        date finished_on "latest read; the year is derived (D-21)"
        text finished_on_precision "exact|approximate|none"
        real rating
        text notes
    }
    READING_PLAN {
        text user_id FK
        text book_id FK
        text period "2027-Q1 | 2027 | on_deck"
        int  ordinal "quarters only, D-37"
    }
    PLAN_RECIPE {
        int  position PK "1..N, the slots' order (5.60)"
        text kind "length|genre|reread|new_author|owned_paper|owned_audio"
        text value "a length's band, a genre's path; else NULL"
        int  count "books of it; at most 12 in all"
    }
    SHELVES {
        text id PK "cosmere, stephen-king"
        text name
        text kind "books|titles"
    }
    SHELF_BOOKS {
        text shelf_id FK
        text book_id FK
        text run_id FK
        int  ordinal
    }
    EXTERNAL_LISTS {
        int  id PK
        text source "BookTube channel"
        int  year
        int  rank
        text raw_title
        text book_id FK
    }
    INBOX {
        int  id PK "drawn whole in section 1"
        text book_id FK
        ts   resolved_at
    }
    READ_EVENTS {
        int  id PK
        text user_id FK
        text book_id FK "or placement_id, exactly one"
        int  placement_id FK "run_issues.id; comics not logged yet"
        date finished_on
        text finished_on_precision "exact|approximate|none"
        int  reread_of FK "the item's previous read"
        int  copy_id FK "set null; which copy a listen was (5.53)"
        int  year_rank "place in its finish year, contiguous from 1 (3.4b, D-101)"
    }
    BOOK_COPIES {
        int  id PK
        text book_id FK
        text format "physical|audio; the ebook is books.calibre_id"
        text name "Full cast, or NULL; unique per book and format, case aside"
        text state "own|want; only own counts as owned"
    }
```

## 3. Derived layer — what the views compute

Nothing below is stored. Each box is a view in `etl/views.sql`, replacing a
formula column or tab from the workbook.

```mermaid
flowchart TD
    I[issues] --> RP[run_progress<br/>total · read · pct · state]
    IP[issue_progress] --> RP
    U[users] --> RP

    RP --> RR[run_readiness<br/>hard_left · soft_left · readiness]
    RR --> RS[run_state<br/>blocked · ready_hard · ready_all · reading · read]
    RP --> RS
    RP --> RG[run_read_segments<br/>run-length read stretches]
    PR[prereqs] --> RR
    PR --> RA["run_ancestors: RECURSIVE<br/>full prereq chain, any depth"]

    RR --> TP[track_progress<br/>per-track rollup]
    RP --> TP
    RT[run_tracks] --> TP

    RR --> RTR["readyToRead: query<br/>unread AND ready-all"]
    RP --> RTR

    BS[book_status] --> BY[books_by_year<br/>Read 20XX tabs]
    B[books] --> BY
    B --> SP[series_progress<br/>Series tab]
    BS --> SP

    PL[reading_plan] --> CAP["capacity: planned<br/>words vs pace budget"]
    B --> CAP
    RS[reading_settings] --> CAP

    RP --> BP[block_progress<br/>issues · read · pct per block]
    RP --> BPOS["block_position<br/>run N of M · block N of M"]
    RA --> UC[run_unlock_cost<br/>full closure, in issues]
    PR --> LEV[run_leverage<br/>runs this one opens]
    RR --> FR[frontier<br/>ready · soft · cold · owned]

    BP --> TEL([Telescope])
    BPOS --> TEL
    RP --> TEL
    TEL --> CD([Comics dashboard])
    RTR --> CD
    UC --> CD
    LEV --> CD
    FR --> CD

    PL --> PP["plan_period<br/>year · quarter · level<br/>derived from period"]
    PP --> CAP
    PP --> PR2([Plan rail])
    CAP --> BD([Books dashboard])
    PR2 --> BD
    TP --> CD
    RA --> RD([Run detail])
    IP --> IRR["issue_read_runs<br/>runs where each issue is read"]
    IRR -- "grey 'read in …' hint" --> RD

    RQ[run_queue<br/>authored order] --> RQS["run_queue_state<br/>order · state · readiness"]
    RP --> RQS
    RR --> RQS
    RQS --> CD
    RQS --> ST
    RP --> ST([Status screens<br/>in flight · up next · done])
    RR --> ST
    PP --> ST
    BS --> ST
```

Read state is on the placement (data model 2.14). `run_progress` and
`run_readiness` count a run's own placements. Block and track rollups count an
issue once, and count it read when any placement of it in scope is read.
`issue_read_runs` only drives a hint and never feeds a count.

## 3b. The telescope — three positions, no new tables

The comics dashboard shows where you are at three levels at once. Every number
it needs already exists; none of it is stored.

```mermaid
flowchart LR
    subgraph track["Track rail — X-Men"]
      B1["block 1<br/>664 iss · 42 read"] --> B2["block 2<br/>214"] --> Bn["… 7 blocks<br/>2,180 iss"]
    end
    subgraph block["Block rail — block 1"]
      R1["run 1<br/>Lee/Kirby · 66"] --> R2["run 2 ← you<br/>Claremont · 381 · 42 read"] --> Rn["… 5 runs"]
    end
    subgraph run["Run rail — Claremont"]
      I1["issue 1"] --> I42["issue 42 ← head"] --> I381["issue 381"]
    end
    B1 -.->|bracket| block
    R2 -.->|bracket| run
```

| Rail | Source | Query |
|---|---|---|
| Track: ordered blocks with issue and read counts | `block_progress` | `WHERE track_id = ? ORDER BY number` |
| Block: ordered runs with issue and read counts | `run_progress` ⋈ `block_position` | `WHERE block_id = ? ORDER BY run_ordinal` |
| Run: issue count, read count, head | `run_progress` + resume pointer (task 1.6) | one row |
| The ladder underneath | `block_position` | `run_ordinal / block_runs`, `block_ordinal / track_blocks` |

The rails run left to right and stack top to bottom, at every width (D-31); the
flowchart above shows their nesting, not their orientation. In the allocation
below, `H` is the rail's length, which is its width `W` (design §11).

The brackets are geometry, not data: each one connects the highlighted cell of
a coarser rail to the full extent of the next finer one. Runs with a null
`block_id` — nine of them — fall back to a two-rail view (`data-rails="2"`). The
only real work is a minimum legible cell height, so a 6-issue run beside a
381-issue one does not vanish. The allocation is one function, applied to every
rail (design §11 has the code):

```mermaid
flowchart TD
    C["counts[] per cell, rail height H, gap 2px"] --> A["avail = H − gap·(n−1)"]
    A --> F{"n · min > avail?<br/>min = 14px phone / 16px desktop"}
    F -- no --> D["height = min + count/total · (avail − n·min)"]
    F -- yes --> O["keep head ± 2 neighbours at ≥ min<br/>fold the rest into ≤ 2 stubs<br/>'+N runs' / '+N blocks', 14px each"]
    D --> S["draw read state as run-length segments<br/>green = read here<br/>grey dashed = read in another run"]
    O --> S
    S --> T["ticks every niceStep(total / floor(H/6))<br/>head label '42 / 381 · #141'"]
```

The rail is interactive: each cell is a focusable link, and each rail is a
slider that scrubs to `/comics/[runId]#p-[ordinal]`.

## 4. Run readiness state

Five states, all visible. Each has one badge, with a glyph as well as colour:

| State | Badge | Colour |
|---|---|---|
| `blocked` | `⊘ N runs first` | amber |
| `ready_hard` | `○ ready · N soft unread` | green outline |
| `ready_all` | `● ready` | green fill |
| `reading` | `◐ n / N` (no prerequisite badge alongside) | blue |
| `read` | `✓ read · date` | grey |

```mermaid
stateDiagram-v2
    [*] --> blocked
    blocked --> ready_hard : all HARD prereqs at 100%
    ready_hard --> ready_all : all SOFT prereqs at 100%
    ready_all --> reading : first issue marked
    ready_hard --> reading : first issue marked
    reading --> read : last issue marked
    read --> reading : an issue unmarked

    note right of blocked
        readiness comes from direct prereqs only.
        run_ancestors() gives the full chain
        for the "read these first" list.
    end note
```

## 5. Runtime architecture

```mermaid
flowchart LR
    subgraph client [Browser / phone home screen]
        UI["Next.js App Router<br/>server components"]
        SPINE["IssueList<br/>client, optimistic"]
    end

    subgraph vercel [Vercel Hobby · free]
        MW["proxy.ts<br/>cookie presence gate"]
        RSC["Server components<br/>db/queries.ts"]
        API["Route handlers<br/>/api/progress · /api/export"]
        CRON["Vercel cron<br/>release digest · phase 6"]
    end

    subgraph neon [Neon Postgres · free tier]
        TBL[(20 tables now<br/>36 when complete)]
        VW[[views + run_ancestors]]
    end

    subgraph ext [External · backfill, plus live search from add flows]
        METRON[Metron API<br/>20/min · 5k/day]
        HC[Hardcover GraphQL]
    end

    subgraph gh [GitHub]
        REPO[repo]
        CI["Actions: typecheck<br/>lint · build"]
        BAK["Actions: nightly<br/>pg_dump to R2"]
        REL["Actions: Release, by hand<br/>CI check · snapshot · migrate · promote"]
    end

    UI --> MW --> RSC --> VW --> TBL
    SPINE -- POST --> API --> TBL
    REPO --> CI
    REPO -. git push builds, staged .-> vercel
    REL --> TBL
    REL -. promote .-> vercel
    BAK --> TBL
    METRON -. enrichment script .-> TBL
    HC -.-> TBL
    CRON --> TBL
    API -- "add flow search, on submit" --> METRON
    API -- "add flow search, on submit" --> HC
```

## 6. Bulk-entry validation pipeline

```mermaid
flowchart TD
    P["Paste block<br/>one issue per line"] --> N[normalize<br/>trim · collapse spaces · NFKC]
    N --> G{"matches grammar?<br/>Title [(Year)] #N"}
    G -- no --> Q1[flag: unparseable<br/>offer manual accept]
    G -- yes --> V{"series known?"}
    V -- no --> Q2[flag: new series<br/>confirm or correct]
    V -- yes --> Y{"volume year<br/>consistent with<br/>existing rows?"}
    Y -- no --> Q3["flag: ambiguous<br/>'Captain America #1'<br/>matches 8 volumes"]
    Y -- yes --> R{"expand ranges<br/>#1-12 to 12 rows"}
    R --> D{"duplicate in run?"}
    D -- yes --> Q4[flag: already present]
    D -- no --> OK[stage for insert]
    Q1 --> REV[Review table:<br/>accept · fix · drop]
    Q2 --> REV
    Q3 --> REV
    Q4 --> REV
    OK --> REV
    REV --> INS[(insert with sequence<br/>appended in order)]
```

## 7. AI proposal flow (Phase 7)

The model never writes. It proposes; Metron verifies; you approve.

```mermaid
flowchart TD
    T["Trigger: review this run /<br/>review this track /<br/>draft a run for Priest's Black Panther"]
    T --> CTX["Ground the prompt:<br/>run record · current issues ·<br/>track siblings · existing prereq edges ·<br/>your tier ratings"]
    CTX --> API["Anthropic API<br/>server-side only"]
    API --> STORE[(proposals table:<br/>prompt · raw · parsed · status)]
    STORE --> PARSE{"bulk-entry grammar<br/>Title (Year) #N"}
    PARSE -- fails --> MAL[malformed]
    PARSE -- passes --> MET{"Metron:<br/>does this issue exist?"}
    MET -- no --> UNV["unverified<br/>shown, never dropped"]
    MET -- yes --> VER[verified]
    MAL --> DIFF
    UNV --> DIFF
    VER --> DIFF["Diff view, one row each:<br/>Kind glyph · Change · Why · Check · Decision<br/>insert · remove · reorder · reclassify core/optional"]
    DIFF --> ACC{accept per row}
    ACC -- accept --> W[(write)]
    ACC -- reject --> STORE
```

## 8. Watchlist data model

Three levels — franchise, title, season. Structurally this mirrors the comics
model in §1 (track → run → issue), minus the dependency graph. Episodes are
deliberately absent. Built in migration 0043 (task 8.1, TASK-182). Single-user
(D-91): no table here has a `user_id`, and status keys on its entity. Credits are
rows (`people`, `title_credits`; data model 2.12, 2.20), never arrays, and a
show's season and episode totals are `show_progress` columns, never stored (§8b).

```mermaid
erDiagram
    FRANCHISES ||--o{ FRANCHISES : "nests one level"
    FRANCHISES ||--o{ FRANCHISE_TITLES : groups
    TITLES     ||--o{ FRANCHISE_TITLES : "belongs to"
    TITLES     ||--o{ SEASONS : "has (tv only)"
    TITLES     ||--o| TITLE_STATUS : "film status; a show's rating, dropped or parked"
    SEASONS    ||--o| SEASON_STATUS : "season status"
    TITLES     ||--o{ WATCH_EVENTS : "film watches"
    SEASONS    ||--o{ WATCH_EVENTS : "season watches"
    TITLES     ||--o{ TITLE_CREDITS : credits
    PEOPLE     ||--o{ TITLE_CREDITS : "credited on"
    TITLES     ||--o{ SHELF_TITLES : "listed on"
    SHELVES    ||--o{ SHELF_TITLES : holds
    SHELVES    ||--o{ SHELF_BOOKS : holds

    FRANCHISES {
        text id PK
        text name
        text parent_id FK "Star Wars -> Mandalorian era"
        int  tmdb_collection_id "auto for films"
        text poster_path
        text note
        smallint hue "1-8, else a hash of id to --t1..t8"
    }
    FRANCHISE_TITLES {
        text franchise_id FK
        text title_id FK
        int  release_ordinal
        int  chronology_ordinal
    }
    TITLES {
        text id PK "movie-27205 / tv-1396"
        int  tmdb_id
        text kind "movie | tv"
        text name
        text overview
        int  release_year
        int  runtime "a film, or a show's typical episode"
        text tmdb_status "Returning Series | Ended | ..."
        text_array genres "GIN"
        text_array networks "GIN: HBO, Netflix"
        text_array studios "GIN: production companies"
        text poster_path
        text backdrop_path
        text imdb_id
        int  tmdb_collection_id
        ts   fetched_at
        ts   added_at "Up next: oldest first"
        ts   deleted_at
    }
    PEOPLE {
        text id PK "person-525"
        int  tmdb_id UK
        text name
    }
    TITLE_CREDITS {
        text title_id FK
        text person_id FK
        text role "director | creator | cast"
        int  ordinal "cast: top ten billed"
    }
    SEASONS {
        text id PK "tv-1396-s2"
        text title_id FK
        int  season_number "0 = specials, not counted"
        text name
        int  episode_count
        int  air_year
        text overview
        text poster_path
    }
    TITLE_STATUS {
        text title_id PK
        text kind "held to the title's by (title_id, kind) FK"
        text status "film: to_watch..parked; show: NULL | dropped | parked"
        date watched_on
        real rating
        text notes
        date parked_on "set exactly while parked"
    }
    SEASON_STATUS {
        text season_id PK
        text status "to_watch | watching | watched"
        date started_on
        date watched_on
        real rating
        text notes
    }
    WATCH_EVENTS {
        int  id PK
        text title_id FK "one or the other"
        text season_id FK
        date watched_on
        int  rewatch_of FK
        text note
    }
    SHELF_TITLES {
        text shelf_id FK
        text title_id FK
        int  ordinal
        text note
    }
```

## 8b. Show state is derived, never stored

Exactly as run progress is derived from issues (`etl/views.sql`, task 8.1). The
show's facts come from TMDB in one `/tv/{id}` call (TASK-183): `tmdb_status` decides
`caught_up` against `watched`; `networks`, `studios` and the `people` /
`title_credits` rows are what a show is filtered and browsed by, and none of them
feeds the state. No season count, episode total or credit list is stored on a
title: the totals are counted here.

```mermaid
flowchart LR
    SE[seasons<br/>episode_count] --> SP[show_progress<br/>total_seasons · total_episodes · watched_seasons<br/>next_season · state]
    SS[season_status] --> SP
    TI[titles<br/>tmdb_status] --> SP
    TS[title_status<br/>dropped · parked] --> SP
    SP --> FP[franchise_progress<br/>spans films and shows]
    TS --> FP
    FT[franchise_titles] --> FP
    TI -.-> BR([Browse and filter:<br/>networks · studios · genres])
    TC[title_credits → people<br/>director · creator · cast] -.-> BR
    SP --> SHOW([Show detail:<br/>2 of 3 seasons<br/>next up S3])
    FP --> FR([Franchise page:<br/>combined progress])
```

State machine per show:

```mermaid
stateDiagram-v2
    [*] --> unknown : no season known
    unknown --> to_watch : seasons fetched
    to_watch --> watching : a season started or watched
    watching --> watched : every season watched, show ended
    watching --> caught_up : every season watched, show returning
    caught_up --> watching : a new season appears (8.9)
    watched --> watching : a season unmarked
    to_watch --> dropped
    watching --> dropped
    dropped --> to_watch : un-drop
    to_watch --> parked
    watching --> parked
    parked --> to_watch : back from the parked review
    note right of watching
        to_watch / watching / caught_up / watched are a view
        over season_status and titles.tmdb_status; nothing
        is written to title_status for them.
    end note
    note right of dropped
        the stored show-level statuses:
        title_status (kind 'tv', status 'dropped' or 'parked'),
        read first by show_progress.
        Dropped shows under Done → Stopped; parked in /parked.
    end note
```

## 8c. Music data model

Artist → album → track, the watch shape again (data model 2.21). Built in
migration 0055 (task 9.1, TASK-228). Single-user (D-91): no table here has a
`user_id`; follows and statuses key on their entity. An album is a MusicBrainz
release group; its tracks come from one canonical release (`release_mbid`), and a
song is a recording (`recording_mbid`), one song however many albums carry it.
Every count is a view (`album_progress`, `artist_progress`), never stored.
`musicbrainz_cache` holds the client's answers and is not exported (D-53).

```mermaid
erDiagram
    ARTISTS      ||--o{ ALBUMS : "release groups"
    ALBUMS       ||--o{ ALBUM_TRACKS : "canonical release, in order"
    ARTISTS      ||--o| ARTIST_FOLLOWS : "want | listening"
    ALBUMS       ||--o| ALBUM_STATUS : "your status"
    ALBUM_TRACKS ||--o| ALBUM_TRACK_STATUS : "listened | skipped"
    ALBUMS       ||--o{ LISTEN_EVENTS : "the log"

    ARTISTS {
        text id PK
        text mbid UK
        text name
        text sort_name
        text disambiguation
        text area
        int  begin_year
        ts   deleted_at
    }
    ALBUMS {
        text id PK
        text mbid UK "release group"
        text artist_id FK
        text title
        text primary_type "Album | EP | Single | ..."
        text_array secondary_types "Live, Compilation, ..."
        text first_release_date "YYYY | YYYY-MM | YYYY-MM-DD"
        text release_mbid "the canonical release"
        text cover_url
        ts   deleted_at
    }
    ALBUM_TRACKS {
        int  id PK
        text album_id FK
        int  position "UNIQUE per album, from 1"
        text recording_mbid "the song"
        text title
        int  length_ms
    }
    ARTIST_FOLLOWS {
        text artist_id PK
        text state "want | listening"
        text_array release_types "default {studio}"
    }
    ALBUM_STATUS {
        text album_id PK
        text status "to_listen | listened | skipped | parked | not_for_me"
        real rating "0.5-5, half steps"
        text notes
        date parked_on "set exactly while parked"
    }
    ALBUM_TRACK_STATUS {
        int  track_id PK
        text status "listened | skipped"
    }
    LISTEN_EVENTS {
        int  id PK
        text album_id FK
        date listened_on "Eastern day, NULL when unknown"
        int  relisten_of FK
        text note
    }
```

```mermaid
flowchart LR
    AL[albums<br/>primary_type · secondary_types<br/>first_release_date] --> AP[album_progress<br/>release_type · release_year · status<br/>total · listened · skipped tracks]
    AT[album_tracks] --> AP
    ATS[album_track_status] --> AP
    AS[album_status] --> AP
    AP --> ARP[artist_progress<br/>listed_albums · listened_albums]
    AF[artist_follows<br/>release_types] --> ARP
    LE[listen_events] -.-> UP([Up next, the rollup:<br/>latest listen per artist])
```

## 9. Where metadata comes from

The catalogue is authored by you for comics; fetched for everything else. The
split matters: no API knows that `Fantastic Four #570-588` plus `FF #1-23` is
one Hickman run.

```mermaid
flowchart LR
    subgraph authored [Authored by you]
        R[runs · prereqs · eras]
        RO[reading orders]
        VM[volume_map.csv]
        LR[label_review.csv<br/>your accept / reject]
    end
    subgraph backfill [Backfill · never on a page render]
        MET[Metron<br/>20/min · 5k/day<br/>also live in Add issues]
        HC[Hardcover<br/>60/min · 5k/day<br/>also live in Add books]
    end
    subgraph live [Live during search]
        TMDB[TMDB<br/>~40-50/sec<br/>attribution required]
    end

    R --> ISS[(issues · run_issues)]
    RO --> ISS
    VM --> ISS
    MET -. proposed labels .-> LR
    LR -- accepted renames --> ISS
    MET -. dates · covers · story titles · credits .-> SC[sidecar CSVs<br/>metron or hand]
    SC -- npm run extract --> ISS
    SC -- credits --> CR[(issue_credits · creators)]
    HC  -. pages · covers · series position .-> BK[(books)]
    TMDB -- overview · genres · cast · poster --> TI[(titles)]
    TMDB -- seasons array, one call --> SE[(seasons)]
    TMDB -- belongs_to_collection --> FR[(franchises)]
    HAND[you, by hand] -- cross-media franchises<br/>TMDB has no TV equivalent --> FR
    TI --> CACHE{{cached on first add<br/>detail never re-calls}}
    SE --> CACHE

    ISS --> DET1([Issue detail])
    BK  --> DET2([Book detail])
    CACHE --> DET3([Title / season detail])
```

## 10. Add flow — search or type it, always a real row

data model 2.15. The same shape for an issue into a run and a book into a
shelf or a to-read level: a quarter or year, On deck, or Someday (D-37; Someday
writes `book_status` only, no plan row).

```mermaid
flowchart TD
    S{"Search · Type it"}
    S -- search --> LIB{"in your catalog?"}
    LIB -- yes --> OWN["show as yours<br/>'in 3 runs' · 'on Cosmere'"]
    LIB -- no, submit --> API["Metron / Hardcover<br/>live, server-side, cached"]
    API -- results --> PICK[tap Add = explicit accept]
    API -- nothing / down --> TYPE
    S -- type it --> TYPE["freeform<br/>issues: bulk-entry parser (§6)<br/>books: title + author"]
    PICK --> REV[review / confirm]
    TYPE --> REV
    OWN --> REV
    REV --> CAT[("catalog row<br/>issues · books<br/>created or reused")]
    CAT --> DEST[("the row that points at it<br/>run_issues · shelf_books ·<br/>book_status · reading_plan")]
    CAT -. later .-> BF["backfill fills gaps<br/>never overwrites what you typed"]
```
