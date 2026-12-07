# Mockup screen index

`design/mockups.html` is ~540KB for 40 screens (phone + desktop, light + dark).
Don't `@mention` or `Read` the whole file for one screen — use
`scripts/screen.sh <id>` (or `scripts/screen.ps1 <id>` on native PowerShell),
which greps the live file for `data-id="<id>"` and prints just that
`<section>...</section>`, notes included.

This table is for humans — which id is which screen. The scripts always
compute the line range fresh from the file, so it can't go stale even if the
line numbers below drift after an edit.

| id | Screen | Approx. lines (v4 + Sept 2026, may drift) |
|---|---|---|
| `home` | Comics dashboard — the Up next cover shelf and *Ready when you are* (roadmap 1.10); 360px and 834px frames (roadmap 1.8) | 655–1001 |
| `runs` | Run list | 1626–1713 |
| `spine` | Run detail — per-run "read in …" hints; spine v2 gutter, Hide read, covers, dates, next-issue strip; the two-line undo toast (desktop frame, roadmap 1.2); 360px and 834px frames (roadmap 1.8); the hero's span line, *Started Mar 2026* (task 1.17) | 1716–1917 |
| `range` | Range marking; its undo toast in the two-line form (roadmap 1.2); the count with its optionals, *Adopt*'s fifth option *Original dates*, and the desktop anchor and pill (roadmap 1.1) | 1920–2037 |
| `addsearch` | Add issues — search (Metron); searches as you type, a *Metron* tag on each Metron row (task 1.22) | 2040–2184 |
| `bulk` | Add issues — type it (bulk) | 2187–2291 |
| `newrun` | New run | 2294–2396 |
| `ai` | AI review | 2399–2494 |
| `bdash` | Books dashboard (the first phone frame carries the stale-sync line, *Calibre last synced 9 days ago*, grey, under the lede, task 4.4, and the amber pace line under *This quarter*, *172k left to read, about 98k fits by 31 Dec.*, task 5.27; every strip says *this quarter*); 360px and 834px frames, and the desktop's, redrawn from the feel pass (task 2.2, D-40): the five slots (Now, *Up next in Q4*, *This quarter*, *On deck*, *2026 so far*); reading at 390 and 834 and on the desktop, listening at 360 (the headphones glyph), *Between books* at 390, 360, 834 and on the desktop (past capacity: the figure amber, *52k over*, and the strip drawn as the plan rail on its side, task 2.2b: its blocks `button.qb`, the part of the last block past the rule hatched), never finished with nothing planned at 360; no position, meter or sittings until 2.1b (Q1); *Plan* revealed on hover with a fine pointer on the desktop; *Next in* under the hero on the reading frames and *Or keep going* (three books with **Start**, two at 360) under the offer between books (task 2.2d, D-108); *where the book sits* on the reading frames (the author and the series) and the listening frame (the author), above *Next in* (task 2.2g, D-119), each name a link to its page, underlined, a subseries text (task 5.9, part 3, TASK-125), redrawn to frames E1–E6 of `MR-E-Review-1` (task 6.21, TASK-137, MR-D19): a ladder inside the band, under the cover and text at 390 and 360, in the text column beside the cover at 834 and on the desktop (capped at 480px), each row an 84px mono kind key (*AUTHOR*, *SERIES*; each deeper level stepped in 10px after a hairline elbow), the name, a 52px `--ready` meter and `read / total` in mono; *the book's place* on every *On deck* row and *Up next* card, *Author · Universe · Series #n*, wrapping (task 2.2j, D-134), its names links on the *On deck* rows, the cards' names links too (task 5.9, part 3, TASK-125; the cards, task 5.9b, TASK-140), *Next in* two links in its 44px line, the follow's name (a series, universe or author; a subseries is text) and the title, and *Or keep going*'s reason names links (task 5.9b); *Coming out*'s line under *2026 so far*, *2 out now · 3 coming this month →*, grey, a link to `releases`, on the reading frames at 390, 834 and the desktop, absent when both counts are zero (task 5.7, D-35); under it, when the parked review is due, *Review 3 parked →*, grey, a link to `parked`, on the same three frames (task 5.15, D-105), and above that one, while the next quarter is due to be planned, *Plan Q1 2027 →*, grey, a link to `plan` with its sheet open on that quarter (task 5.34, TASK-212, D-210); *Also reading* with more than one book in hand, the other titles in the hero's order, each a link to its sheet, *Piranesi* a listen with its glyph, and *All in flight* (32px, 44 on the phone) to In flight: under the foot at 390, sharing the footer 1 : 1 with the foot at 834 and on the desktop (task 5.29, TASK-176); then, for a quarter that has just ended (1 Jan 2027), six more frames, phone, 834px and desktop: the dashboard after the carry with the undo toast *2 books carried into Q1 2027* and, in the rollup slot before the plan's line, *Close Q4 2026: 2 books left →*, grey, a button that opens the review; and the review's sheet over the dashboard, *Carried into Q1 2027* (read only) and *Left from Q4* with four verbs on each book (*Next quarter*, *On deck*, *Someday*, *Park*), a decided row reading *✓ Someday · Undo* (task 5.35, TASK-214, D-210) | 2498–2935 |
| `status` | Status — in flight, up next, done (all media); 360px and 834px frames (roadmap 1.8); books In flight with **Finished** on each row, 360 (before and after, the toast capped as `finishoffer` draws it: one *Now reading* chip and *+N · Follow…*, task 6.24, TASK-144, D-183), 834 and desktop frames (task 2.2f); Done rows carry a run's span and a book's dates (notes, task 1.17); books In flight under *Reading*, then *Listening*, and the headphones glyph on a row with a listen (notes, task 1.23); books Up next's On deck group by genre, the chip row (*All*, *Fantasy*, *Sci-Fi*) and a section per genre, *No genre* last (desktop frame and notes, task 4.5b); books *Done* at 360 with *Stopped* open, a stopped book's reason grey under its title and a row with none drawing no line (task 5.5, D-139); books *Up next* at 360 with *Listen next* after every level of the plan, in queue order, each row with the handle and the row menu (*Move to top · Move up · Remove from Listen next*, the last grey since task 6.24, TASK-144, redrawn from E8), and books *Done* at 360 with the *All · Listened* chips, *Listened* chosen (task 5.14, F-59); the *Up next* quarter rows' place lines link their names (task 5.9b, TASK-140); books rows' place lines (In flight, Listen next, Done) link their names to their pages (task 5.9b, TASK-141); books In flight rows show the words left once a position is set, under their status *Where are you?* or *40% through*, the first 360 frame with one row's percent field open (*Save · Cancel*), with a notes entry (task 1.9b, TASK-167); every books row on *In flight*, *Up next*'s On deck and *Done*, *Stopped* open too, carries the 28×42 cover box before its title, initials where there is no image, with a notes entry (task 6.37, TASK-179); On deck ranked: with *All*, each On deck row in the desktop frame's genre sections carries the quarter's handle and ⋯ menu, and the 360 *Up next* frame gains an On deck group with them, 44px; inside each section the books run by rank, and with a genre chip chosen no handle or ⋯ shows; the rail and notes drop *On deck has no order*, with a notes entry (redrawn, task 5.33, TASK-208, D-210) | 2949–3310 |
| `plan` | Plan by quarter; *Place them* (2.8), its last phone frame, moved here from `bdash` (task 2.2: the capacity card and *Place them* are on `/books/plan` only). Task 2.10 built it: the heading is *Plan*, the year a chip row (this year and the next four), the room row's action *Library* until 2.10b's *Suggest*; columns are 230/300px (the blueprint, § 6), not the frame's 252/356. Task 2.10b draws the **planning sheet** before it is built: *Plan 2027…* in the desktop header (was *Suggest books*) beside *+ Add books*, *Plan this quarter…* on each summary row, the room row's *Suggest*; the sheet over the page at phone width (a quarter: *Put in Q2*, a placed row *✓ In Q2 · Undo*, the *Unlisted* tag, a planned row's *Move here*, *More*, the amber budget line with *Accept as a stretch year*), at 834px (a year: the bare year and four quarter chips on each row), and on the desktop as the side rail beside the plan rail; the quarter rows' and the sheet rows' place lines link their names (task 5.9b, TASK-140); the phone sheet's search, *Title or author*, its first control under the lede, listing matches in place of the groups from two letters (task 2.10c, TASK-155); the plan opening on the quarter you're in, a phone frame after the desktop's: 2026 in December, Q4 first and open, *Earlier this year* closed below it (Q1–Q3 when opened), the rail still Q1–Q4 (task 5.22, TASK-169); the pace line on the quarter you're in is drawn on `rebalance`, since these frames show 2027, a quarter ahead (task 5.27); a planned reread, *Piranesi*, listed in Q1 with a grey *Reread* tag, with a notes entry (task 5.26, TASK-173); closed quarters, three frames after the rest (phone, 834px, desktop), 2027 on 18 Dec 2026: Q1 open with *Plan this quarter…*, Q2 holding a book planned before it closed, *Opens 18 Mar* where the button was, Q3 and Q4 one grey row each, *Opens 17 Jun* and *Opens 17 Sep*, nothing to press, the room row and *Suggest* on Q1 only, and the desktop rail's closed columns saying the same days in their foot, with a notes entry (task 5.34, TASK-211, D-210); then the planning sheet opened from the plan reminder on Q1 2027, three more frames (phone, 834px, desktop): *On deck* first, *Done planning* the primary button in the foot beside *Done*, and the 834px year sheet's quarters not open yet drawn as dashed grey chips, *Q2 · Opens 18 Mar* (task 5.34, TASK-212, D-210, D-212); then, with Plan Q1 due the day Q4 closed, three more frames (phone, 834px, desktop): the planning sheet starting with *Left from Q4*, each book with the review's four verbs, then *On deck* and the other groups (task 5.35, TASK-214, D-210) | 3279–3546 |
| `moveplan` | Move / add to a quarter; the header names the book's place as its row does, *Brandon Sanderson · Cosmere · 118k words* (task 2.2l, D-134), each name a link (task 5.9b, TASK-140); no 834px frame of its own: it follows the sheet rule drawn in `bookdetail`'s 834px frame (task 6.24, TASK-146); for a Read book it plans a reread, with no *On deck* chip (a notes entry; task 5.26, TASK-173); the closed chip, three frames after the rest (phone, 834px, desktop), the picker on 18 Dec 2026: 2027's Q1 open, Q2–Q4 dashed and grey, `aria-disabled`, *Opens 18 Mar*, *Opens 17 Jun*, *Opens 17 Sep* in place of their totals, *No quarter yet*, *On deck* and *Someday* open, with a notes entry (task 5.34, TASK-211, D-210) | 3674–3831 |
| `blist` | Library (the master list); the *Unlisted · N* chip after *Read* and an Unlisted row, grey badge and *Add to Someday* (task 1.21); the box searches as you type, *Searching…* (task 1.22); a row's *Started …* and days taken, the date line, and *Started* refusing a start after the finish (third frame, task 1.17); *Listening* beside *Reading* in the control, a Listening row and a row with a listen carrying the headphones glyph, and *Read 2× · Listened 1×* (task 1.23); named *Library*, its *Sort* select and direction link (*↓ Longest first*) beside the status filters at every width, the rows longest first, and a tablet frame with *Library* current on the rail (task 2.2e); the status control asking the dates: *Started* open on *Today* after *Reading* with its one Undo, *Started* and *Finished* open together for *Read* with the refused start, and *All reads (2)* with a listen and one date's picker open (the last three phone frames, task 1.17b); what you own: the *Owned* chips (*Physical · Audiobook · Ebook · Not owned*) under the status chips, the sub-line ending *Physical*, *Audiobook* and *Ebook* as they apply, and a frame with *Read*, *Title* and *Physical* chosen, a row's `⋯` open on *I don't own it on paper* and *I don't own the audiobook*, and the toast *You own the audiobook* with its Undo (task 5.17, D-132); DNF with a reason: the **closing card** under the status buttons, *Why did you stop?* with *Save* and *Skip*, grey, at phone (the last phone frame, the DNF's toast with its Undo) and desktop (the second desktop frame, opening on the book's note) (task 5.5, D-139, UX-N13); *Queue to listen* in a row's `⋯`, the frame with *I don't own it on paper* open (task 5.14, F-59); Parked: *Park* after *DNF* on the status control, grey, wherever the book is To read, Reading or Listening (the first phone and desktop frames, the *Started* frame and the *Read* frame for a Reading book), the *Parked · N* chip after *Unlisted · N* (phone, tablet and desktop), and a Parked row with its grey *parked* badge (phone and desktop), with a notes entry (task 5.15, TASK-109, F-66, D-105); a row's author, universe and series are links to their pages, underlined, the `#n` after the series' link, and the first frame ends *All series →* in place of the old foot Series section (task 5.9, part 3, TASK-125, F-38); the foot's *All series →* line is gone (task 5.9c, TASK-161: the books nav's *Series* is the tap); the genre row draws no scrollbar, and the tablet and desktop frames draw *›* over its end (*Scroll genres right*), the arrows a tap or a hold scrolls by, none on the phone (task 6.26, TASK-163, F-44); *Add a past read* at the end of a Read book's date line (frame c), and a new frame d with its form open on a book read once: *Started* on *No date*, *Finished* *Year only* 2019, *Format* **Read · Listened** with *Listened* chosen, one Save and one Cancel, with a notes entry; the `status` and `bookdetail` notes say the same control sits on their date line (task 1.17c, TASK-152, D-191); a search finds every book whatever was chosen, sets the filters aside in `?was=` with no chip current, narrows by a chip tapped, and clearing puts them back (a notes entry; no frame changes, task 5.24, TASK-171); a book found by a search starts in one tap, a phone frame after the `⋯` one (*cosmere* typed): *Start reading* at the end of a To read and an Unlisted row, none on a Read row, the started row with its badge *reading* focused and the toast *Started today* with *Change date* and Undo, and a To read row's `⋯` opening on *Start reading* and *Start listening*, with a notes entry (task 5.30, TASK-177, D-205); a Read row's `⋯` carries *Plan for…* first (*Warbreaker*'s menu, read Mar 2026), which plans a reread, with a notes entry (task 5.26, TASK-173) | 3694–4145 |
| `follow` | *Follow…* — a Library row's `⋯` menu and the sheet it opens, headed by the book's title: its series, subseries, author, universe and shelves, each with *Reading · Tracking · Not following* and `read / total`; the middle option reads *On hold* on something part-read and *Tracking* otherwise, `tracking` stored both ways (D-118); *Not following* on a series, subseries or universe kept as `off` (D-117); a book with no series, and the undo toast live over the sheet; 360, 834 and desktop frames (task 2.2c, D-108; task 2.2h); a series, author or universe row's name is a link, a subseries or shelf stays text (task 5.9b, TASK-141) | 4154–4333 |
| `finishoffer` | The finish offer — a finish from *Reading* or *Listening* follows the series, subseries and universe (D-117); the toast after *Read*, capped (task 6.24, MR-D17, redrawn from E10): one 44px *Now reading* chip, the narrowest thing the finish followed, that turns it to *Not following*, and *+N · Follow…*, N counting every chip it doesn't show; a taken chip's own toast with the chips left, capped again; *Done with Mistborn* behind *+1*; a past read from *To read* follows nothing, its offers behind *+4*; the *Follow…* sheet *+N* opens, *Now reading* and *Keep going?* chips above its rows (a fifth 360 frame); F6 into the toast (D-116); 360, 834 and desktop frames (task 2.2c, D-108; task 2.2h; task 6.24) | 4354–4500 |
| `add` | Add books — search (Hardcover, task 1.4f); searches as you type, one place or source tag a row (task 1.22); the headphones glyph beside a listened book's tag (task 1.23); what you own: a third phone frame, *Paste a list* with *Add to*'s *Physical copy* chosen beside *Audiobook* (paste only), the review marking two books you have as owned on paper and creating one *Unlisted*, and *Add 3 books to Physical copy* (task 5.17, D-132); from task 5.17b, *Physical copy* and *Audiobook* are in *Add to* in every mode (the Search and By hand frames list them), the third frame's review marks one of its three lines *Already owned on paper.* and reads *Add 2 books to Physical copy*, and a sixth phone frame draws Search with *Physical copy* chosen and a library result's *Add to Physical copy* (D-132); *Coming out* in *Add to* on the Search frames, and a fourth phone frame, *By hand* with *Coming out* chosen: the *Release date* field, *No date yet*, the refusal under the field, and *Add to Coming out* (task 5.7, D-35); a new shelf: a fifth frame, Search with *Shelf…* open with *New shelf…* chosen after your shelves, its *Shelf name* field holding *Dark Tower* and the refusal under it (*You already have a shelf called Dark Tower.*), the result's button *Add to Dark Tower* (task 5.1); *Queue to listen* after *Year or quarter…* on the first frame's library result, a second write with its own toast (task 5.14, F-59); a library result's line is *author · universe · series #n · pages*, *Joe Abercrombie · First Law World · First Law #2 · 543 pages* (task 2.2l, D-134), the author, universe and series each an `a.plink` on a library result and plain text on a Hardcover-only one (task 5.9b, TASK-142); a By hand frame opened from a series page's gap row (*The Dark Tower*, `6`, focus in *Title*, task 5.9b, TASK-142); opened from a shelf, *‹ Back to <shelf>* under *Add to* after an add, a link that replaces Add books in the history (notes only, task 5.25, TASK-172) | 4462–4676 |
| `shelves` | Shelves — the list, each row with `read / total`, a `--ready` meter and its *next three unread* in shelf order (*✓ All read* names none), *+ New shelf* and the explainer in the desktop rail; a shelf's page: its description under the name, the count and meter, *Reading · On hold · Not following*, *+ Add to shelf*, its books with the reorder row and each book's note under it, one being edited in place, and the Undo toast; the empty states (no shelves: *+ New shelf*; a shelf with no books: *+ Add to shelf*, *Add a description*) and a name already in use; *Remove from shelf*: a fourth phone frame, the row's `⋯` open on *Wizard and Glass* with *Move to top · Move up · Move down · Remove from shelf* (not red), then the rows closed up, `3 / 10`, focus on the next row's `⋯` and the toast *Removed Wizard and Glass from The Dark Tower* with Undo (task 5.1b, TASK-124); phone, 834 tablet (a shelf's page) and desktop frames (task 5.1, TASK-096); *Create* goes to the new shelf's page, focus on its name, and *+ Add to shelf* comes back through Add books' *‹ Back to <shelf>* (notes only, task 5.25, TASK-172) | 4678–4859 |
| `series` | Series (task 5.9, F-38; D-26, D-90): every series you have books in, each row its name, author, `read / total` in mono, a `--ready` meter and the *next unread* book with its `#` (*✓ All read* names none; *4 / 3* draws a full meter); in progress first, then not started, then complete; opens on *Started* (a book read, in hand or DNF, or a follow of Tracking or Reading) with *Started 4 · All 5* as real chips, `aria-current` on the open one, 44px on the phone (task 5.9c, TASK-161); each row a link to the series' page, with a chevron (task 5.9, part 2); 360px (populated), 360px empty state (*No series yet · Add a book*), 360px with none started (*Nothing started yet · All 5 series*, task 5.9c), 834px (*Series* current on the rail) and desktop (current in the sidebar) frames, then the series' own page (task 5.9, part 2): ‹ Series, the name, author, `read / total`, a `--ready` meter and 2.2c's follow control, its books in order with status and dates, *Next up* on the next unread, a grey gap row (*#6 not in your library · Add*, its *Add* opening By hand with the series and the number filled, the `add` screen's frame, task 5.9b, TASK-142) and a fractional position (*#4.5*) as a book; 360px, 360px with no books (*No books in this series yet · Add a book*), 834px and desktop (count, meter and follow in the rail) frames; every other place a series name prints in `blist`, `bdash` and `bookdetail` links here (task 5.9, part 3, TASK-125); the list frames carry the *Series · Universes* tab row under the title (*Series* current, `aria-current="page"`, each with its count in mono), the empty state's too (task 5.11b, TASK-162) | 5174–5412 |
| `universes` | Universes (task 5.11b, F-20; D-42, D-43, D-90, D-118): every universe you have books in on one page, reached from the *Universes* tab beside *Series* (the tab row on both lists; no books nav item, *Series* stays current on the rail and sidebar); each row its name, `read / total` in mono from `universe_progress`, *N series · Reading* (*Tracking*; *On hold* once part-read; no follow, no word) and a `--ready` meter, a link to the universe's page with a chevron; opens on *Started* with *Started 4 · All 5* as real chips (`?show=all`), in progress first, then not started, then complete; 360px (populated), 360px empty state (*No universes yet · Calibre sync*, naming Calibre's `#superseries`), 360px with none started (*Nothing started yet · All 5 universes*), 834px (*Series* current on the rail) and desktop (current in the sidebar) frames | 5415–5500 |
| `progress` | Progress (task 5.12, F-69; D-108, D-109, D-118, D-119): everything you are in the middle of and everything completed, books and comics on one page; two tabs, *In the middle of · Completed*, each with its row count, and the chips *All · Books · Comics* (the tab and the chip in the URL); each row the medium's glyph, the name, the kind as a grey badge, `read / total` in mono, a `--ready` meter (a track draws none, D-29) and the next thing (*Next: Wizard and Glass*) or the finish's month (*finished Mar 2026*); rows nest (a series under its universe, a subseries under its series); *On hold* a collapsed group with its count, closed and open; a row with no page yet (a subseries, a track) is text, not a link; the empty *In the middle of* (*Nothing in the middle.* **Open the Library**); phone (360: In the middle of with *On hold* closed and open, Completed, empty), 834px (*Progress* current on the rail, after Inbox) and desktop (current in the sidebar) frames; checked against the mediums review by task 6.21 (TASK-137): its books and comics rows are held as drawn (STYLE_GUIDE §17.8; E9's other media are 8.8, 9.6 and 10.3's) | 4884–4970 |
| `author` | Author and universe pages (task 5.11, F-20; D-42, D-43, D-90, D-117, D-118): ‹ Library, the name and its kind, `read / total` in mono from `author_progress` / `universe_progress`, a `--ready` meter and 2.2c's follow control (*On hold* on something part-read; *Not following* deletes an author's row and stores a universe's `off`); an author's books by published year, the year in mono and where each belongs below the title, *Next up* on the earliest-published unread; a universe's books *By series* (one group per series, headed by its name as a link to the series' page, the books in no series last under *Not in a series*) or *In order* (universe positions, each row naming its series); an author at 390px, 834px and desktop (count, meter and follow in the rail), a universe by series at 390px, 834px and desktop and in order at 390px, and an empty universe at 390px (*0 / 0*, an empty meter, no control, *No books in Grishaverse yet · Calibre sync*) | 5119–5335 |
| `thisorthat` | This or that: the finish's toast with *Rank it in 2026* first, above *Now reading* and *+N · Follow…* (the note, task 6.24, TASK-144); the sorter sheet over the Library, *Which did you like more?*, the read being placed (*Just finished*) beside a ranked one (*#17*), each card a button, the mono *Pick 1 of at most 6*, grey *Skip*, the held toast above it; an empty year's *Make it #1*; *Rank it* on Top books' *Not ranked yet* rows (dark); 360 frames (task 3.4b, D-101, TASK-077); 834px frame, the sorter over the Library (task 6.24, TASK-146; E13) | 4999–5081 |
| `top` | Top books; every year with a finished read in the select, then *No year*; *Best of 2026 so far*; the top ten, the divider (*Beyond the top ten*), the rest of the ranks, then *Not ranked yet*, none collapsed, each row with its handle and ⋯ (task 3.4b, D-122); *Rank it* on a *Not ranked yet* row is drawn in `thisorthat`; each row's place line links its names, the drag the handle's alone (task 5.9b, TASK-141); 834px frame (task 6.24, TASK-146; E14) | 5626–5759 |
| `releases` | Coming out (task 5.7, D-35): *Out now*, then a group per month, then *No date yet*; each row a cover, title, author and place, the date in mono, **Got it** and the row's `⋯` (*More for* and the title, 44px), whose one item *Remove* is grey, never `--danger`, and soft-deletes the book with an Undo toast, *Removed* the title *from Coming out* (task 5.7b, TASK-159, D-185); 360px (populated), 360px empty state (*Nothing coming out · Add a book*), 834px (*Coming out* current on the rail) and desktop (current in the sidebar) frames; each row's place line links its names (task 5.9b, TASK-141); *Add a book* beside the heading on the populated frames (grey, `btn sec`), and the empty state's *Add a book* a button, both opening Add books as a sheet on *Coming out* (task 5.28, TASK-175) | 5451–5554 |
| `parked` | The parked review (task 5.15, D-105, F-66; drawn before it is built, TASK-111): *Parked*, a grey *Last reviewed …*, then *Books* with every parked book, the one parked longest first, each a cover, title, author and place and *Parked 7 months*, with three grey verbs, **Keep parked**, **Plan…** (2.3's picker) and **Unlisted**; a book parked mid-read has **Pick it back up** in place of *Plan…*; a kept row folds to its title and *Kept parked*; **Done reviewing** ends the list. 360px (populated, the verbs wrapped under the text at 44px), 360px empty state (*Nothing parked. · Open the Library*), 834px and desktop frames (the verbs at the row's end, 32px; nothing current on the rail or the sidebar: no nav item); each row's place line, and the Plan… picker's header, link their names (task 5.9b, TASK-141) | 5646–5743 |
| `search` | Search | 5557–5667 |
| `stats` | Stats | 5671–5918 |
| `capture` | Quick capture; when the parked review is due, a *Parked review* row heads *Unresolved* (*3 parked · due since 15 Oct*, **Review** linking to `parked`), counted in the heading (task 5.15, D-105), and above it, while the next quarter is due to be planned, a *Plan Q1 2027* row (*starts 1 Jan*, **Plan** linking to `plan`, 44px on the phone) counted too; phone, a tablet frame (new) and desktop (task 5.34, TASK-212, D-210); then, three more frames (phone, 834px, desktop), a *Close Q4 2026* row (*2 books left to decide*, **Review** opening the review's sheet, 44px on the phone) heading *Unresolved*, above the plan's (task 5.35, TASK-214, D-210) | 6110–6217 |
| `watchlist` | Watch dashboard | 6023–6276 |
| `franchise` | Franchises | 6279–6405 |
| `watchadd` | Search and add | 6408–6534 |
| `bookdetail` | Book detail — a sheet, not a hover; *Listen next* in *Your record*, under *Planned for*, with *Queue to listen* (task 5.14, F-59); *Park* after *DNF* on *Your record*'s status control, grey (task 5.15, TASK-109); an *Owned* line with *Paper* and *Audiobook* toggles, and *Notes* with *Edit*, edited in place with *Save* and *Cancel* (task 3.5b, TASK-118); *Move* on *Planned for* and *Edit* on *Shelves* open their sheet in place of the book's, with a back control naming the book (D-34), and a third phone frame draws *Edit*'s: every shelf a toggle, each saving with an Undo (task 3.5b, TASK-119); the author under the title, the place line and the *Series* fact link to their pages, underlined (task 5.9, part 3, TASK-125); 834px frame, the book sheet over the Library (task 6.24, TASK-146; E12) | 6957–7179 |
| `titledetail` | Show detail — seasons | 6700–6846 |
| `settings` | Settings; *Data* gains a *Calibre* row, *Last synced 14 Nov*, a link to the Calibre page (task 4.4, D-133); a *Parked* group under *Reading pace* holds *Review parked items: Monthly · Quarterly · Never*, Quarterly chosen by default, the label above the control on the phone and beside it on desktop (task 5.15, TASK-110, D-105); the steppers on `--sunk` with no inline background, *Minutes a day* typed and *Words a minute* held (task 6.24, TASK-146; E11); 834px frame, *Reading pace* and *Appearance* side by side (E17); *Appearance* gains *Start on* (*Last used* ▾, a dropdown chip) after *Show covers* in all three frames (task 6.25, TASK-147, MR-D7, D-178); *Plan* under *Parked* in all three frames: *Open the next quarter*, *2 weeks before it starts*, a stepper 0–12, with a notes entry (task 5.34, TASK-211, D-210) | 7331–7517 |
| `calibre` | Settings → Calibre (task 4.4, D-133): the sync log, every run newest first as a disclosure (its Eastern date and time, *n in · n out · n waiting*; the newest open, its details by book: came in (a created book's author followed by *new author*, grey text, when the run created that author, task 4.6b, TASK-139), went out *from → to*, waiting with *Merge* and *Keep separate* on the newest run's near spellings (task 4.6, D-87: grey, 44px on the phone, the pressed one outlined, *Merged* / *Kept separate* beneath; one waiting, one decided), gone, skipped, skipped columns *missing, or held until the books cutover*); *Not in Calibre* collapsed; the empty state (*No sync yet*, no button) and the error state (grey ×, *Try again*, never red); phone and desktop frames; 834px frame, *‹ Settings* above the title (task 6.24, TASK-146; E16) | 7517–7626 |
| `telescope` | Telescope — floor, overflow, two-rail, empty, dense | 7056–7389 |
| `tracks` | Tracks | 7390–7436 |
| `queue` | Comics Up next (queue), Done → Stopped, empty queue | 7437–7501 |
| `path` | Why blocked? and unlock preview | 7502–7554 |
| `issuedetail` | Issue detail — sheet | 7555–7603 |
| `krakoa` | Run detail — 641 issues, minimap, copy menu | 7604–7654 |
| `batch` | Batch sheet; its stepper on `--sunk`, redrawn from E11 (task 6.24, TASK-144); its undo toast in the two-line form with the 2px countdown bar (roadmap 1.2, 1.8b). The 834px thumb bars of every screen are 48px controls with 12px above and below (D-78) | 7655–7700 |
| `session` | Reading sessions | 7701–7753 |
| `dashextras` | Dashboard extras — tonight, since, inbox, timer chip | 7754–7801 |
| `states` | Offline, loading, empty, metadata pending, all read here, covers in a row | 7802–7910 |
| `apistates` | Live-API states — loading, rate-limited, error | 7911–7968 |
| `rebalance` | Rebalance sheet and the settled stretch year, on Plan (task 2.7); 834px frame, the sheet over Plan (task 6.24, TASK-146; E15); the quarter you're in on Plan with its pace line, kept and not, and the sheet on the quarter (task 5.27, TASK-174) | 8542–8608 |
| `planmonth` | Plan rail — estimates, stacks, drag (month retired, D-38) | 8022–8071 |
| `watchempty` | Watch — first run | 8072–8117 |
| `palette` | Ctrl K — search and verbs | 8118–8168 |

### Viewport frames (roadmap 1.8)

The sidebar's **Phone · 360 · 834 · Desktop** toggle picks the frame. `home`, `spine`,
`bdash` and `status` carry all four; every other screen has a phone and a
desktop frame only, so the 360 and 834 views of those are empty.

- **360** (`data-w="p360"`): the phone frame at 360px. The media bar fits
  *Ledger · Comics · Books · Watch* and the search icon with *Watch* untruncated.
  The search icon is a drawn magnifier, never U+26B2.
- **The tab row** (task 2.2i, D-120), on the phone and 360 frames of `home`, `runs`,
  `addsearch`, `bdash`, `status`, `blist`, `add`, `capture` (the Inbox screen),
  `watchlist` and `settings`: below 768px, under the media bar and sticky with it,
  the medium's enabled items then *Inbox*, 44px tall, the current one by weight and
  underline. `bdash` draws every books item on, past the frame's edge, because the
  row scrolls sideways; `capture` and `settings` draw the last medium's items.
- **A stepper's number is typed or held** (task 2.0b, D-123), in the `settings`
  frame: the number is a button named for its row (*Edit minutes a day*) and a tap
  swaps it for a numeric input of the same width and height; *Minutes a day* is
  drawn with the input open (brand outline), the other two closed. Holding − or +
  repeats. `design/STYLE_GUIDE.md` § 9 follows from the design tool.
- **834** (`data-w="tab"`): the tablet. The 72px navigation rail replaces the
  top bar (the media switch, the medium's items, Inbox with its count, Search
  and Settings at the foot; each item a 56px target, an icon over an 11px
  label), one column with 32px padding, the 40/44 Newsreader title and a 48px
  thumb bar spanning the column. The bodies follow the feel pass (STYLE_GUIDE
  § 14.5, Feel Review § 10c; roadmap 1.8e). `home` matches
  `design/screenshots/tablet/` in arrangement at the wider 834 column: the
  horizontal hero around a 150 × 225 cover, *Since Tuesday* | *Also reading*
  in one row, a five-cover shelf with a 16px gap, the horizontal telescope at
  W = 612 with its ladder in three columns, and *Ready when you are* | *2026 so
  far* below it as two columns, 1.5 : 1. `bdash` follows the books feel pass
  (§ 4, desktop § 11c) the same way: the horizontal hero, *Up next in Q4*, the
  *This quarter* strip, and *On deck* | *2026 so far* below. `spine` and
  `status` keep their bodies, because § 14.5 names nothing for them beyond the
  rail, column and thumb bar; the run detail's own redraw is 4.3 (the art band)
  and 2.5b (the telescope above the spine). Covers are the neutral placeholder
  until 4.3.

Average screen is ~120 lines / ~12KB — reading one instead of the whole file
is a ~20x cut for the single most common lookup in this repo (every task in
`docs/05-roadmap.md` that touches a screen references this file).

If you add a 41st screen, give its `<section>` a `data-id="..."` like the
others and add a row here — the id is all `scripts/screen.*` needs; the line
numbers are decoration.

## Sept 2026 audit pass (`UI_AUDIT_REPORT.md`)

Every audit item is either in `mockups.html`, in the docs, or listed under
*Not shown* below with the reason. IDs are the audit's `UX-C##` / `UX-E##`; each
is folded into the `docs/05-roadmap.md` task it belongs to.

### Drawn in `mockups.html`

| Audit | Where |
|---|---|
| C01 | `.emeter` on every era and block meter, so `.frame[data-w="desk"] .bar{display:none}` no longer hides them |
| C02–C07 | `telescope` (five variants) and the regenerated telescopes on `home` and `watchlist`: floor, overflow stubs, read segments, computed ticks, `42 / 381 · #141` labels, 11.5px text, focusable cells, `<desc>`, ladder `role="list"`, two-rail, empty, 641-issue |
| C08–C10 | Five-state badges everywhere; `reading` carries no prerequisite badge; phone and desktop telecard match; frontier tile and run-list switch (*Show 27 hard-blocked*) |
| C11 | Telecard foot row: unnamed X-Men block 3 with **Name it** |
| C12–C13 | One phone media bar; per-medium sidebar with Inbox, neutral icons and the sync pill |
| C14 | `tracks` |
| C15 | `moveplan` on 760k figures with an amber over-capacity preview |
| C16–C17 | `rebalance` (four peers, settled state); legacy red classes deleted |
| C18–C20 | Plan-rail blocks are buttons (`bdash`, `plan`, `planmonth`); estimated treatment; stack buttons; legend tag (C20's month view retired, D-38) |
| C21 | Spine: era buttons, collapsed finished era, named `.chk`, hint hidden on rows read here, `+N` button |
| C22 | `issuedetail` |
| C23 | Thumb bars lead with the mark verb; 44px buttons; `batch` behind **+ batch** |
| C24 | `batch` |
| C25 | Status tablist; comics Up next queue, keyboard-operable handle, row menu, Ready-not-queued, Stopped (`queue`) |
| C26 | Andor is mid-show everywhere; one hue per franchise; neutral genre chips |
| C27 | `watchempty` |
| C28–C29 | `DIAGRAMS §8b`, `data model 2.5b`, `etl/views.sql` (`run_state`, `run_read_segments`); `show_progress.dropped` is specified in roadmap 8.1 because the tables do not exist yet |
| C30–C31 | Bulk count fixed (9, not 42); insertion preview on `bulk` and `addsearch` |
| C32 | `apistates` |
| C33 | Sync pill in the desktop sidebar; offline strip on the phone (`states`) |
| C34 | Skeletons (`states`) |
| C35 | Metadata-pending treatment (`states`) |
| C36 | `session`, linked from Settings **14 sessions** |
| C37 | Tokens: `--faint #606979`, `--faint-deco`, `--blocked #8a560c`, dark `--faint`, checkbox ring, `--rule-2` (see the contrast note below) |
| C38 | `h1`, `.more` links, stretched-link rows (`article.row > a.row-link`), ARIA roles on chips, segmented controls, `.opts`, steppers and switches, SVG colours as classes or `style` |
| C39 | Volume map "67 rules · 61 series"; master-list note |
| E01 | Annotated only (see *Not shown*) |
| E02, E03, E13, E23 | `krakoa` and the spine era chips, copy menu, time to finish |
| E04, E05 | `path` |
| E06, E07, E15 | `dashextras` (tonight, timer chip, since-last-visit, inbox chip) |
| E08 | **Adopt 2 prior reads** in the spine hero |
| E09, E14 | Saved views on `runs` and `blist`; **Fits Q2 · 56k** and **Pick one** on `blist` |
| E10 | `palette` |
| E11 | Density row in Settings |
| E12 | Ghost block and `dropdelta` readout in `planmonth` (desktop) |
| E16 | Watch in the Quick capture kind control |
| E17, E18 | **Watched through** stepper and **Start S1**; franchise toggle above the tree, linked rows |
| E19, E20 | Empty slates in `states` and `queue`; toast is a live region |
| E21 | Medium accents on the tab underline and a `.unit` badge beside each dashboard `h1`; `--g1`–`--g8` genre family. Accent hexes are provisional until 6.9 |
| E22 | Rail captions: *Track rail · prerequisite order*, *Franchise rail · release order* |

The AI review screen has the diff-view columns (Kind · Change · Why · Check ·
Decision) as a real grid on the desktop frame.

### Not shown, and why

One line each. None is silently dropped.

1. **Rail scrubbing (E01).** Drag or arrow-key movement along a telescope rail is an interaction; a static file cannot show it. Specified in roadmap 2.5 (`role="slider"`, release navigates to `#p-[ordinal]`).
2. **Drag-and-drop reorder, keyboard lift/move/drop (C25, E12).** Same reason. The lifted row, announcer text and open menu are drawn as states; the sequence is a roadmap 1.10 test.
3. ~~Scroll-snap behaviour of the month view (C20).~~ Retired with the month view (D-38).
4. **Real `<button>` elements for chips, segmented controls, `.opts` and switches (C38).** The mockup's CSS targets `span` and `b`, so they carry `role`, `aria-pressed`/`aria-checked` and `tabindex` instead. Production must use real buttons (roadmap 1.8); the axe check will fail otherwise.
5. **The estimated-count `~` on plan *rows* and the master-list `.rm` value (C19).** Drawn on rail blocks, the legend, the Words field and the metadata-pending frame; rows reuse the same prefix but the existing row markup was not regenerated. Built on `/books/plan` (task 2.10: `~65k` on its rows, the rail and the Library's `.rm`); the mockup's rows are still not regenerated.
6. ~~**Empty slates for the books and watch status tabs.** Only comics is drawn; the copy for all nine is in design §14 and differs by wording, not layout.~~ Comics and books are drawn (task 1.9, the second `states` frame, *Status*: *Nothing in flight. Books you start land here.* **Open To read** · *Nothing planned. The plan starts empty; nothing is added for you.* **Plan a book** (task 2.3; was *Add a book*) · *Nothing finished yet. Finished books land here, by year.* **Go to In flight**); Watch's three wait for 8.8, and differ by wording, not layout.
7. **Phone sync pill inside the media bar (C33).** The bar is at its width limit, so the offline state is a strip beneath it. Decision recorded in `states`.
8. **A "read elsewhere" *segment kind* in the data (C04).** Drawn in the telescope. `etl/views.sql` cannot compute it until task 0.8 makes `issue_progress` per placement; `run_read_segments` documents the change.
9. **`show_progress` with `dropped` (C28).** Documented in `data model 2.5b`, `DIAGRAMS 8b` and roadmap 8.1, and stubbed as a comment in `etl/views.sql`, because the watch tables land with task 8.1.
10. **The measured checks (C37, C18, C02).** Contrast, 24px targets and 14px cells are tests in roadmap 1.8, 2.2 and 2.5. Contrast was computed once while building the mockups: `--faint` as the audit specified it (`#6f7888`) was 4.45:1 on `--surface` and 3.9:1 on `--page`, so it is `#606979` here.
11. ~~**The dark theme of the new screens** was not reviewed.~~ Closed by task 1.8a (UX-X04): the dark phone and desktop frames of `telescope`, `queue`, `planmonth`, `rebalance`, `path`, `session` and `palette` are captured in `design/captures/1.8a/`, listed under *Oct 2026, feel pass* below.
12. **Batch and rebalance for other media.** Batch on books reads *Log pages*; watch has no batch. Described in the notes, not drawn.
13. **Figures on the tracks, path and session screens** are illustrative, not the seed.
14. **The credits line on `addsearch` result rows** (*Walter Simonson · Sal Buscema*). Search results carry no credits: they arrive with enrichment (0.7, 4.1), so task 1.3b draws each row with its label, cover date and *in N runs* only.
15. **The books review after *Check N lines* on `add`, and what `add` does not draw.** The mockup ends the paste half at *Check 3 lines*; the review that follows is the `bulk` screen's, unchanged: the same five-column rows, with books' checks (*in library*, *new*, *similar 0.78*) and decisions (*Skip*, *Add · Drop*, *Create new · Use that · Drop*), and *Add N books* in the sticky bar. Since 1.4c (TASK-008, PR #77) the drawn layout is back: *Search · Paste a list · By hand* first, then *Add to*, then the search, with *Or paste a list* under its results on a phone and beside them from 1024px on the full page; *Paste a list* shows the paste alone and *By hand* the form alone (title and author required; series, #, pages and words optional), neither of which is drawn. From Books it opens as a sheet, one column at every width. On the full page the title, the control and *Add to* span both columns, because *Add to* governs the paste too; the desktop frame draws them over the left column only. Two more differences from the frame: the paste lede reads *Matched against your library first. You confirm anything ambiguous.*, without naming a book API (as drawn since 1.4f, which also changed the search lede to *then Hardcover*), because the paste check asks only your library (owner, at TASK-008's plan gate); and a result row has its *Add to <destination>* button only, the secondary *Year or quarter…* arriving with 2.3's picker. *Add N books* adds to *Add to*'s destination and pushes an undo; on the full page it then goes to the master list's *To read* (owner, PR #76), and in the sheet it closes it.
16. **The tab row on the other phone frames (task 2.2i).** Every screen below 768px has it, but only the screens its items open are redrawn (*The tab row*, above): the rest keep the media bar alone, and the row sits under it the same way. The row's sideways scroll, and the current item scrolled into view, are interactions a static frame cannot show; `test/e2e/tab-row.spec.ts` holds them.
17. **The Library's genre chip row (task 4.5, D-98).** Built, not drawn: the chips are the top-level genres the books have in Calibre (else the workbook's), most books first, grey with text, in one row named *Genre* that scrolls sideways without the page (44px on the phone, 28px from 768px). A row's genre is the last segment of its deepest Calibre path (*Romantasy*). The mockup's master list still draws a fixed set; `test/e2e/library-genres.spec.ts` holds the built row.

## Review M pass, 2026-09-24 (`docs/review/M-findings.md`)

| Finding | What changed |
|---|---|
| M-01 (D-24) | `--t2` fuchsia, `--t3` lime, `--t4` gold, `--m-books` cyan, `--m-watch` pink, both themes, here and in `globals.css`. `npm run test:tokens` keeps every identity hue ΔE2000 ≥ 15 from ready/blocked/danger |
| M-02 | `--on-brand`, `--on-ready`, `--on-danger`, `--on-muted`, `--toast-link`: dark text on dark-mode fills; no `color:#fff` on a control |
| M-03 (D-25) | Thumb-bar note rewritten; search slot named and added to `queue` and `batch`; `krakoa` desktop gains the bar |
| M-04 | `◐ 42 / 381` on the `home` telecard and `spine` hero; `⊘ N runs first` on `search` |
| M-05 (D-26) | `.meter` fills `--ready` everywhere; `.meter.rg` removed; shelves note |
| M-06 | *room*, *stated* and *ok* badges grey; the `moveplan` preview neutral |
| M-07 | `bdash`, `plan`, `planmonth` rails are one markup: `button.qb`, `.over`, `.un`, `--hue`; one hue per book; fifth lane and footer badges on `planmonth` |
| M-08 | `home` Up next rows use the queue's `button.drag` and `⋯` menu; `top` handles are buttons |
| M-09 | `spine` note: no hint on a row read here |
| M-10 | `krakoa` and the dense telescope name the issue (*X-Men #8*), not the ordinal |
| M-11 | `states` empty dashboard: *Pick from 41 ready runs* when the queue is empty too |
| M-12 | Desktop `home` lede no longer repeats the catalogue total |
| M-13 | `blist` second frame: *Finished* — Today · Pick a date · Year only · No date |
| L-01…L-07 | Scrim literal; named `.chk`, close and segmented controls; `status` medium; `addsearch` desktop preview; `moveplan` chips and *Accept*; queue toast and *Stopped*; `bdash` third frame for 2.8 (now on `plan`, task 2.2) |
| D-28, D-29 | `watchadd` second frame: TMDB error → *Save to inbox*; `tracks` and `stats` draw each track as a row of its blocks |
| Out of horizon | Watch genre chips grey; *Start S{n}*; watch telescope titles; TMDB attribution on `watchlist` and `watchadd`; stats and shelves notes |

Item 11 above is now partly covered: `test:tokens` checks dark-mode token contrast, and the dark captures of `home`, `bdash`, `watchlist` and `blist` were reviewed.

## Oct 2026, spine v2

Five additions to the run detail, from a comparison with another reading-order app. The specs are in `STYLE_GUIDE.md` §5.1 and §9, and the departures are D13–D15. The tasks are in `docs/05-roadmap.md`.

| Addition | What changed | Where |
|---|---|---|
| Ordinal gutter | A leading mono column with the placement's ordinal (`42`), in `--brand-ink` on the next row; `aria-hidden`, with the ordinal in the row's name; rows carry `id="p-42"` | `spine` (both frames), `krakoa`, `states`; roadmap 3.6b, 2.5 |
| Hide read | A neutral chip beside the era chips (on: phone `spine`, both `krakoa` frames; off: desktop `spine`); a dashed `+3 read · Show` stub per hidden stretch; the *All 381 read in this run* slate | `spine`, `krakoa`, `states`; roadmap 3.6c |
| Real covers | 28×42 row covers (D13) mixed with the text fallback; a loading skeleton; a cover-states frame (loading, loaded, none, pending, reduced data); `krakoa`'s tile now shows the issue number (D14) | `spine`, `krakoa`, `states`; roadmap 4.3 |
| Release date | A grey mono `Mon YYYY` column on the desktop rows only; *Dates* (cover date, publication date) in the issue sheet | `spine` (desk), `issuedetail`; roadmap 3.6b, 3.5 |
| Next-issue strip | A tonal well in the hero above *Resume #141*: cover, *NEXT · 42 / 381*, the label and its note; the fully read hero in `states` | `spine` (both frames), `states`; roadmap 1.6 |
| Considered, not adopted | A per-row outbound *Read* button and a condensed display face | `STYLE_GUIDE.md` §12 |

## Oct 2026, feel pass (D-40)

The feel pass is drawn in `design/Ledger Feel Review.dc.html`, not here, and every frame is also a PNG in `design/screenshots/` (palette 1c, dark and light; phone, tablet and desktop). Where it draws a surface it beats this file on layout and copy (D-40 amends D-31), so these frames are **superseded until their task redraws them** from the feel pass, in the same PR (standing rule 6). Its covers are striped placeholders; the redrawn frames use the neutral placeholder until 4.3.

| Frame here | Superseded by (Feel Review) | Redrawn by |
|---|---|---|
| `home` | §2 comics, §3 the mark, §11 desktop (the 834 frame is already redrawn, roadmap 1.8e) | 2.4 (with 1.10's shelf and 1.8b's mark; 1.8 for the desktop shell) |
| `states` (empty dashboard) | §10a *All caught up* | 2.4 |
| `bdash` | §4 books, reading and *Between books*, §11 desktop (the 834 frame is already redrawn, roadmap 1.8e) | 2.2 (**redrawn**, TASK-049); the past-capacity strip, 2.2b (**redrawn**, TASK-051); 2.2d adds *Next in* and *Or keep going* (TASK-050) |
| `watchlist` | §5 watch (open questions: roadmap 8.7) | 8.7 |
| `spine`, `krakoa` (hero only) | §6 run detail (art band, telescope above the spine) | 4.3 (band), 2.5b (telescope) |
| — (new) | §7 run complete, §10b block complete, §11 desktop | 2.12 |
| `dashextras` (*Since Tuesday* line) | §2 (*Since Tuesday* is a cover stack in the hero) | 2.4 |

Unchanged: every other frame, the spine rows (28×42 covers, SG-D13), and the five-slot order. The token blocks in this file already carry palette 1c, and its font link loads IBM Plex Sans, Plex Mono and Newsreader.

### Task 1.8a: dark captures and the redraw

The mockup re-rendered on the current tokens (palette 1c), with the control-state matrix, the 11px floor, the `--faint-deco` control outlines (D-71), `--sh-1` on the telecard and the dark `--rule` rings (STYLE_GUIDE §4.1, §7). Captures of each whole screen section, dark theme, in `design/captures/1.8a/` (a phone file shows every phone frame of that screen side by side):

| Screen | Phone | Desktop |
|---|---|---|
| `telescope` | `telescope-phone-dark.png` | `telescope-desk-dark.png` |
| `queue` | `queue-phone-dark.png` | `queue-desk-dark.png` |
| `planmonth` | `planmonth-phone-dark.png` | `planmonth-desk-dark.png` |
| `rebalance` | `rebalance-phone-dark.png` | `rebalance-desk-dark.png` |
| `path` | `path-phone-dark.png` | `path-desk-dark.png` |
| `session` | `session-phone-dark.png` | `session-desk-dark.png` |
| `palette` | `palette-phone-dark.png` | `palette-desk-dark.png` |

## Nov 2026, mediums review (D-177)

The second design review is drawn in `design/MR-Main.dc.html` and the sixteen `design/MR-*.dc.html` boards beside it, not here, and every frame is also a PNG in `design/screenshots/mediums-review/` (dark and light; phone, tablet, desktop and spec). `design/MR-Handoff.dc.html` and `docs/design-briefs/2026-11-mediums-handoff.md` map each frame to its screen. Where the review draws a surface it beats this file on layout and copy (D-177, as D-40 did), so these frames are **superseded until their task redraws them** from the review, in the same PR (standing rule 6). Its covers are striped placeholders and its figures sample data (D-7).

| Frame here | Superseded by (Mediums-Review) | Redrawn by |
|---|---|---|
| The phone media bar and tab row on every phone frame | A5–A7, `MR-A-Navigation-1`: the medium button, the *Switch medium* sheet, search left of the gear, *Activity* after *Progress* (D-178); redrawn (task 6.25, TASK-148): every phone bar reads *Ledger* · the medium button · search · the gear (a screen under no medium names the one its screens follow), and every tab row ends with the divider, *Inbox* (count) and *Progress*; the sheet itself stays A6's (its *Now* lines and counts are a later item), *Activity* waits for 6.17, and the phone frames drawn without a tab row before 2.2i still have none | 6.25 |
| The tablet rail and the desktop sidebar and icon rail on every 834px and desktop frame | A8–A10, `MR-A-Navigation-2` (D-178); redrawn (task 6.25, TASK-149): every 834px rail's `--sunk` well names every medium (the frame's own the raised pill), books' rails list A8's nine screens, and every rail ends with Inbox (count) and Progress before Search and Settings; every desktop sidebar has *Search · Ctrl K* under the wordmark, *Media* with the frame's medium open and its screens nested under it (the others one-line links) and *Across media* (Inbox, Progress), and a screen under no medium opens Comics, as the app does. The desktop `bdash` headers drop their *Search* verb (MR-D4) and the dashboards' thumb bars their search slot (MR-D2, which TASK-148 left drawn): search is in the bar, the rail and the sidebar. No frame here draws the 1024px icon rail, so A10 stays its drawing; *Activity* waits for 6.17 | 6.25 (**redrawn**) |
| `palette` (phone) | F16, `MR-F-Unbuilt-2`: search from the phone bar; the bar's search button redrawn (task 6.25, TASK-148) as the palette's opener (`aria-expanded`) | 6.1 (the bar's search button: 6.25, **redrawn**) |
| `watchlist` | B1–B6, `MR-B1-Watch-dashboard-1`: the season as the unit, no Reorder, franchise → seasons (D-179) | 8.7 |
| `watchempty` | B27, `MR-B2-Watch-screens-2` | 8.7 |
| `status` (watch notes), `states` (watch's empty slates) | B7–B15, `MR-B1-Watch-dashboard-2` | 8.8 |
| `titledetail` | B20–B24, `MR-B2-Watch-screens-1`: film, show and season sheets; a stale *Where to watch* | 8.4 (*Where to watch*, *Check for new seasons*: 8.9) |
| `watchadd` | B25–B26, `MR-B2-Watch-screens-2`: *Watched through*; the TMDB error as a grey × with *Save to inbox* | 8.2 |
| `franchise` | B28–B29, `MR-B2-Watch-screens-2` | 8.5 |
| — (new) the watch list and saved views; shelves; the person page | B16–B19 · B30, B18 · B31 | 8.3 · 8.6 · 8.10 |
| — (new) music | C1–C20, `MR-C-Music-1`, `-2` | 9.0 (the mockup frames), then 9.2–9.7 |
| — (new) games; `settings`' *Your platforms* | D1–D18, `MR-D-Games-1`, `-2` | 10.0 (the mockup frames), then 10.2–10.6 |
| `bdash` (*where the book sits*) | E1–E6, `MR-E-Review-1`: the kind keys, an indent per level, fixed meter and count columns (MR-D19) | 6.21 (**redrawn**, TASK-137) |
| `blist` (phone) | E7, `MR-E-Review-2`: *Owned* and *Sort* as dropdown chips, the genre row (MR-D20); redrawn (task 6.24, TASK-145) at every width, with the chips' words *Owned: Any* and *Sort: Length*; E7's *Genre ▾*, *All genres* and genre counts are not built | 6.24 |
| `status` (books *Listen next*) | E8, `MR-E-Review-2`: *Remove from Listen next* grey (MR-D16); redrawn (task 6.24, TASK-144), with `status`' *Finished* toast capped as `finishoffer` draws it | 6.24 |
| `finishoffer` | E10, `MR-E-Review-2`: one *Now reading* chip and *+N · Follow…* (MR-D17); redrawn (task 6.24, TASK-143), with the *Follow…* sheet's *Keep going?* frame E10 doesn't draw | 6.24 |
| `settings`, `batch`, the books finish sheet (the stepper) | E11, `MR-E-Review-2`: typed and held, on `--sunk` in sheets too (MR-D18); `batch` and the finish sheet's year stepper redrawn on `--sunk` (task 6.24, TASK-144; the base `.stepper` rule); `settings`' frame redrawn (task 6.24, TASK-146): the steppers on the base rule, *Minutes a day* typed, *Words a minute* held with a 1.5px `--brand` ring; the app's `Stepper.tsx` draws no ring yet (6.24b) | 6.24 (**redrawn**) |
| `bookdetail`, `thisorthat`, `top`, `rebalance`, `calibre`, `settings` (new 834px frames), and `moveplan` by their rule | E12–E17, `MR-E-Review-3`: the sheets 640px wide and centred over the content column, the lists in the 32px column; redrawn (task 6.24, TASK-146). `settings` keeps every row its phone frame has, laid out as E17; E17's *Start on* is drawn by 6.25 (TASK-147), *Spotify* is left for 9.x, *Your platforms* for 10.0, and *Review parked items, every medium* for 8.8, 9.3 and 10.3 | 6.24 (**redrawn**; *Start on*: 6.25 (**redrawn**); *Spotify*: 9.x; *Your platforms*: 10.0) |
| `progress` | E9, `MR-E-Review-2`: Progress by kind across five media (MR-D23) | 8.8, 9.6, 10.3, each as its medium joins |
| `parked`, `capture`, `settings` (*Parked*) | F1–F4, `MR-F-Unbuilt-1`: one review for every medium (D-182) | 8.8, 9.3, 10.3, each as its medium gains *Park* (D-105) |
| — (new) `/comics/releases` and the Metron check | F5–F6, `MR-F-Unbuilt-1` | 5.8 |
| `newrun` (prerequisites) | F7, `MR-F-Unbuilt-1`: *Read first* with the loop error | 3.3 |
| — (new) the volume map editor | F8, `MR-F-Unbuilt-1` | 3.9 |
| — (new) `/activity` | F9–F10, `MR-F-Unbuilt-2` | 6.17 |
| `states` (offline) | F11–F15, `MR-F-Unbuilt-2`: retrying, failed, undone while queued (MR-D22) | 6.4 |

Held as drawn (STYLE_GUIDE §17.8): `progress`, `author`, `bookdetail`, `parked`, `follow`, `thisorthat`, `top`, `releases`, `series`, `shelves`, `plan`, `rebalance`, `moveplan`, `add`, `calibre`, `states`, apart from the rows above. Every phone bar's U+26B2 or text gear is now the drawn icon, which §9 already required (6.24, TASK-146); the bar's medium button and search are 6.25's (TASK-148). The thumb bars' and fields' magnifiers are drawn too.
