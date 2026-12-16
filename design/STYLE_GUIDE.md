# Ledger — Style Guide & Data Presentation (Step 3)

**Status:** design proposal, 2026-09-30. **Updated 2026-10-05 by the feel pass** (decision D-40): palette 1c *After hours* (the owner's pick), IBM Plex Sans, Plex Mono and Newsreader, cover-led dashboards, mark-read feedback, and completion screens. The changes are folded into each section and listed in §10, with the new material in §14–§16. **Updated 2026-10-06:** desktop layouts at 1024px and up (§14.6, FP-D15…FP-D18, new layout tokens in §10). **Updated 2026-11-24 by the Mediums-Review** (design review 2): navigation for five media, watch finished, music and games designed, the post-feel-pass drawings reviewed, and the unbuilt features drawn. New material is §17; edits to §2.7, §7, §9, §14.5 and §14.6 are listed in §10. Nothing here touches `src/`. The 2026-09-30 text is kept at `design/archive/STYLE_GUIDE-2026-09-30.md`.

**Files in `design/`:**

| File | What it is |
|---|---|
| `tokens.css` | Light and dark tokens, drop-in for `src/app/globals.css`. Same names; additions are marked `+ NEW` and changed values `~`. |
| `Style Guide.dc.html` | Hub page, plus the **B specimen** in dark and light at 390 and 1000px. |
| `Telescope Spec.dc.html` | Workstream A1–A3: 7 variants × 390/1000 × dark/light, plus hover, focus and scrub. |
| `Plan Rail Spec.dc.html` | Workstream A4: quarter, settled, month and drag. |
| `Telescope.dc.html`, `PlanRail.dc.html`, `Specimen.dc.html` | The components the pages import. Geometry is computed by the real `allocate()` rule. |
| `Ledger Feel Review.dc.html` | **Feel pass (2026-10-05).** Diagnosis, palette decision aid, and phone mockups in dark and light: comics, mark-read storyboard, books (reading and between books), watch, run detail, run complete, comics all caught up, block complete, and the 768px tablet. §11 *Desktop* (2026-10-06) imports `LedgerDesktop.dc.html`. |
| `LedgerComics.dc.html` | The comics dashboard component the review imports. Mark-read is live. |
| `LedgerDesktop.dc.html` | **Desktop (2026-10-06).** 14 frames: /comics at rest at 1280 and 1024, /comics all caught up, /books reading and between books, run complete and block complete, each in dark and light, with builder notes and the desktop contrast table. |
| `LedgerNav.dc.html` | The desktop sidebar (224px, 1280+) and icon rail (64px, 1024–1279) that the desktop frames import. |
| `ledger-feel-tokens.css` | All three palettes (1a, 1b, 1c) × dark and light, in oklch. These are the reference values; `tokens.css` carries 1c as hex; 1a and 1b are in `handoff/palette-swaps.css`. |
| `handoff/` | The Claude Code package as delivered: prompt, checklist, D-40 draft, palette swaps (1a, 1b) and the contrast report. |
| `Mediums-Review` (canvas page) | **Design review 2 (2026-11-24).** `MR-Main` (summary, MR-D, MR-Q, tokens), `MR-Handoff`, and parts A–F as `MR-A-*` … `MR-F-*`, every frame in dark and light. Components in `mr.css`. |
| `screenshots/mediums-review/` | PNGs of every Mediums-Review frame: `phone/` (2×), `tablet/`, `desktop/`, `spec/`, each `{frame}-{dark,light}.png`. `HANDOFF.md` maps each to its screen. |
| `screenshots/` | PNG screenshots of every palette 1c frame: `phone/` (22 at 390 × 844, 2×), `tablet/` (2 at 768 × 1024) and `desktop/` (14 at 1280 × 900 and 1024 × 768). Its README maps each to its task. |

**Precedence.** `design/mockups.html` wins on layout and copy, and `globals.css` wins on token values. Every place this guide departs from either is listed in §12 *Proposed deviations*. The feel-pass departures FP-D1…FP-D14 (§16) were accepted by the owner on 2026-10-05, and FP-D15…FP-D18 (desktop, 2026-10-06) are adopted unless rejected; where any of them touch layout or copy they override `mockups.html`.

---

## 1. Decisions

1. **The telescope is horizontal at every width, phone portrait included.** Rails run left to right and are stacked top to bottom (TRACK, BLOCK, RUN), with brackets between them. Reasons:
   - **Gesture.** A rail is a `role="slider"` (E01). On a phone a vertical rail's drag is the same gesture as page scroll, so it either steals scrolling or never scrubs. A horizontal drag has no competing gesture.
   - **Height.** The vertical SVG took about 354px of a 806px phone viewport. The horizontal telecard rails take **150px on phone and 176px on desktop**, which moves *Also in flight* and *Up next* above the fold.
   - **Width at 360px.** The run rail is 250px wide in a 360px frame, 282px at 390 and 832px at 1000. That is enough for the X-Men track (7 × 14 + 12 = 110px minimum) and a 5-run block (82px minimum). Overflow starts at 16 cells on a 360px phone.
   - **Thumb reach.** The rails sit in the upper-middle of the card, and scrubbing is a horizontal thumb swipe, the most comfortable one-handed motion. The mark verb stays in the bottom thumb bar.
   - **Same algorithm.** `allocate()` is unchanged; only the axis changes (H becomes W).
2. **Phone portrait is the same component, not a strip variant.** The only differences are `--tele-min` 14 vs 16, rail heights 18/24 vs 20/28, the gutter 44 vs 72, and fewer inline labels (§2.4). The ladder is a 3-row list on phone and a 3-column row on desktop.
3. **Dark is the hero theme.** It uses a near-black page and tonal elevation. `--sunk` moves *below* `--surface`, so empty cells and tracks read as recessed. The only glow in the system is `--halo` on the head cell, and it means position.
4. **Cover art is a run's identity** (feel pass P1). Covers lead the Now slot, the Up next shelf, the spine rows, run detail and completion. The art is content, not colour meaning: no state is ever carried by a cover or its ambient tone.
5. **The Now slot is the one hero** (P3). It is the only large thing on a dashboard, with `--r-hero` corners. Slots 2–5 get quieter in order, and the slot order is unchanged.

---

## 2. Workstream A — Telescope

### 2.1 Geometry sheet

| Property | Phone (≤ 899px) | Desktop (≥ 900px) | Token |
|---|---|---|---|
| Frame gutter / card padding | 16 / 16 | 24 / 20 | `--sp-4`, `--sp-6`, `--sp-5` |
| Rail key gutter (TRACK / BLOCK / RUN labels) | 44 | 72 | `--tele-gutter` |
| Rail width W (390 / 1000 frame; 360 → 250) | 282 | 832 | derived |
| Tier rail height (track, block) | 18 | 20 | `--tele-rail` |
| Run rail height | 24 | 28 | `--tele-run` |
| Bracket depth (rail to rail) | 16 | 20 | `--tele-bracket` |
| Cell min (`min`) | 14 | 16 | `--tele-min` |
| Gap between cells | 2 | 2 | `--tele-gap` |
| Cell radius | 3 | 3 | `--r-cell` |
| Cell edge | 1px inset `--faint-deco` (≥ 3:1) | same | — |
| Head cell | 1.5px inset `--brand` + `--halo` | same | `--halo` |
| Focus | 2px `--surface` gap + 2px `--brand` ring | same | `--focus-ring` |
| Stub | 14 / 16 wide, `--surface` fill, 1px dashed `--faint-deco` | same | — |
| Bracket | trapezoid, `--brand` 8% fill, 1px edges `--brand` 50% | same | — |
| Head marker | 2px `--ink` line, +4px above and below the run rail, 2px `--surface` halo | same | — |
| Head pill | 20px tall, mono 11/20 600, `--brand-soft` / `--brand-ink`, 1px `--brand` ring, centred on the head and clamped to the rail | same | — |
| Ticks | 1px `--faint-deco`, minor 3px, major (every 5th) 6px, 3px below the run rail | same | — |
| Read segment | full rail height, `--ready`, outer corners 3px | same | — |
| Read-elsewhere | inset 3px top and bottom, 1px dashed `--muted`, no fill | same | — |
| Text | 11px minimum, HTML only (no scaled SVG text), mono tabular for numbers | same | `--fs-kicker` |
| Total rail block height (3-rail) | 18+16+18+16+24+3+6+3+20 ≈ **150** | ≈ **176** | — |

### 2.2 `allocate()` results (computed, 2px gap)

`h = min + count/total × (avail − n·min)`, where `avail = W − gap·(n−1)`.

| Case | Phone W = 282, min 14 | Desktop W = 832, min 16 |
|---|---|---|
| **[6, 381]** on one rail | 6 → **17.9** · 381 → **262.1** (avail 280) | 6 → **28.4** · 381 → **801.6** (avail 830) |
| Block rail [66, **6**, 381, 47, 90] (A1.2) | 36.8 · **16.1** · 145.7 · 30.3 · 45.1 | 99.2 · **23.6** · 496.4 · 75.3 · 129.5 |
| X-Men track [664, 214, 301, 268, 352, 211, 170] | 66.4 · 30.9 · 37.7 · 35.1 · 41.8 · 30.6 · 27.4 | 231.6 · 85.5 · 113.8 · 103 · 130.3 · 84.5 · 71.2 |
| 60-run block, head = run 28 (A1.3), overflow | stub **+25 · 687** (14) · 24 · 49.5 · 79.6 · 20.9 · 68 · stub **+30 · 843** (14) | stub +25 · 687 (16) · 57.3 · 162 · 285.9 · 44.6 · 238.2 · stub +30 · 843 (16) |
| Ticks, 381 issues | niceStep(381/47) = **10** | niceStep(381/138) = **5** |
| Ticks, 641 issues (Krakoa) | niceStep(641/47) = **20** | niceStep(641/138) = **5** |

In every case the heights plus gaps sum to W within 0.5px.

### 2.3 Short run vs long run: telling them apart beyond size

- **Floored mark.** A cell is *floored* when its proportional share (`count/total × avail`) is under `min`. A floored cell carries a centred 4px dot (`--muted`, or `--on-ready` over a fill), and the legend reads *• shown at minimum width*. That is data honesty: the cell is legible and tappable, and it is labelled as not to scale.
- **Intact unit.** A floored cell keeps its full edge, radius and fill, so it never reads as a hairline or a stub. Stubs are dashed and floored cells are solid.
- **Fill.** A short run that is fully read fills solid `--ready` edge to edge. A long run's fill grows from the left with its own share read (track and block cells) or as segments (run rail).

### 2.4 Label rule

Candidates are tried longest first and the first that fits is used. Fit means `chars × 5.9px (sans) or 6.7px (mono) + 12px ≤ available width`.

| Rail | Candidates |
|---|---|
| Track | `1 · Foundations` → `1`; an unnamed block: `block 3` → `3`; no block: *no block* (italic) |
| Block | `Claremont · 381` → `Claremont` → `381` |

- **Partly filled cells.** The label starts after the fill (`padding-left = fillW + 6`), so text never straddles green and grey.
- **Fully filled cells.** Text is in `--on-ready`.
- **Nothing fits.** The cell carries no text. Its name lives in the ladder, the `<title>`, the `aria-label`, and the hover or focus popover.
- **Phone.** Inline labels are mostly numbers; the ladder carries the names.

### 2.5 Overflow and stubs

- **When.** `n·min > avail`. The head cell and ±2 neighbours stay at `min` or larger. When the head is near an edge, the window shifts so 5 cells are always kept.
- **Folding.** The rest fold into at most two stubs, one before and one after.
- **Stub.** 14/16px wide, dashed, `--surface` fill.
- **Stub accessible name.** *+25 runs · 687 issues — open list*.
- **Hover and focus.** The stub shows a popover (A3.2): *+30 runs after · 843 issues · Enter opens the block list sheet*.
- **Activation.** Opens the block's run list as a sheet (the intercepted route), scrolled to the first folded run.
- **Ladder.** The ladder's BLOCK row shows `run 28 of 60`.

### 2.6 Segments, head and verb

- **Read state is run-length segments.** Green means read here. A gap means unread. A dashed inset box means read in another run.
- **Worked example.** Ordinals 1–41 and 44–47 are green. Ordinal 42 is the head. Ordinal 43 (**#142**) is a dashed box inside a gap: read elsewhere, unread here.
- **Head label.** On both the rail and the ladder it reads `42 / 381 · #141`, ordinal first and label second.
- **Mark verb.** It always names the label: `Mark #141 read`, `Mark X-Men (2019) #8 read`, `Mark Black Panther (1998) #15 read`.

### 2.7 Variants

| Variant | Rule |
|---|---|
| **3-rail** (A1.1) | TRACK, bracket, BLOCK, bracket, RUN, ticks and head pill, legend, then the ladder (3 rows). |
| **2-rail** (A2.1, `data-rails="2"`) | The BLOCK rail and its bracket are removed. TRACK brackets straight to RUN with **the same bracket depth, cell height, gap, radius, tick rule and type** as 3-rail, so the component reads as shorter, not broken. The track rail's last cell is the italic *no block* group holding the 9 block-less runs, and it is the head cell. The ladder drops its BLOCK row entirely (no empty row, same row rhythm), and TRACK's meta reads *no block · 2 runs*. The same 2-rail geometry serves watch (franchise → show → seasons). |
| **1-rail** (Nov 2026, MR-D10, `data-rails="1"`) | Watch only: a show in no franchise. The run-height rail of its seasons alone, with no bracket and no coarse rail. The ladder keeps a FRAN row reading *In no franchise* so the shape is explained, not missing. Music uses the 2-rail form (discography → album). |
| **Unnamed block** (A1.2) | The ladder's BLOCK row reads *block 3 · unnamed* with a 24px **Name it** button. The track cell label is `block 3`. It is not an error and not amber. |
| **Empty** (A2.2, `data-state="empty"`) | The track rail only: no head, no brackets, no run rail, no legend. The ladder shows TRACK (`81 / 2,180 read`, the track's own blocks) and NEXT. One primary button, **Start the top of Up next**. When the queue is empty too, the button reads *Pick from N ready runs* (M-11). |
| **Dense** (A1.4) | 641 issues. Ticks are computed (20 on phone, 5 on desktop), and the pill uses the label (`118 / 641 · X-Men (2019) #8`). Floored neighbours (4 and 22 issues) carry dots. |
| **Fully read** (A2.3) | The run rail is solid green with no head marker. The badge is grey `✓ read · Sep 2026`. The CTA is secondary, *Next in block · Claremont — Excalibur*. |
| **No eras vs eras** | The telescope is unaffected: eras live in the spine, not the rails. On the spine, a run with no eras is one flat group (the correct default, ARCH 2.10). A run with eras gets era headers as `button.era`, with `.emeter` 52×5, a mono count and a chevron. Finished eras over 100 issues are collapsed (*38 / 38 · all read · Show*). The dense frame's ladder can gain an ERA row (*DoFP · 4 / 22*) when eras exist. |

### 2.8 State matrix

Drawn on the Telescope Spec A3 rows and in the Specimen A3 panel.

| Element | Rest | Hover (pointer only) | Pressed | Focus-visible | Other |
|---|---|---|---|---|---|
| **Cell** | `--sunk`, 1px `--faint-deco` | `--raise`, 1px `--ink-2`, tooltip on `--overlay` (`--sh-2`) | `--line` fill, 1px down, 100ms | `--focus-ring` | **Head:** 1.5px `--brand` + `--halo`. **Floored:** dot. **Read share:** left `--ready` fill |
| **Stub** | `--surface`, dashed `--faint-deco` | `--raise` | as cell | `--focus-ring` + popover | Opens the list sheet |
| **Bracket** | `--brand` 8% fill, 1px 50% edge | — | — | — | While scrubbing, the lower edges follow the ghost head's cell (200ms, `--ease-out`) |
| **Head marker** | 2px `--ink` + pill | — | — | The rail's slider focus draws `--focus-ring` around the run rail | **Scrub:** dashed 2px `--brand` ghost plus a pill on `--overlay` reading `200 / 381 · #299`; the real head is unchanged until a mark. **Reduced motion:** the ghost jumps, with no easing and no transform |
| **Segment** | read: `--ready`; elsewhere: dashed `--muted`; unread: gap | — | — | — | On mark, the new segment grows 300ms `--ease-out`; instant under reduced motion |

**Accessibility.**

- Each rail is `role="slider"` with `aria-valuemin`, `aria-valuemax` and `aria-valuenow`, and is focusable. Arrow keys step one cell (run rail: 1 issue; Shift+arrow: 1 tick).
- Each cell is an `<a href>` with a `<title>` and an `aria-label`.
- The SVG brackets are `aria-hidden`.
- The ladder is `role="list"` and is the text alternative.

### 2.9 Badges on the telecard

The five-state partial, unchanged:

| State | Badge |
|---|---|
| `blocked` | `⊘ N runs first` (amber, and a button) |
| `ready_hard` | `○ ready · N soft unread` (green outline) |
| `ready_all` | `● ready` |
| `reading` | `◐ n / N`, with no prerequisite badge beside it |
| `read` | `✓ read · date` (grey) |

---

## 3. Workstream A4 — Plan rail

| Property | Phone | Desktop |
|---|---|---|
| Rail height (column) | 230 | 300 |
| Scale | 1000k = H (quarter); 450k = H (month) | same |
| Capacity rule | 1.5px dashed `--ink-2`, label `760k` / `253k / month` on `--surface` | same |
| Column gap | 6 | 10 |
| Fifth lane | 52px, 1px dashed `--blocked` left border, `.un` blocks (`--blocked-soft`, 1px dashed `--blocked`) | 150px, labelled *2027 · no quarter* |
| Block | `button.qb`, radius 3, `--reading-soft`, 1px `--rule` ring, 3px `--hue` left edge, gap 2 | same, with inline title (≥ 18px tall) and words (≥ 32px) |
| Estimated | 1.5px dotted `--muted` top edge; label `~65k` (`~` at 400 `--muted`) | same |
| Over capacity | The portion of a block above the rule gets `--hatch` over `--blocked-soft`, and the block's ring turns `--blocked`. Labels sit on a `--surface` chip over the hatch. | same |
| Settled (stretch year) | Hatch turns `--hatch-settled` (grey). The decision card becomes `.decide.settled`: *2027 accepted as a stretch year on 14 Sep.* plus **Undo**. | same |
| Stack | Two or more adjacent sub-24px blocks merge into one button: `--raise`, dashed `--faint-deco` (the telescope stub's vocabulary), `+N` over `Nk`, height = the sum or 24, whichever is larger. A single sub-24px block keeps its drawn height with a 24px `::after` hit area. | same |
| Footer | `Q1`, `892k` and an overage badge only (`+132k`, amber). Room is implied by the rule. | `Q1`, `892k / 760k`, and either `over 132k` (amber) or `56k room` (grey, M-06) |
| Month | 12 columns, 64px each, horizontal scroll-snap **inside the card** (`scroll-snap-type:x mandatory`), 253k rule | 12 columns plus the no-month lane, no scroll |
| Drag (desktop) | — | The ghost is rotated −1.5° on `--sh-2` with a 2px dashed `--brand` outline. The source keeps a dashed placeholder. `output.dropdelta` (`aria-live`) reads *Q3 +99k → 514k / 760k*. The Move sheet stays the keyboard and phone route. |
| Granularity control | Raised-pill segmented control on `--sunk` (`role="tablist"`) | same |

**Shared with the telescope:** radius 3, gap 2, dashed = folded, dotted = estimated, hatch = held, `--focus-ring`, 11px floor, mono tabular numbers.

---

## 4. B1 — Tokens

The full set is in `tokens.css`. The rules behind it follow.

### 4.1 Surfaces

Palette 1c, measured 2026-10-05:

| Order | Light (relative luminance) | Dark |
|---|---|---|
| Lowest | `--sunk` 0.8165 | `--sunk` 0.0019 |
| | `--page` 0.9065 | `--page` 0.0033 |
| | `--raise` 0.9466 | `--surface` 0.0073 |
| Highest | `--surface` = `--overlay` 1 (separated by shadow) | `--raise` 0.0128 → `--overlay` 0.0163 |

In dark, `--sunk` now sits below `--page` as well as below `--surface`, and each step is about .04 L in oklch (it was about .01).

Rules:

- **Bordered.** A surface sitting on `--page` gets a 1px inset `--rule` ring.
- **Tonal.** A surface inside a surface (a row header, a hover row, a well) changes tone and has no ring.
- **Neither.** A row inside a group has only a `--line` divider.

### 4.2 Shadows and glow

- **Light.** `--sh-1` is a hairline lift. `--sh-2` is for popovers and toasts. `--sh-3` is for sheets and dialogs.
- **Dark.** Depth comes from tone plus a 1px inner top highlight (`inset 0 1px 0 rgba(255,255,255,.03–.06)`). A drop shadow appears only from `--sh-2` up.
- **Glow.** `--halo` (a 3px ring plus a 14px bloom in dark) is used **only on the telescope head cell**, and on the head cell of the hero's *This stretch* lens. It is never decorative.
- **Covers.** `--sh-cover` lifts cover art off any surface. It carries a 1px edge, so a dark cover never merges into a dark card.
- **Ambient art tone.** `--art` is the per-run tone behind the hero, the run-detail band and completion (FP-D6). It is extracted from the cover at ingest and clamped (dark L ≤ .30, C ≤ .06; light L ≥ .92, C ≤ .035), so every text token keeps 4.5:1 on it. It falls back to `--surface`, and `data-ambient="off"` turns it off.

### 4.3 Scales

| Scale | Values |
|---|---|
| Radius | `--r-cell` 3 · `--r-cover` 4 (cover art) · `--r-sm` 6 (badges, tags) · `--r-md` 8 (buttons, inputs) · `--r-lg` 12 (groups, toasts, thumb-bar buttons) · `--r-xl` 16 (cards, sheets) · `--r-hero` 20 (the Now slot only) · `--r-full` |
| Spacing | 4px base: 2 · 4 · 6 · 8 · 12 · 16 · 20 · 24 · 32 · 40 (`--sp-*`) |
| Motion | `--dur-1` 100 (hover, press) · `--dur-2` 150 (check, chevron, tab indicator) · `--dur-3` 200 (menus, era expand, bracket) · `--dur-4` 300 (sheet enter, segment grow) · `--ease-out` `cubic-bezier(.2,.8,.2,1)` for enter · `--ease-in` `cubic-bezier(.4,0,1,1)` for exit at ~70% of the duration. `--dur-hold` 600 (the mark button holds *✓ read*) · `--dur-fill` 900 (a completion rail fills once). `prefers-reduced-motion` sets every movement duration to 0. `--dur-hold` is kept, because holding a colour is not movement. |

---

## 5. B2 — Typography

**Families (changed 2026-10-05, FP-D5):** **IBM Plex Sans** for the UI, **IBM Plex Mono** for labels, counts, ranges and keys (`font-variant-numeric: tabular-nums`; D-32 still holds, so counts stay mono), and **Newsreader** (`--display`) for names and moments only: screen titles, hero names, story titles, completion lines and empty-state headlines. All three are self-hosted, because rendering makes no external calls.

| Style | Size / LH | Weight | Tracking | Use |
|---|---|---|---|---|
| `kicker` / mono-label | 11/14 mono | 500 | +0.08em, caps | Card kickers, rail keys, ladder keys, frame tags |
| `caption` | 12/16 | 500 | 0 | Provenance, legends, timestamps |
| `body-sm` | 13/18 | 400 | 0 | `.rs` secondary lines, lede, notes |
| `body` | 14/20 | 400 | −0.003em | UI body, buttons (600), menu items |
| `row-title` | 15/20 (.9375rem) | 600 | −0.006em | `.rt`, run and book titles |
| `h3.s` section | 12/16 | 600 | +0.06em, caps, `--ink-2`; count in mono 11 `--muted` | Section heads. They are distinguished from rows by treatment, not size. |
| `h1.t` / `h2.t` screen title | 32/36 phone · 40/44 tablet and desk, **Newsreader** | 500 | −0.015em | One per page |
| `hero-name` | 26/30 Newsreader (run detail h1 28/30, completion 40–44) | 500 | −0.01em | The run or book named in a hero |
| `hero-num` | 44/48 mono (56/60 tablet) | 500 | −0.04em | The issue number in the Now slot |
| `story` | 19/23 Newsreader italic | 400 | 0 | Story or arc title under the hero number |
| `line` | 18/26 Newsreader italic | 400 | 0 | One closing line on completion and empty states |
| `display` | 40/40 phone · 48/48 desk, mono | 500 | −0.04em | `.capnum`, `.pace .big`, `.timer-big` |

**Numbers.**

- Counts, ranges and labels are tabular mono: `381`, `42 / 381`, `#141`, `#337–340`, `760k`.
- An estimate keeps the number's weight and sets `~` at 400 in `--muted` (`~65k`).
- A catalogue figure appears only as grey provenance.

**Truncation.** A label is split into `series` (`min-width:0; overflow:hidden; text-overflow:ellipsis`) and `number` (`flex:none`). So `Astonishing X-Men (2004) Annual #1` truncates to `Astonishing X-Men (20… #1`, and the issue number is never lost.

**Density.** Comfortable rows are 48px (`--row-h`; `.chk` 3rem, 20px ring). Compact is **desktop only**, 32px rows, a 16px ring and 13/18 mono labels (`.app[data-density="compact"]`). For 381-row spines:

- Row dividers are `--line`, and era headers are `--raise` bands.
- There is no zebra striping: the green ticks are the rhythm.
- Sticky era chips sit under the header at `top: var(--bar-h)`.

### 5.1 Spine row anatomy (Oct 2026, spine v2)

A spine row (`.iss`) has up to five columns, left to right. None of them changes the 48px comfortable row: a row with one line of text is `--row-h` tall, and the cover fits inside it.

| Column | Phone and tablet (comfortable) | Desktop 1024px+ | Compact (desktop only) |
|---|---|---|---|
| Ordinal gutter `.ord` | `--ord-w` 24px (three digits), 11/14 mono `--muted`, tabular, right-aligned | 32px (four digits) | 32px, same type |
| Tick `.chk` | 44px column, 20px ring | same | 32px, 16px ring |
| Label `.ib` | `minmax(0, 1fr)` | same | 13/18 mono label |
| Release date `.rdate` | **not on the row** (in `issuedetail` only) | `--rdate-w` 56px, 11/14 mono `--muted`, right-aligned, `Jul 2019` | same, one line |
| Cover `.cv` | `--cv-row-w × --cv-row-h`, 28×42 (D13) | 28×42 | 20×30 |

The column gap is 8px. The row keeps its 14px right padding and has no left padding, because the gutter supplies the inset.

**The ordinal gutter.**

- It is the row's position among the run's live placements. That is the same `ROW_NUMBER() OVER (… ORDER BY sequence)` that `run_read_segments` numbers by, so the rows, the head pill `42 / 381 · #141` and the rail all agree. It is not the raw `run_issues.sequence`, which can have gaps.
- A run of 1,000 or more placements widens the phone gutter to 32px. The row group sets `data-ord-digits="4"`, so nothing has to measure text.
- The `data-next` row's ordinal is `--brand-ink` 600. That colour means position, the same as the head pill. Every other ordinal stays `--muted`, read or not: the tick carries read state, and the gutter never turns green.
- It is `aria-hidden` and is not a control. The ordinal joins the row's accessible name instead, through a visually hidden prefix on the label: *42 of 381, Uncanny X-Men #141*. The `.chk` keeps its own name, *Mark Uncanny X-Men #141 read in this run*, because the mark verb names the label and never the ordinal (M-10).
- Era headers get no ordinal. A collapsed era keeps its count where it is (*38 / 38 · all read · Show*).
- Releasing a telescope scrub navigates to `#p-[ordinal]` (TASKS 2.5). The gutter shows the number you land on, and the row carries `id="p-42"`.
- Under *Hide read* the gutter keeps the real ordinals, so the row after a *+3 read* stub is numbered 42, not 39, and the gap shows what is hidden (§9).

**Truncation budget at 360px.** 360px, minus a 14px page gutter on each side and a 1px group border on each side, leaves a 330px row. The fixed columns take 24 + 44 + 28px, and three 8px gaps plus the 14px right padding add 38px, for 134px in all. **That leaves 196px for the label.** It was 220px with no gutter and the 36px cover. At Inter Tight 14/600, about 7.4px a character, that is about 26 characters before the series ellipsis. (These were estimated before D-40 moved the UI to IBM Plex Sans, which sets a little wider; the 3.6b screenshot decides.)

| Label | Chars | At 196px |
|---|---|---|
| `Uncanny X-Men #141` | 18 | fits |
| `X-Men (2019) #8` | 15 | fits |
| `Marvel Graphic Novel (1982) #5` | 30 | `Marvel Graphic Novel (… #5` |
| `Astonishing X-Men (2004) Annual #1` | 34 | `Astonishing X-Men (2… #1` |

The number is `flex:none`, so it is never lost. At 390px the label gets 226px, about 30 characters. These figures are estimates from the average glyph width. The 360px screenshot in TASKS 3.6b is the real check.

**The release date.**

- It is the issue's cover date, `issues.cover_date`, formatted `Mon YYYY`. It is a catalogue fact, so it is grey and never a progress signal. An undated issue leaves the column blank, not `—`.
- **Phone and tablet, comfortable:** it is not on the row. It appears in `issuedetail` only, so a single-line row stays 48px.
- **Desktop 1024px+:** a right-aligned column before the cover, at both comfortable and compact density, always on one line.
- **Any width, by choice:** a run whose reading order is not publication order can turn on *Show release dates*, which is off by default. The date then joins the row as an `.inote`-style caption: 12/16 `--muted` with the date in mono, after the note and a ` · `, or on its own line when the row has no note. A row with a caption is two lines tall, the same as any row with a note today. Where that choice is stored is an open question (TASKS 3.6b).

---

## 6. Contrast and ΔE2000 (measured 2026-10-05, palette 1c)

Measured from the oklch sources: gamut-mapped to sRGB, WCAG 2.x contrast, ΔE2000 in CIELAB. All three palettes pass, and their full tables are in `design/handoff/contrast-report.md`; the tables below are palette 1c, the one D-40 adopts. Fixes made by this pass: light `--ready` L .51 → .50 (ΔE against `--t3` was 11.8 in 1c, and text on `--sunk` was under 4.5); dark `--blocked` hue 80 → 72 (ΔE against `--t4` was 12.1); light `--brand` L .52 → .49 (text on `--sunk` was 4.29, and on glass 4.30).

**Glass note.** `--ready` *text* on light glass over black reaches only 4.52:1, so ready-coloured text is still not allowed on glass chrome (SG-D12).

**Desktop pairs (2026-10-06).** The sidebar and icon rail add pairs on glass composited over `--page`, plus the rail tooltip and the hovered side-rail row. All pass. The lowest are `--muted` on `--sunk` (media switch, 4.98 light) and the disabled ‹ glyph `--faint-deco` on `--page` (3.08 light). The full table is in `handoff/contrast-report.md` § *Desktop pairs* and `LedgerDesktop.dc.html`.

### Text tokens on every surface (floor 4.5:1)

| Text token | Theme | page | surface | raise | sunk | overlay |
|---|---|---|---|---|---|---|
| `--ink` | light | 16.18 | 17.77 | 16.86 | 14.66 | 17.77 |
| `--ink` | dark | 17.52 | 16.31 | 14.88 | 18 | 14.08 |
| `--ink-2` | light | 9.17 | 10.06 | 9.55 | 8.3 | 10.06 |
| `--ink-2` | dark | 12.44 | 11.57 | 10.56 | 12.77 | 9.99 |
| `--muted` | light | 5.49 | 6.02 | 5.72 | 4.97 | 6.02 |
| `--muted` | dark | 8.21 | 7.64 | 6.97 | 8.43 | 6.6 |
| `--faint` | light | 5.49 | 6.02 | 5.72 | 4.97 | 6.02 |
| `--faint` | dark | 7.91 | 7.36 | 6.72 | 8.13 | 6.36 |
| `--brand` | light | 5.6 | 6.14 | 5.83 | 5.07 | 6.14 |
| `--brand` | dark | 10.51 | 9.78 | 8.92 | 10.79 | 8.44 |
| `--brand-ink` | light | 7.58 | 8.32 | 7.9 | 6.87 | 8.32 |
| `--brand-ink` | dark | 13.98 | 13.01 | 11.87 | 14.35 | 11.23 |
| `--ready` | light | 5.16 | 5.67 | 5.38 | 4.68 | 5.67 |
| `--ready` | dark | 12.83 | 11.94 | 10.9 | 13.18 | 10.31 |
| `--blocked` | light | 5.19 | 5.7 | 5.41 | 4.7 | 5.7 |
| `--blocked` | dark | 11.84 | 11.02 | 10.05 | 12.16 | 9.51 |
| `--danger` | light | 5.5 | 6.04 | 5.73 | 4.98 | 6.04 |
| `--danger` | dark | 7.41 | 6.89 | 6.29 | 7.61 | 5.95 |

### Paired fills (floor 4.5:1)

| Pair | Light | Dark |
|---|---|---|
| `--ready` on `--ready-soft` | 4.97 | 8.67 |
| `--blocked` on `--blocked-soft` | 4.99 | 7.97 |
| `--danger` on `--danger-soft` | 5.26 | 5.77 |
| `--brand-ink` on `--brand-soft` | 7.23 | 9.22 |
| `--page` on `--ink` (chip on, D4; *Hide read* pressed) | 16.21 | 17.51 |
| `--muted` on `--sunk` | 4.97 | 8.43 |
| `--on-brand` on `--brand` | 6.14 | 10.51 |
| `--on-ready` on `--ready` | 5.67 | 12.83 |
| `--toast-ink` on `--toast-bg` | 15.53 | 12.18 |
| `--toast-muted` on `--toast-bg` | 10.01 | 7.83 |
| `--toast-link` on `--toast-bg` | 9.92 | 9.71 |

### UI component boundaries (floor 3:1)

| Boundary | Light | Dark |
|---|---|---|
| faint-deco / surface | 3.37 | 4.09 |
| faint-deco / raise | 3.2 | 3.73 |
| faint-deco / overlay | 3.37 | 3.53 |
| ready / sunk (segment) | 4.68 | 13.18 |
| brand / sunk (head) | 5.07 | 10.79 |
| brand / page (focus) | 5.6 | 10.51 |

### Glass chrome, worst case (floor 4.5:1)

Glass is `--surface` at α .90, composited in sRGB over pure white (dark) and pure black (light).

| Text on glass | Light (over #000) | Dark (over #fff) |
|---|---|---|
| `--ink` | 14.17 | 12.44 |
| `--ink-2` | 8.03 | 8.83 |
| `--muted` | 4.8 | 5.83 |
| `--brand` | 4.9 | 7.46 |
| `--ready` | 4.52 | 9.11 |
| `--blocked` | 4.55 | 8.4 |

### Identity hues vs functional colours (ΔE2000, floor 15)

| Hue | Light: ready · blocked · danger | Dark: ready · blocked · danger |
|---|---|---|
| `--t1` / `--g1` | 45.7 · 52.4 · 43.9 | 51.4 · 52.1 · 41.1 |
| `--t2` / `--g2` | 47.5 · 51 · 34 | 53.7 · 55.4 · 30.8 |
| `--t3` / `--g3` | 15.6 · 35 · 57.8 | 15.2 · 32.9 · 64 |
| `--t4` / `--g4` | 27.5 · 19.8 · 41.4 | 29.9 · 16.1 · 47 |
| `--t5` / `--g5` | 48 · 54.4 · 40.4 | 51.4 · 52.9 · 34 |
| `--t6` / `--g6` | 28.2 · 43.1 · 54.3 | 35.7 · 43.8 · 57.8 |
| `--t7` / `--g7` | 69.5 · 36.8 · 17 | 75.3 · 44.5 · 18.1 |
| `--t8` / `--g8` | 26.5 · 32.7 · 35.1 | 36.8 · 36 · 32.3 |

The tightest pairs are `--t3` against `--ready`: 15.6 light and 15.2 dark. Any later change to ready or blocked must re-run this check.

### Elevation order (relative luminance)

| Theme | page | surface | raise | sunk | overlay |
|---|---|---|---|---|---|
| light | 0.9065 | 1 | 0.9466 | 0.8165 | 1 |
| dark | 0.0033 | 0.0073 | 0.0128 | 0.0019 | 0.0163 |

---

## 7. B3 — Containers

| Container | Border | Radius | Padding | Elevation, light / dark |
|---|---|---|---|---|
| `group` | 1px inset `--rule` | 12 | 0; rows carry padding | `--sh-1` / inner highlight |
| `row` | `--line` bottom divider | — | 12 × 14, min-height 48 | none; hover `--raise` (100ms) |
| `row` (spine, `.iss`) | `--line` bottom divider; no zebra | — | 0 left (the gutter is the inset), 14 right; columns per §5.1 | min-height `--row-h`; hover `--raise` (100ms). The 28×42 cover sits inside the 48px row (D13) |
| `row` (hidden-read stub) | 1px dashed `--faint-deco` | 8 | 0 × 14, min-height 44, 8px inset from the group edge | `--surface`; text 13/18 `--muted`, count in mono (§9) |
| `telecard` | 1px inset `--rule`; 3px identity stripe | 16 | 16 phone / 20 desk | `--sh-1` (was `--sh-2`) |
| `hero` (Now slot) | 1px inset `--rule`; art band on `--art` | **20** (`--r-hero`) | 16 phone / 20 tablet | `--sh-1` |
| `hero` next-issue strip | none: a **tonal** well (§4.1) in `--raise` | 8 (`--r-md`) | 8 | none. In the spine hero above *Resume*, and in the sticky `dk-rail` hero on desktop (§9) |
| `cover` | none; `--sh-cover` | 4 (`--r-cover`) | — | 2:3. Hero 112 (150 from 768px, 168 from 1280px) · shelf 112 · dashboard row 36 · stack 30. A spine row stays 28×42 (`--cv-row-*`, D13). **Nov 2026 (MR-D12):** album covers are square at the same widths (row 44 × 44); a watch still is 16:9 (200px tall on the phone, 320 × 180 on the tablet); game covers use the 2:3 box, IGDB art cropped |
| `shelf` | none; horizontal scroll with `scroll-snap-type:x mandatory`, bleeding to the frame edge (at 1024px and up it stops at main's edge and gains ‹ › paging for fine pointers, FP-D18) | — | 2 × 16 | Each card: cover, position chip on `--overlay`, 2-line title, mono meta, the readiness badge unchanged |
| `lens` (*This stretch*) | cells as telescope cells | 3 | — | 24 cells, one per issue, around the head. Run-relative, never catalogue-relative (FP-D3) |
| `sheet` | 1px inset `--rule-2`; grab 36×4 `--rule-2` | 16 (top) | 6 / 14 / 14 | `--overlay` + `--sh-3` over `--scrim` |
| `chip` | 1px inset `--rule-2`; on: `--ink` fill, `--page` text | full | 0 × 12, 32 tall (44 hit) | none |
| `badge` | per state (§2.9); `blocked`, `ready_hard` and `read` get a 1px ring | 6 | 4 × 8 | none |
| `meter` | none; track `--sunk` | full | 5px tall | fill `--ready` (D-26) |
| `emeter` | none; track `--sunk` | full | 52 × 5 | fill `--ready`. `.bar` stays the app header only (C01). |

---

## 8. B4 — Glass, used with discipline

| Surface | Glass? | Spec |
|---|---|---|
| Sticky app header `.bar`, desktop `.side` | yes | `background: var(--glass-bg)` (surface at α .90) · `backdrop-filter: blur(20px) saturate(1.4)` · `border-bottom: 1px solid var(--glass-edge)` · `box-shadow: var(--glass-hi)` |
| Thumb bar `.actionbar` | yes | same, with `border-top`, plus `padding-bottom: max(12px, env(safe-area-inset-bottom))` |
| Bottom sheets | **scrim only** | The sheet is solid `--overlay`. The scrim may take `backdrop-filter: blur(2px)` over `--scrim`. |
| Command palette | yes | `--glass-bg` over the scrim, `--r-xl`, `--sh-3` |
| Rows, telescope, plan rail, badges, meters, toast | **never** | — |

**Worst case.** Text on glass is measured against glass composited over pure white (dark theme, where cover art can scroll beneath) and pure black (light theme). At α .90: `--ink` 10.9:1 / 13.8:1, `--muted` 4.5:1 / 4.6:1, `--brand` 5.5:1 / 5.6:1 (§6). α .72–.85 failed `--muted`, which is why the glass is near-opaque. The frost is a texture, not a window.

**Real covers change nothing (Oct 2026).** Spine rows now show real cover art (§9), and covers scrolling under the header are the case D12 was sized for. The worst case was already pure white and pure black, which bounds any cover. So α stays .90 and no figure in §6 moves.

**Fallback.** Under `@supports not (backdrop-filter)` or `prefers-reduced-transparency: reduce`, `--glass-bg` becomes `--surface` (solid). Both versions are drawn side by side in the Specimen B4 panel.

---

## 9. B5 — Component polish (structure and copy unchanged)

- **Readiness badges.** Mono 11/14 600, radius 6, glyph plus text plus `aria-label`. `blocked` gains a 1px `--blocked` ring and is a button.
- **Thumb bar.**
  - Glass.
  - Primary slot `flex:1`, 44px (48 on tablet), `--r-lg` 12 (FP-D10), `--brand` / `--on-brand`, text truncates with ellipsis.
  - **The mark answers back** (P2, FP-D7). The full sequence is in §14.3.
  - `+ batch` secondary: 44px, 1px `--rule-2`.
  - ~~Search: 44×44 with a drawn magnifier, replacing the U+26B2 glyph.~~ **Retired (Nov 2026, MR-D2):** search lives in the phone bar, left of the gear, on every screen (§17.1). The thumb bar holds the mark verb and at most one secondary.
  - Per medium: comics *Mark #141 read · + batch*; books *Log progress · ✓ Finished*; watch *Mark S4 watched · + Add*; music *Mark Sempiternal listened · + Add*; games *Log time · ✓ Finished*.
  - Desktop dashboards keep header buttons (DN-2 a). The spine and krakoa keep the bottom bar.
- **Status tablist.** Links with `role="tab"`, 44px tall, counts in mono 11. The selected tab is `--ink` 600 with a 2px `--m-*` underline; the others are `--muted` 500. The underline slides between tabs (150ms).
- **Segmented control.** A raised pill (`--surface` + `--sh-1`) on a `--sunk` track, 32px (44 hit). Proposed deviation D4.
- **Chips.** Filter-on is neutral inverse (`--ink` / `--page`), filter-off is surface plus a ring, hover goes to `--raise` with a `--faint-deco` ring.
- **Switch.** 36×20, on = `--brand` track with an `--on-brand` knob, off = `--sunk` with a `--faint-deco` ring and a `--muted` knob; `role="switch"`, 44px row.
- **Stepper** (rewritten Nov 2026, MR-D18, task 2.0b). `role="group"` on a `--sunk` track with the 1px `--rule` ring (D2), everywhere, sheets included. − and + are 32px `--surface` buttons. The number is a button named for its row (*Edit minutes a day*), mono; a tap swaps it for a numeric input of the same box (`inputmode="numeric"`, `--brand` 1.5px ring); Enter or blur saves, Esc restores. Holding − or + repeats after 400ms, then every 80ms, and stops at the bounds; the held button keeps a 1.5px `--brand` ring while it repeats. The number is typed or stepped: both are first-class.
- **Status control** (Nov 2026, MR-D24). A filled button group on `--sunk`. The chosen state fills `--brand` / `--on-brand`, except a stop (*DNF*, *Dropped*, *Skipped*, *Set aside*) or *Park*, which fills `--ink-2` / `--page`: stopping and parking are not warnings and not position.
- **Toast.** `--toast-bg` / `--toast-ink`, with Undo in `--toast-link` 700. A second line in `--toast-muted` mono 12/16 carries the run count (*46 of 381 in Uncanny X-Men*). `role="status"`. A 2px `--brand` countdown bar runs along the bottom edge over 8s and pauses on hover or focus.
- **Skeletons.** The loaded geometry exactly (row 78px with a 36×54 cover, title 12px, meter 5px) in `--sunk`. The shimmer is off under reduced motion.
- **Sync pill.** A 6px dot (`--ready` online; `--blocked` offline or queued) plus `--ink-2` text. The offline strip is `--blocked-soft` with a `--blocked` ring. **Nov 2026 (MR-D22)** adds three states: *retrying* (amber strip, *sending 3 · retrying in 12 s*, mono countdown, a quiet *Now*), *failed* (a `--raise` strip with a grey ×, naming the write and the row's real state, with *Retry*), and *undone while queued* (grey, *Undone before it synced. Nothing was sent.*). Amber only while something is held. The icon rail keeps the dot and puts the words in its name and tooltip.
- **Rate-limited status line.** Amber, because it is held: a countdown in mono and **Type it instead**.
- **API error status line.** Neutral surface with a grey × glyph. It is not red: nothing destructive happened.
- **Empty slate.** `--raise` panel, a 15/20 title, a 13/18 reason, and exactly one primary action.
- **Metadata pending.** A dashed `--muted` cover outline plus an italic *metadata pending* line.
- **Hide read** (spine and krakoa, Oct 2026).
  - It is a chip in the spine toolbar, after the era chips and pinned to the right of their scrolling strip, so it sits in the same sticky band at `top: var(--bar-h)`. It is never in the thumb bar.
  - Off is the plain chip. On is the D4 neutral inverse (`--ink` / `--page`), never a `--brand` fill. It is a real `<button aria-pressed>` named *Hide read*, 32px tall with a 44px hit area.
  - It hides rows **read in this run**. A row read only in another run stays, because it is unread here (ARCHITECTURE 2.14), and its grey hint stays with it.
  - It is remembered per run. Where that is stored is an open question (TASKS 3.6c).
  - A row you tick while it is on stays visible, ticked, until the undo toast closes (8s) or you leave the page. Then it folds into a stub. Nothing moves under your thumb, and *Undo* still has a row to point at.
  - Finished eras still collapse. A partly read era hides its read rows and puts a **hidden-read stub** where each hidden stretch was. The stub is one 44px row in the stub vocabulary (§2.5: dashed `--faint-deco` on `--surface`) reading *+3 read · Show*, in 13/18 `--muted` with the count in mono. It is a `<button aria-expanded>` that reveals that stretch only, named *3 read issues hidden, 39 to 41. Show*. There is one stub per contiguous stretch, not one per era (D15).
  - The gutter keeps the real ordinals: the row after a *+3 read* stub is 42, not 39.
  - If every row is hidden, the spine shows the empty slate: *All 381 read in this run*, the reason line *Hide read is on.*, and one primary action, *Show all 381*, which turns the toggle off. On a run with eras, the collapsed era headers stay under the slate, each still a way in. The hero shows the fully-read treatment, not the next-issue strip. Drawn in `states`.
  - The minimap and the telescope always draw the whole run. Hide read filters the list, not the picture.
- **Cover in a row** (spine and krakoa, Oct 2026).
  - It shows the real cover when `issues.cover_url` has one, and today's text placeholder (`141`, `GN5`) when it does not.
  - The box is fixed at 28×42 (20×30 compact), so a cover arriving never shifts the row.
  - Radius `--r-cell` and a 1px inset `--rule` ring. The ring is a decorative edge, not a control boundary, so the 3:1 floor does not apply.
  - `loading="lazy"`, `decoding="async"`, an explicit `width` and `height`, and `alt=""`, because the label beside it carries the name.
  - Covers are data, not decoration. They never get `--halo`, never a hue tint or overlay, and never the `.cv::after` spine shading.
  - States:
    - **Loaded:** the image.
    - **Loading:** a `--sunk` skeleton of the same box, with the shimmer off under reduced motion.
    - **No cover:** the neutral placeholder (TASKS 4.3: `--sunk`, mono `--muted` text).
    - **Metadata pending:** the dashed `--muted` outline.
    - **Reduced data:** under `prefers-reduced-data: reduce`, or with Settings → *Show covers* off, always the text placeholder and no image request.
- **Next-issue strip** (spine hero, Oct 2026).
  - It is a tonal `--raise` well inside the hero, with no ring, radius 8 and padding 8, directly above *Resume #141*.
  - It holds:
    - the next issue's cover thumb, under the row rules above (28×42);
    - a kicker, *NEXT · 42 / 381* (mono 11 caps `--faint`, D7);
    - the full label (13/18 600, truncated as in §5);
    - the placement's `.inote` (*Days of Future Past, part one*, 12/16 `--muted`, at most two lines).
  - It is one link to the issue sheet, named *Next: 42 of 381, Uncanny X-Men #141, Days of Future Past, part one*.
  - Brand appears only on the *Resume* button. The strip has no blue, no green and no glow.
  - The thumb bar verb is unchanged: *Mark #141 read*.
  - On a fully read run the strip is replaced by the existing fully-read treatment (ARCHITECTURE §4, *Fully read*): a grey `✓ read · date` badge and a secondary action.
  - On desktop it lives in the sticky `dk-rail` hero.

---

## 10. Changelog — additions and changed values

### 2026-11-24 · Mediums-Review (design review 2, §17)

- **Added** (`+ NEW`): `--m-music` (`#a21caf` light, `#e879f9` dark, = `--t2`) and `--m-games` (`#2563eb` light, `#6f9bff` dark, = `--t1`). Measured in §17.2.
- **Edited:** §2.7 (the 1-rail variant), §7 `cover` (square album covers, 16:9 stills), §9 Thumb bar (search slot retired; per-medium verbs), §9 Stepper (typed and held; `--sunk` everywhere), §9 Status control (new), §9 Sync pill (three states), §14.5 Rail (five media), §14.6 Sidebar, Icon rail and Header (superseded by §17.1).
- **Unchanged:** every other token value and name, the four colour meanings, the five slots, the three status tabs, the telescope and plan-rail geometry.
- **Departures:** MR-D1…MR-D24 (§17.9). **Decisions for the owner:** MR-Q1…MR-Q24 (§17.10).

### 2026-10-06 · desktop, 1024px and up (§14.6)

- **Added** (`+ NEW`, layout only, no colour changes): `--side-w` 224, `--rail-w` 64, `--content-max` 1056, `--aside-w` 304 (280 at 1024–1279), `--run-col-max` 784, `--lens-max` 480, `--fs-hero-num-desk` 56/60, `--fs-hero-name-desk` 32/36, and `--cover-hero` 168 from 1280px.
- **Departures:** FP-D15…FP-D18 (§16).
- **Mockup fix:** the phone and tablet scroll columns are now grids (`grid-auto-rows:max-content`), so the Now hero no longer collapses to 0px in Chrome. See checklist step 5.
- **Mockup icons:** the mockups now draw Lucide icons as inline SVG (24 viewBox, 2px stroke in `currentColor`) instead of CSS masks over remote files. They render the same and survive screenshot export. The app keeps its own icon component; size and colour rules are unchanged.
- **Screenshots:** `screenshots/` holds PNGs of every 1c frame (phone, tablet, desktop).

### 2026-10-05 · feel pass (D-40)

- **Added:** `--display`, `--art` (with `--art-d` / `--art-l` inputs), `--sh-cover`, `--r-cover` 4, `--r-hero` 20, `--dur-hold` 600, `--dur-fill` 900, `--toast-muted`, `--fs-hero-name` 26/30, `--fs-hero-num` 44/48, `--cover-hero` 112 (150 from 768px), `--cover-shelf` 112, `--cover-row` 36.
- **Changed:** `--sans` Inter Tight → IBM Plex Sans; `--mono` JetBrains Mono → IBM Plex Mono; `--fs-title` 24/28 → 32/36 (desk 30/34 → 40/44, Newsreader 500); every neutral and semantic colour moves to palette 1c *After hours* (see §6 and `tokens.css`; D-40). Dark surfaces separate by about .04 L per step. `--glass-bg` and `--halo` follow the palette; the shadows are the feel pass's warm set.
- **Unchanged:** every name, `--t1…--t8`, `--g*`, `--m-*`, the spacing, telescope and plan-rail geometry, and the four colour meanings.

### 2026-09-30 · Step 3

**Additions** (`+ NEW`):

| Token | Light | Dark | Purpose | Used on |
|---|---|---|---|---|
| `--overlay` | `#fff` | `#1e232c` | Sheets, menus, dialogs, palette, tooltips | bookdetail, titledetail, issuedetail, batch, rebalance, moveplan, path, palette, telescope |
| `--toast-bg` | `#12151c` | `#1e232c` | Toast fill; dark stays tonal instead of a light slab | dashextras, queue, spine, range, batch |
| `--toast-ink` | `#f3f5f8` | `#e8ebf0` | Toast text | same |
| `--halo` | 3px brand 16% | 3px brand 22% + 14px bloom | Telescope head only | home, telescope, krakoa, watchlist, dashextras |
| `--focus-ring` | 2px surface + 2px brand | same | `:focus-visible` everywhere | all |
| `--glass-bg` | `rgba(255,255,255,.9)` | `rgba(18,21,27,.9)` | Header, sidebar, thumb bar, palette | all phone and desktop frames, palette |
| `--glass-edge` | `rgba(18,21,28,.08)` | `rgba(255,255,255,.07)` | Glass hairline | same |
| `--glass-hi` | inset 1px white 60% | inset 1px white 5% | Glass inner highlight | same |
| `--scrim` | `rgba(10,12,16,.4)` | `rgba(0,0,0,.6)` | Replaces the moveplan literal (L-01) | bookdetail, moveplan, issuedetail, batch |
| `--hatch` / `--hatch-settled` | blocked / muted stripes | same | Over capacity / accepted | bdash, plan, planmonth, moveplan, rebalance |
| `--r-cell … --r-full` | 3 / 6 / 8 / 12 / 16 / 999 | same | Radius scale | all |
| `--sp-0-5 … --sp-10` | 2–40 | same | Spacing scale | all |
| `--fs-*` | §5 | same | Type scale | all |
| `--tele-min/gap/rail/run/bracket/gutter` | 14 / 2 / 18 / 24 / 16 / 44 | same | Desktop 16 / 2 / 20 / 28 / 20 / 72 | home, telescope, krakoa, watchlist |
| `--row-h` | 48 | same | Compact on desktop: 32 | spine, krakoa, runs, blist, settings (density) |
| `--ord-w` | 24 | same | Spine ordinal gutter; 32 from the 900px size step, and on a phone for runs of 1,000+ placements | spine, krakoa |
| `--rdate-w` | 56 | same | Release-date column (`Jul 2019`), shown at 1024px+ only | spine (desk) |
| `--cv-row-w` / `--cv-row-h` | 28 / 42 | same | Spine-row cover box; compact 20 / 30 (D13) | spine, krakoa, states |
| `--dur-1…4`, `--ease-out`, `--ease-in` | 100 / 150 / 200 / 300 | same | Motion | all |
| `--glass-blur`, `--glass-sat` | 20px, 1.4 | same | Glass | same as `--glass-bg` |

**Changed values** (`~`):

- **Light.** `--page` `#eceff4 → #f3f5f8`, `--raise` `→ #f8f9fb`, `--sunk` `→ #ebeef2`, `--ink` `→ #12151c`, `--ink-2` `→ #3a4250`, `--muted` `→ #5c6575`, `--faint` `→ #5f6878`, `--faint-deco` `#98a1b0 → #848d9b`, `--rule` `→ #dfe3e9`, `--rule-2` `→ #c7cdd7`, `--line` `→ #eceef2`, `-soft` fills lightly retuned.
- **Dark.** `--page` `#0d0f14 → #0a0c10`, `--surface` `→ #12151b`, `--raise` `→ #191d25`, `--sunk` `#232935 → #0d1015`, `--muted` `→ #8f98a7`, `--faint-deco` `→ #646d7a`, `--rule`, `--rule-2` and `--line` retuned.
- **Dark semantic.** `--brand` `→ #86a4ff`, `--ready` `→ #52c496`, `--blocked` `→ #e0a866`, `--danger` `→ #ef8173` with their `-soft` pairs, and `--toast-link` `#1a3aa3 → #a9bfff`.
- **Shadows.** `--sh-1…3` in both themes.

Identity hues `--t1…--t8`, `--g*` and `--m-*` are **unchanged**, and they still clear ΔE 15 against the retuned functional colours (§6).

---

## 11. Appendix — Tailwind `theme.extend` (reference only)

> **This is not the shipped format.** The codebase uses plain CSS custom properties (ARCHITECTURE §3). The mapping exists so anyone thinking in Tailwind reads the same scale. Every value points at the CSS variable, never at a copied hex.

```js
// tailwind.config.js — REFERENCE ONLY, not used by src/
theme: { extend: {
  colors: {
    page:'var(--page)', surface:'var(--surface)', raise:'var(--raise)', sunk:'var(--sunk)', overlay:'var(--overlay)',
    ink:{ DEFAULT:'var(--ink)', 2:'var(--ink-2)' }, muted:'var(--muted)', faint:'var(--faint)', 'faint-deco':'var(--faint-deco)',
    rule:{ DEFAULT:'var(--rule)', 2:'var(--rule-2)' }, line:'var(--line)',
    brand:{ DEFAULT:'var(--brand)', soft:'var(--brand-soft)', ink:'var(--brand-ink)', on:'var(--on-brand)' },
    ready:{ DEFAULT:'var(--ready)', soft:'var(--ready-soft)', on:'var(--on-ready)' },
    blocked:{ DEFAULT:'var(--blocked)', soft:'var(--blocked-soft)' },
    reading:{ DEFAULT:'var(--reading)', soft:'var(--reading-soft)' },
    danger:{ DEFAULT:'var(--danger)', soft:'var(--danger-soft)', on:'var(--on-danger)' },
    t:{1:'var(--t1)',2:'var(--t2)',3:'var(--t3)',4:'var(--t4)',5:'var(--t5)',6:'var(--t6)',7:'var(--t7)',8:'var(--t8)'},
    m:{ comics:'var(--m-comics)', books:'var(--m-books)', watch:'var(--m-watch)', music:'var(--m-music)', games:'var(--m-games)' },
  },
  borderRadius:{ cell:'3px', sm:'6px', md:'8px', lg:'12px', xl:'16px' },
  spacing:{ 0.5:'2px', 1:'4px', 1.5:'6px', 2:'8px', 3:'12px', 4:'16px', 5:'20px', 6:'24px', 8:'32px', 10:'40px' },
  fontSize:{ kicker:['11px','14px'], caption:['12px','16px'], 'body-sm':['13px','18px'], body:['14px','20px'],
    'row-title':['15px','20px'], section:['12px','16px'], title:['32px','36px'], 'title-desk':['40px','44px'],
    display:['40px','40px'], 'display-desk':['48px','48px'] },
  fontFamily:{ sans:'var(--sans)', mono:'var(--mono)' },
  boxShadow:{ 1:'var(--sh-1)', 2:'var(--sh-2)', 3:'var(--sh-3)', halo:'var(--halo)', focus:'var(--focus-ring)', 'glass-hi':'var(--glass-hi)' },
  transitionDuration:{ 1:'100ms', 2:'150ms', 3:'200ms', 4:'300ms' },
  transitionTimingFunction:{ out:'cubic-bezier(.2,.8,.2,1)', in:'cubic-bezier(.4,0,1,1)' },
  backdropBlur:{ glass:'20px' },
}}
```

---

## 12. Proposed deviations

| # | Deviation | Reason | Screens |
|---|---|---|---|
| **D1** | The telescope becomes **horizontal** (ARCHITECTURE §4 and DIAGRAMS §3b describe vertical rails; `allocate()` semantics unchanged, H becomes W). | Gesture conflict with vertical scroll, about 200px of height recovered, still fits at 360px (§1). | home, telescope, krakoa, watchlist (2-rail), dashextras, states |
| **D2** | Dark `--sunk` sits **below** `--surface`. The brief's list "`--page < --surface < --raise < --sunk`" reads as ascending, but `--sunk` means recessed. In dark, `.tag`, `.bdg.dn` and the stepper, which use `--sunk`, gain a 1px `--rule` ring so they read as inset chips, not holes. | Meter tracks and empty cells looked raised in dark (Review N D1). | all, dark |
| **D3** | `.toast` reads `--toast-bg` / `--toast-ink` instead of inverting `--ink` / `--page`. The class name is unchanged. | A light slab in dark mode is the brightest thing on screen; that is not low-glare. | dashextras, queue, spine, range, batch |
| **D4** | Selected **chip** = neutral inverse (`--ink` / `--page`). Selected **segment** = raised pill on `--sunk`. Neither uses a `--brand` fill any more. | `--brand` means position or primary action; a selected filter is neither. Three blue fills competed on `status`. | runs, blist, watchlist, status, settings, bdash, plan, capture, franchise |
| **D5** | `h3.s` is 12px caps +0.06em `--ink-2` (was 13px sentence case `--muted`). Only `text-transform` changes, not the copy. | Section heads were weaker than the rows they head. | all dashboards and lists |
| **D6** | `.more` "All N" is a quiet `--brand` text link (13/18 500) instead of a `--brand-soft` pill. | Four blue pills above the fold on `home`. | home, bdash, watchlist, status |
| **D7** | `.telecard .kick` and `.hero .kick` go from `--brand` to mono `--faint` caps. | Blue means position; a label is not a position. E21's medium accent stays on the `h1`. | home, spine, krakoa, watchlist, bdash |
| **D8** | `--faint-deco` is darkened to ≥ 3:1 so it can outline controls (cells, stubs, off switch tracks, stack buttons). ARCHITECTURE says "rules and outlines only"; this keeps that role and adds the 1.4.11 floor. | Cells and stubs are links, and their boundary must be 3:1. | all |
| **D9** | Stubs carry their `+N · Nk` count in the accessible name, ladder and popover, not inline. The spec says "labelled with a summed issue count". | "+30 · 843" cannot fit in 14px at 11px text. | telescope, home (overflow cases) |
| **D10** | New *floored* dot on cells shown larger than scale, with a legend. | A short run must look intact without pretending to be proportional. | telescope, home, krakoa |
| **D11** | Phone plan-rail footers drop the grey *Nk room* badge and show only the amber overage. Desktop keeps both (M-06). | "56k room" wraps to two lines in a 62px column. | bdash, plan, planmonth |
| **D12** | Glass α is .90, not the typical .6–.8. `--ready` text is barred from glass. | Worst-case contrast (§8). | all chrome |
| **D13** | A spine-row cover is **28×42** (compact 20×30), not `.cv.s` 36×54. The hero, the dashboard rows and the §9 skeleton keep 36×54. | At 54px, `.cv.s` made every spine row 54px tall, but §5 and ARCHITECTURE §4 say 48 (3rem), and spine v2 keeps 48. A 2:3 cover at 42px leaves 3px above and below. | spine, krakoa, states |
| **D14** | The reading-order position moves from the cover tile to the ordinal gutter. `krakoa` drew it on the tile (*the 119 on the cover tile*), and the shipped row (task 0.8b) puts `sequence` in the trailing column. The text fallback now shows the issue number. | One number in one place. The gutter matches the head pill, and the cover column holds a cover. | spine, krakoa |
| **D15** | Hide read leaves one stub **per contiguous hidden stretch**, not one per era. | Reads are not always a prefix of the era. With 39–41 and 47 read, a single stub per era cannot sit where its rows were. In the common case, reading from the top, it is one per era anyway. | spine, krakoa |
| **Conflict** | ARCHITECTURE §4 says the run-list switch is "Show N hard-blocked; N is around 180 on the current graph, not 27", but the mockup copy is *Show 27 hard-blocked*. The specimen uses the mockup copy (the mockup wins on copy); the figure is illustrative (D-7). | Flagged, not resolved. | runs, specimen |
| **Conflict** | The spine hero badge reads `◐ 42 / 381` (42 read). But the head pill, `issuedetail` (*#142 is issue 43*) and §2.6 all put #141, the first unread issue, at ordinal 42, which means 41 read. `krakoa` has the same split: its tile says #8 is 119, and its head pill says 118. Spine v2 numbers the gutter from the head pill (#141 = 42) and leaves the badge alone. The figures are illustrative (D-7). | Flagged, not resolved. | spine, krakoa, issuedetail |
| **Conflict** | The brief says the thumb bar is "fixed at the bottom of dashboards". M DN-2 (a) chose header buttons on *desktop* dashboards. The frames follow DN-2: bottom bar on phone, none on the desktop telecard frames. | Flagged for the owner. | home, bdash, watchlist (desk) |

### Considered, not adopted (Oct 2026, spine v2)

These ideas came out of a comparison with another reading-order app. One line each, with the reason.

| Idea | Why not |
|---|---|
| A per-row outbound **Read** button that links to a reading source | `--brand` means position or the primary action, and a blue button on every row is the problem D4 and D6 fixed. If links to reading sources ever arrive, they go in `issuedetail` only. |
| A **condensed display face** for run and issue titles | One type system covers comics, books and watch. Inter Tight and JetBrains Mono stay (§5). |

---

## 13. Checklist — §1 non-negotiables

| Rule | Satisfied by |
|---|---|
| `--ready` = read or done; every meter fills `--ready` | Read segments, cell fills, `.meter` and `.emeter` (§7, specimen B3); nothing else is green except `ready` badges |
| `--brand` = position and primary action | Head cell, halo, bracket, head pill, the head row's ordinal (`--brand-ink`, §5.1), primary buttons, focus ring. The next-issue strip is tonal, and only *Resume* is blue (§9). Kickers (D7), chips and segments (D4) and "All N" pills (D6) are removed from blue. |
| `--blocked` amber = held; clears on decision | Blocked badge, plan hatch, fifth lane, `.decide`, offline strip, rate-limit line. Settled → grey `--hatch-settled` + `.decide.settled` (A4.2) |
| `--danger` only destructive or validation; never on a dashboard | Only the *Drop* buttons in the specimen (sheet and review context). The API error line is neutral (§9). No telescope or plan frame uses `--danger`. |
| `--t*` / `--g*` ≥ ΔE 15 from ready, blocked, danger | §6 ΔE table, both themes, all pass |
| Anything without meaning is grey | Cover placeholders `--sunk`, stubs, ticks, rules, empty cells, room badges, the ordinal gutter (except the head's), the release-date column, the hidden-read stub, the *Hide read* chip (D4 neutral) |
| `--on-*`, never literal `#fff` | Every filled control in the frames uses `--on-brand`, `--on-ready` or `--on-danger`; the dark values are `#0a0c10` (§6 pairs) |
| `--faint` text-safe; `--faint-deco` rules only | `--faint` ≥ 4.5 on all five surfaces (§6). `--faint-deco` used for rules, ticks and outlines only, now ≥ 3:1 (D8) |
| 44px thumb bar and icon buttons; nothing under 24×24 | Thumb bar 44, search 44×44, sheet close 44, tabs 44, chips and segments 32 with 44 hit, Name it 24, plan blocks ≥ 24 hit (stack rule), telescope cells ≥ 14/16 wide × 18–28 tall inside a 44px slider row |
| Real buttons or links with names; glyph + text | *Hide read* is a `<button aria-pressed>`; the hidden-read stub is a `<button aria-expanded>` with its count in its name; the ordinal gutter is `aria-hidden` and the ordinal is in the row's name (*42 of 381, Uncanny X-Men #141*); covers are `alt=""` beside a named label; cells `<a>` with `aria-label`; rails `role="slider"`; badges glyph + text + `aria-label`; switch `role="switch"`; stepper `role="group"` |
| Hue identifies data, never navigation | Tab underline and `h1` unit badge use `--m-*` only (as decided). Sidebar icons are neutral; telescope and plan hues come from `--t*` / `--g*` data. Real covers are shown as they are: never tinted, never glowing. |
| Read-elsewhere hint grey and dashed, never green | Dashed `--muted` segment and `.seen` hint (specimen B3). *Hide read* hides only rows read here, so a row read elsewhere stays visible with its hint |
| Plain CSS custom properties | `tokens.css`; Tailwind appears in §11 as reference only |
| Thumb bar fixed at the bottom with the mark verb primary | Phone frames A1.1 and A1.4; the verb names the label |
| No progress against the catalogue | Track rail cells fill by their own block's share; the catalogue appears only as grey provenance text |
| A track is a row of its blocks with `read / total` as text | Track rail plus ladder `81 / 2,180 read` (A2.2) |
| Position drawn, not counted | Telescope rails, brackets and head; plan rail against the rule |
| Sample figures illustrative | Stated in the frame notes and the intro |
| No `src/` code; design artefacts only | Everything is in `design/` |
| No renamed or removed tokens or classes | §10: additions and value changes only |
| No decorative gradients, no red on dashboards | Gradients are used only as hatch or tick textures that carry meaning; zero `--danger` on dashboard frames |
| Ambient tone carries no state (feel pass) | `--art` is clamped content colour, never a meaning, and can be switched off; every badge and fill keeps its token |
| No streaks, confetti or catalogue progress (feel pass) | The lens, the *Since Tuesday* stack and the rollup are run-relative or this-year counts. Completion is a record, not a celebration |
| Reduced motion (feel pass) | Every feel-pass movement uses `--dur-*` and goes to 0. The colour hold (`--dur-hold`) stays so the confirm state is still seen |


---

## 14. Feel pass — screens and behaviour (2026-10-05)

Drawn in `Ledger Feel Review.dc.html`, at 390 × 844 in dark and light, plus 768 × 1024 for the tablet and, from 2026-10-06, 1280 × 900 and 1024 × 768 for desktop (§14.6).

### 14.1 Dashboard slots (comics; books and watch follow the same pattern)

| Slot | Content | Weight |
|---|---|---|
| 1 Now (hero) | Art band on `--art`: cover (`--cover-hero`), *Up now* kicker, `hero-num`, `story`, run · creator. Then the *This stretch* lens with a count (`45 of 381 read`), the *Since Tuesday* stack of up to 4 covers with a count, and *Also reading* as one row with a 32px secondary verb. | Only large element; `--r-hero` |
| 2 Next | Up next shelf, numbered in queue order, readiness badges unchanged, **Start** on the first card, **Reorder** on the slot head | Shelf |
| 3 Position | Telescope card, unchanged (horizontal, 14px min cell), plus the ladder | One card |
| 4 Situation | *Ready when you are*: at most three rows, plus an *All N* text link | Group |
| 5 Rollup | *2026 so far*: three this-year counts on `--raise`. Never the catalogue | One line of numbers |
| Thumb bar | Primary mark verb naming the label, `+ batch`, search | Fixed, 44px |

**Books:** Now is the book in hand (cover, title, author, `p. 212 of 468`, a 6px `--ready` meter, sittings). Position is the single-quarter strip (FP-D8). **Watch:** Now leads with a 16:9 still and a one-cell-per-episode strip. Position is the 2-rail telescope (show → season), and *Paused* rows are grey.

### 14.2 Empty and caught-up states

- **Between books** (books): a 72px cover of the last finished book with a `--ready` check, a `✓ finished · Sun` badge, *Between books.*, a line saying what you finished and how long it took, the top of the quarter's plan, and *Pick something else*.
- **All caught up** (comics): the same shape. The badge reads `✓ caught up · date` and the headline *All caught up.* A *Coming out* list shows the next release of each monthly run, with the date in mono `--ink-2` and a grey `in N days` chip (a date has no colour meaning). Then the top of Up next with its readiness badge, and *Pick something else*. Position uses the telescope empty variant without its button (FP-D13). The thumb bar verb is *Start {top of Up next}*.

### 14.3 The mark answers back (P2)

| t | What happens |
|---|---|
| 0 | Press: scale .97, brightness .88, `--dur-1`. The write is optimistic. |
| 120ms | Confirm: the button turns `--ready` / `--on-ready` and reads *✓ #141 read*. The lens cell fills (scale .5 → 1.12 → 1, `--dur-4`). A `✓ read` stamp lands on the hero cover. The counts tick (each number rises 70% with a fade, `--dur-4`): run read, *Since Tuesday*, this year. The run-rail segment grows and the head pill slides (`--dur-4`). The toast enters (12px rise, `--dur-4`). |
| +`--dur-hold` | The green holds for 600ms. This hold is kept under reduced motion. |
| 1.3s | Next: the next issue slides in from 20px right. A read-elsewhere issue shows the dashed grey hint, never green. The button returns to `--brand` with the next label, and the marked cover joins the stack. |
| 8s | The toast's 2px `--brand` countdown ends (it pauses on hover or focus) and the toast leaves. **Undo** reverses every step. |

Announced through the toast (`role="status"`). Under `prefers-reduced-motion`, every movement is instant and the states are the same.

### 14.4 Completion

- **Run complete** (FP-D11): a centred art band with the key art at 120 × 180, a grey `✓ read · month` badge, *Finished.* in display 44/46, the run and issue count, and the date span with its duration. Then a card with the run rail fully green (it fills once over `--dur-fill`) and the block rail. Then *What this opened* (readiness badges, *All N newly ready*), and one closing `line`. The verbs are *Start {next in block}* and *Not now*.
- **Block complete** (FP-D14): the block's covers fanned out (60 × 90, overlapping by 16), a grey badge, `X-Men · block 1 of 7`, *Foundations, done.*, and the run count, issue count and span. The track rail is the record: cell 1 fills (`--dur-fill`), then the head ring moves to block 2 (`--dur-4`). Then *The block* (its runs, each with a `--ready` check), *What this opened*, and a closing line. The verbs are *Start block 2* and *Not now*.

### 14.5 Tablet, 768–1023px (D-33)

- **Rail.** A 72px rail on `--surface` with a right `--rule`. Each item is a 56px target, with a 20px icon in a 48 × 28 pill over an 11px label. The current item has a `--raise` pill and a 3px `--m-*` bar, the same hue rule as the tab underline. Search and Settings sit at the foot. There are no tooltips. **Nov 2026 (MR-D5):** under the *L*, a `--sunk` well holds all five media (58 × 46 each, 18px icon over its 11px name, the current one a raised `--surface` pill); after the medium's items and a rule come Inbox, Progress and Activity. **Dec 2026 (D-190):** in a short window only the medium's screens scroll; the *L*, the well, the rule, Inbox, Progress, Activity and the foot with Search and Settings stay in view. Under 740px tall the whole rail scrolls as one column, so the foot is never pushed past the window. Neither draws a scrollbar or scrolls sideways, and keyboard focus scrolls an item into view.
- **Column.** One content column with 32px padding, and h1 40/44.
- **Hero.** Horizontal: a 150 × 225 cover, with the number (56/60), story, run and the lens to its right. *Since Tuesday* and *Also reading* share one row, split in two.
- **Shelf.** 5 covers visible, with a 16px gap.
- **Telescope.** Phone sizing (`--tele-*` changes only at 900px), with W = column − 2 × 20 − 44 (548 at 768). The ladder becomes three columns.
- **Side rail.** The desktop side rail stacks below as two columns, 1.5 : 1 (*Ready when you are* | *2026 so far*).
- **Thumb bar.** It spans the content column at 48px.

Interaction follows the pointer, not the width (D-33).

### 14.6 Desktop, 1024px and up (D-33)

Drawn in `Ledger Feel Review.dc.html` §11, at 1280 × 900 and 1024 × 768, palette 1c, dark and light. /watch is not drawn yet.

- **Sidebar.** *(Superseded Nov 2026 by §17.1, MR-D4: the media switch is a list of five with the current medium open; Search · Ctrl K sits under the wordmark; Inbox, Progress and Activity form an* Across media *group.)* 1280px and up: 224px (`--side-w`) on glass over `--page`, with a right `--rule`. From the top: the wordmark (display italic 24), the media switch (a three-way segmented well on `--sunk`, current segment `--surface` + `--sh-1`), the medium's items (comics: Dashboard · Status · Runs · Tracks · Add; books: Dashboard · Status · Plan · Shelves · Top · Add), a `--line` rule, the global **Inbox** with a mono count, and the sync pill in the footer. Items are 40px tall, with a neutral 20px icon and a 14px label. The current item gets `--raise` and the 3px `--m-*` bar (the same hue rule as the tablet rail). Icons are never track hues.
- **Icon rail.** *(Nov 2026, MR-D5: the well of media becomes one switch button with a flyout of five; see §17.1.)* 1024–1279px: 64px (`--rail-w`), the same order. The media switch becomes a vertical well of three icons, items are 44 × 40, the Inbox count becomes a badge on its icon, and sync shrinks to its dot. Every item has an `aria-label` and a tooltip (`--overlay`, `--sh-2`, `--rule-2` ring, 12px to the right) that shows on hover after `--dur-4` and straight away on focus-visible.
- **Column.** A content box of max 1056px (`--content-max`) with 32px padding, centred in the space beside the nav, never pinned to it. Inside: main `minmax(0,1fr)` plus the side rail, 304px with a 32px gap at 1280+ (main = 656) and 280px with a 24px gap at 1024–1279 (main = 592). h1 40/44 (`--fs-title-desk`).
- **Header.** *(Nov 2026, MR-D4: the* Search *verb leaves the header; search is in the sidebar and the icon rail.)* A sticky glass band holding the h1 and the dashboard verbs, primary last (D-25): comics *Search · + batch · Mark #141 read*; books *Search · Finished it · Log pages*; empty states *Search · Start {next}*. 44px, `--r-md`. The primary names the issue or book. A long title truncates and keeps the full text in its accessible name. The lede scrolls under the band. The *N in inbox* chip goes (FP-D16).
- **Hero.** Horizontal, as on the tablet. Cover 168 × 252 at 1280+ (`--cover-hero`), 150 × 225 at 1024–1279. Padding and gap 24/28 at 1280, 20/24 at 1024. Number 56/60 (`--fs-hero-num-desk`), and the books title 32/36 (`--fs-hero-name-desk`). The hero is never wider than main. The lens and the books meter are capped at 480px (`--lens-max`), about 18px per cell. *Since Tuesday* and *Also reading* split the footer 1 : 1; Also reading stays in Now.
- **Shelf.** One scrolling row, contained in main (FP-D18). Four full covers plus 80px at 1024, five plus 16px at 1280. ‹ › buttons page by the visible count, only under `(hover:hover) and (pointer:fine)` and only when the row overflows.
- **Telescope.** Desktop sizes (from 900px). W = main − 2 × 20 − 72 = 544 at 1280 and 480 at 1024. `allocate()` is unchanged. Ticks use niceStep: 5 here, with a major tick every 25. The ladder is three columns.
- **Side rail.** *Ready when you are* then *2026 so far* (books: *On deck* then *2026 so far*), `position:sticky; top:104px`. Slot order is unchanged in the DOM: Now → Next → Position in main, then Situation → Rollup in the side rail.
- **Hover reveals.** Behind `(hover:hover) and (pointer:fine)`: side-rail row verbs (*+ Up next*, *Plan*) show on row hover or `:focus-within`, and the row turns `--raise` over `--dur-1` (FP-D15). On coarse pointers they are always shown.
- **Run page and completion.** A centred column of max 784 (720 content), no side rail. The art band sits inside the column with `--r-xl` corners (FP-D17). Key art 160 × 240; the block fan is 80 × 120, overlapping by 20. Block complete puts *The block* and *What this opened* side by side. The thumb bar stays (D-25): glass across the content area, buttons held to the 720 column, 48px, primary first.
- **Toast.** Bottom centre of the content box, 24px up on dashboards (there's no thumb bar to clear), and above the thumb bar on the run page.

Interaction follows the pointer, not the width (D-33).

---

## 15. Copy (P7, approved 2026-10-05)

| Before | After |
|---|---|
| 2 runs in flight · 12 up next · 41 ready to start | 14 issues since Tuesday. Next up: Days of Future Past. |
| PICK UP WHERE YOU LEFT OFF | Up now |
| Unlocked and waiting | Ready when you are |
| costs 4,173 | 4,173 to unlock |
| Marked read · Undo | #141 read · 46 of 381 in Uncanny X-Men · Undo |
| Nothing in progress (books) | Between books. |
| Nothing in progress (comics) | All caught up. *(lede: X-Men #9 is out Wed 22 Oct.)* |
| 73 of 10,834 issues logged. Kept small and last… | (moved to Stats) |
| ✓ read · Oct 2026 (badge only) | Finished. Uncanny X-Men, all 381 issues. Mar 2025 – Oct 2026. |
| (none: block completion was not drawn) | Foundations, done. Five runs and 664 issues, ending with Excalibur. |

Voice: sentences in place of tallies, plain verbs (*to unlock*, *ready when you are*), no exclamation marks, no streak or scoring language. A closing line may name a record (*The longest run you've finished so far.*), but never a goal.

---

## 16. Feel-pass departures (accepted 2026-10-05)

These are numbered D1–D14 in `Ledger Feel Review.dc.html` §9 and prefixed FP- here, so they don't collide with SG-D1…SG-D12. FP-D1…FP-D12 were accepted by the owner. FP-D13 and FP-D14 came with the new states and are adopted unless the owner rejects them. FP-D15…FP-D18 came with the desktop frames (review §11, 2026-10-06) and are adopted on the same terms.

| # | Departure |
|---|---|
| **FP-D1** | The telescope moves to slot 3 (Position), out of the Now telecard. The component is unchanged. |
| **FP-D2** | Up next is a cover shelf. Drag and keyboard reorder move behind a **Reorder** button that opens the existing list. |
| **FP-D3** | A *This stretch* lens in Now: 24 issue cells around the head, run-relative. |
| **FP-D4** | Removed from the dashboard: *Rest of block 1* (now in the ladder), *The frontier* (now on the run list), the provenance line (now on Stats). *Also in flight* becomes one line in the hero. |
| **FP-D5** | Fonts: IBM Plex Sans, Plex Mono and Newsreader. The phone h1 becomes 32/36 Newsreader 500. |
| **FP-D6** | Ambient art tone (`--art`), clamped, carrying no state, and switchable off. |
| **FP-D7** | The mark button turns `--ready` for `--dur-hold` and reads *✓ #141 read*. |
| **FP-D8** | The books Position slot is a single-quarter strip against the 760k rule. The full plan rail stays on /books/plan. |
| **FP-D9** | Copy changes per §15. |
| **FP-D10** | Radii: hero 20 (new), thumb-bar buttons 12 (was 8). |
| **FP-D11** | A run-completion state on the run page after the last mark: grey badge, green fills, *What this opened*. |
| **FP-D12** | Watch *Paused*: grey rows for shows untouched for more than 4 weeks. No new colour. |
| **FP-D13** | *(new, 2026-10-05)* On dashboards, the empty telescope (A2.2) drops its own Start button, because the thumb bar carries the same verb. |
| **FP-D14** | *(new, 2026-10-05)* Finishing a block steps the completion screen up a level: the block's covers fanned out, the track rail as the record, the block's runs listed, and *Start block 2*. |
| **FP-D15** | *(new, 2026-10-06, desktop)* Side-rail row verbs (*+ Up next* on Ready rows, *Plan* on On deck rows) are hidden at rest and revealed on hover or `:focus-within`, behind `(hover:hover) and (pointer:fine)`. Reason: at 280–304px a persistent button truncates every row name. On touch they stay visible. |
| **FP-D16** | *(new, 2026-10-06, desktop)* The *6 in inbox* chip next to the h1 is dropped at 1024px and up. Reason: D-33 puts a global Inbox (N) in the sidebar, and two counts for the same thing would compete with the header verbs. Phone and tablet keep the chip. |
| **FP-D17** | *(new, 2026-10-06, desktop)* The completion art band (FP-D11, FP-D14) is contained in the 720px run column with `--r-xl` corners, instead of running full-bleed. Reason: across 1056px or more, a full-bleed band is a wall of tone around a small cover, and the sidebar clips one side of it. Phone and tablet stay full-bleed. |
| **FP-D18** | *(new, 2026-10-06, desktop)* The Up next shelf stops at main's edge instead of bleeding (FP-D2). Reason: a bleed would run under the side rail. The partial last cover still shows that the row scrolls, and ‹ › paging is added for fine pointers. |

---

## 17. Mediums-Review — five media (2026-11-24)

Drawn on the `Mediums-Review` page of the Ledger canvas (`MR-Main`, `MR-A-*` … `MR-F-*`, `MR-Handoff`), palette 1c, every frame dark and light. Phones 390 × 844 (360 where width is tight), tablet 834 × 1112, desktop 1280 × 900 and 1024 × 768. The feel pass's language is unchanged: this section extends it to music and games, finishes watch, and records the changes the review makes. Where a frame here and `mockups.html` disagree, the frame wins until its task redraws the mockup in the same PR (D-40's rule, extended).

### 17.1 Navigation for five media

**The rule.** Where all five media fit with their names (the tablet rail, the 1280px sidebar), all five are always one tap away. Where they don't (the phone bar, the 1024px icon rail), the current medium is a button that switches it. A medium's own screens stay one tap away everywhere.

| Layout | Media | The medium's screens | Across media | Search |
|---|---|---|---|---|
| Phone (< 768) | Bar: *Ledger* · the current medium as a 44px button with a chevron, underlined in its `--m-*` (`aria-haspopup="dialog"`). It opens the **Switch medium** sheet: five rows, each its icon, name, the medium's Now in a few words and a mono count; the current one `aria-current` with a grey check. | The sticky tab row, unchanged | The tab row's end, after a 1px `--rule-2` divider: *Inbox* (mono count) · *Progress* · *Activity* | The bar, a 44px magnifier left of the 44px gear; opens *Search everything* (full-height sheet) |
| Tablet (768–1023) | The rail's `--sunk` well: all five, 58 × 46, icon over 11px name, current = raised `--surface` pill | Rail items, 56px targets | After a rule: Inbox (badge), Progress, Activity | Rail foot |
| Icon rail (1024–1279) | One 48 × 44 button: the current medium's icon and a chevron; opens a menu of five (`role="menu"`, arrows, Esc, focus returns) | Icon items with tooltips | After a rule, as icons | An icon above the switch |
| Sidebar (1280+) | *Media*: a list of five, 36px rows; the current one open (`aria-expanded`) with its items nested under it (34px, current = `--raise` + 3px `--m-*` bar); the others one-line links to their dashboards | Nested under the current medium | *Across media*: Inbox (mono count), Progress, Activity | *Search · Ctrl K* under the wordmark |

**Width at 360px.** 16 + 62 (wordmark) + 8 + 86 (*Comics ▾*, the longest) + 44 + 44 + 4 = 264px, leaving 96px whatever the medium.

**Items per medium.** Comics: Dashboard · Status · Runs · Tracks · Coming out · Add. Books: Dashboard · Status · Library · Plan · Shelves · Series · Top · Coming out · Add. Watch: Dashboard · Status · List · Franchises · Shelves · Add. Music: Dashboard · Status · Artists · Songs · Add. Games: Dashboard · Status · Coming out · Shelves · Add.

**`/`** redirects to the dashboard of the medium used last (unchanged). Settings → Appearance → *Start on* (*Last used* by default, or a medium) overrides it. With nothing used yet it opens `/comics`.

**Desktop header.** The dashboard verbs keep D-25's order, primary last, without *Search* (it is in the sidebar and rail).

### 17.2 Medium accents

The accent marks which medium a tab underline, rail bar or unit badge belongs to, always beside its name. It never fills, never means state, and never meets a meter.

| Token | Light | Dark | ΔE2000 ready · blocked · danger (light / dark) | ΔE to brand · comics · books · watch (light / dark) | Contrast as a 3:1 indicator on page · surface · raise · sunk · overlay |
|---|---|---|---|---|---|
| `--m-music` + NEW | `#a21caf` | `#e879f9` | 47.4 · 51.0 · 34.0 / 53.7 · 55.4 · 30.8 | 37.3 · 12.2 · 37.3 · 19.6 / 45.7 · 12.3 · 38.2 · 15.1 | light 5.76 · 6.32 · 6.01 · 5.21 · 6.32 · dark 8.02 · 7.45 · 6.79 · 8.22 · 6.42 |
| `--m-games` + NEW | `#2563eb` | `#6f9bff` | 45.5 · 52.4 · 44.0 / 51.5 · 52.1 · 41.1 | 13.4 · 15.1 · 18.0 · 36.5 / 20.5 · 15.5 · 20.1 · 33.7 | light 4.71 · 5.17 · 4.91 · 4.26 · 5.17 · dark 7.34 · 6.81 · 6.22 · 7.52 · 5.87 |

Measured from the hex values (sRGB, WCAG 2.x, ΔE2000 in CIELAB). Both clear the floor of 15 against every functional colour with a wide margin (lowest 30.8). Music vs games is 25.4 / 27.7. The two closest pairs, music vs comics (12.2) and games vs brand in light (13.4), are not legibility problems because an accent is never the only thing naming a medium; the second is MR-Q5. They reuse `--t2` and `--t1` as `--m-comics`, `--m-books` and `--m-watch` reuse `--t5`, `--t6` and `--t7`, so §6's identity table already covers them.

### 17.3 Watch

- **Unit.** The season. Nothing tracks episodes. The hero number is the season (`S4`, `--fs-hero-num` mono); the count is *3 of 5 seasons watched*; the verb is *Mark S4 watched*. No lens: Position already draws every season.
- **Now.** A 16:9 still (200px tall on the phone; 320 × 180 beside the text on the tablet and desktop), *Up now*, the show in Newsreader, the season number, its service, episode count and year, the count, the start, and *Where to watch* as a grey link. *Also* holds the second show in flight with a 32px verb.
- **Up next.** Posters (2:3), oldest added first, no Reorder; the slot's control is *All · Film · TV*.
- **Position.** Franchise → series: the coarse rail is the franchise's titles in release order (a film counts 1, a show its seasons), marked by the franchise's identity hue as the card's 3px stripe and a swatch beside *Franchise · release order*; the fine rail is the show's seasons. Unit badge *seasons*. A show in no franchise draws the 1-rail variant (§2.7).
- **Situation** *Paused* (FP-D12). **Rollup** films · seasons · shows finished. TMDB and JustWatch attribution in the footer.
- **Status.** In flight: *Watching* (shows with seasons left, each with its season verb), *Films* started, *Waiting for a new season* (grey rows with a grey `returning` badge and no verb; its foot carries *Checked 3 days ago · Check now*). Up next: oldest added first, the Film/TV control and grey genre chips. Done: by year, rating in mono; *Stopped* holds dropped titles with a grey `dropped` badge and their reason.
- **List and saved views.** Rows: title; *Directed by* / *Created by* with the person linked; mono *year · network or studio · length*. A saved view is a named filter plus titles added by hand (grey `added` tag) minus titles removed (*Removed from this view · N*, collapsed, each with *Put back*). *Add these N to a shelf…* acts on what the filter shows.
- **Sheets.** Film and show sheets carry the status control (*To watch · Watching · Watched · Dropped · Park*), rating, note, shelves, *Where to watch*, history. A show lists its seasons as tick rows (date, rating), each opening the season sheet in place with *‹ Show*. *Where to watch* older than 30 days turns `--faint`, the provider struck through, with *out of date · Check now*. *Check for new seasons* is a check you start; a new season moves the show back to *Watching* with a toast naming it.
- **Add.** One search across films and shows after three characters and a pause; *Watched through* (*none · S1 · S2 · S3*) on a show; the TMDB error is the grey × with *Save to inbox*.

### 17.4 Music

- **Unit.** The album. *Mark Sempiternal listened* marks every unmarked track listened; a skipped track stays skipped (MR-Q9). Album covers are square.
- **Now.** The cover, *Up now*, the album, the artist (link) and year, length in mono, and the **album lens**: one cell per track (listened `--ready`, the next one ringed `--brand` with `--halo`, skipped the dashed inset), with *6 of 11 listened · 1 skipped · next: …*.
- **Up next.** Albums from followed artists, oldest added first; control *All · New*; *Added from your Spotify follows* under a synced album; an announced album is a neutral placeholder with a grey *Coming Mar 14*.
- **Position.** Two rails: *Discography · release order* (cells sized by track count, measured against the release types you chose) over the album's tracks. **Situation** *Artists to get into*. **Rollup** albums · new artists · relistens.
- **Artist page.** Count and meter against the chosen release types (studio albums by default; EPs, singles, live and compilations are chips); *Listening · Following · Not following*; rows with status (glyph + text), rating and a ⋯ with *Not for me* (collapsed at the foot); sort by year or *Favourites* (median rank, songs in your top 10, songs ranked).
- **Song ranker.** As `thisorthat`: two button cards, *Pick 3 of at most 8*, grey *Skip*; resuming keeps placed songs. The list: one ranking across artists, handles for a fine pointer, *Move to…* (a numeric field with *Top · Up one · Down one*) for touch and keyboard.
- **Add and Spotify.** Artists with MusicBrainz's disambiguation; adding follows and lists albums to trim. Spotify follows without exactly one match wait under *Needs you* (*Choose* or *Search*); nothing is guessed.

### 17.5 Games

- **Two kinds, your call.** *Play through*: Want → Playing → Finished or Dropped. *In rotation*: Want → In rotation → Set aside; never Done. The status control changes with the kind.
- **Now.** What you are playing (cover, title, platform and kind in mono, hours logged), *Also* for a second play-through, and *In rotation* as a smaller group of three with no verbs.
- **Up next.** The stored queue, numbered, with *Reorder* (FP-D2), and *N to play through · about H h*.
- **Position: the time-to-beat bar** (new). A 28px rail scaled to the completionist estimate; logged hours fill `--ready`; 1.5px dashed `--ink-2` rules at the other two estimates; the 2px `--ink` head marker at the logged total; mono tick numbers under it; unit badge *hours*. The ladder: GAME (logged) and LEFT (*about 9 h of the main story · 25 h with extras*). It measures against the estimate you chose for the game (main by default).
- **Situation** the next three coming out at IGDB's precision, a moved date with *was Feb 2027* in `--faint`. **Rollup** finished · hours logged · in rotation.
- **Thumb bar** *Log time* (a sheet with a half-hour stepper and the total it will make) · *✓ Finished*.
- **Status.** In flight: *Playing*, *In rotation*, and *Set aside* collapsed. Up next: the queue with handles (fine pointer) and a row menu (*Move to top · Move up · Move down · Move to… · Someday*); the total counts play-through games only, a rotation game says *no total* and a game without an estimate *no estimate*, both `--faint`. Group by *None · Platform · Genre · Play style*, each group head with its count and hours. Done by year, *Stopped* for dropped.
- **Add.** Results with year, genres and platforms (yours first, bold with ✓); adding asks which of your platforms (one the game isn't on is `aria-disabled` with the reason), *Play through · In rotation* (a grey suggestion), and *Up next · Someday*. An unreleased game goes to Coming out.

### 17.6 The same everywhere

- **Status screens.** Every medium keeps *In flight · Up next · Done*, counts in mono, the `--m-*` underline; *Stopped* collapses at the foot of Done. Each tab's empty state is one `--raise` slate with one primary.
- **Empty first screens** (watch, music, games) are a full-width 52px search field and one line of help; music adds *Connect Spotify* as a secondary in a tonal well.
- **Errors from TMDB, MusicBrainz and IGDB** are the grey × line, then a slate with *Save to inbox* as the one primary.
- **Attribution** sits at the foot of every page that shows outside data, in 12px `--muted` above a `--line`.

### 17.7 Parked, Progress, Activity, offline, search

- **Parked** is one review at `/parked`, a group per medium in nav order, longest parked first. Verbs, all grey, one write with Undo each: keep (*Keep parked*), bring back (*Plan…* for books, *Up next* elsewhere; *Pick it back up* for something parked mid-way), let go (*Unlisted*, *Let it go*, *Off my list*, *Not for me*). One cadence in Settings; *Done reviewing* records it. Each dashboard's rollup shows *Review N parked →* while it is due; the Inbox's *Parked review* row counts every medium.
- **Progress** grows by kind: franchise and show (watch), artist (music), game series (games). Chips *All · Books · Comics · Watch · Music · Games* scroll.
- **Activity** (`/activity`): every finished thing, newest first, by month under year headings with the year's totals per medium in mono; medium chips and a year; undated reads in one *No date* group at the end.
- **Search on the phone:** *Search everything*, verbs first, then results by medium, your library only.

### 17.8 Review of the post-feel-pass drawings

Held: `progress`, `author`, `bookdetail`, `parked`, `follow`, `thisorthat`, `top`, `releases`, `series`, `shelves`, `plan`, `rebalance`, `moveplan`, `add`, `calibre`, `states`. Held with changes: `bdash` (6.21 levels, MR-D19), `blist` (genre row, dropdown chips, MR-D20), `status` (*Remove from Listen next* grey, MR-D16), `finishoffer` (capped toast, MR-D17), `settings` (stepper, Start on, Spotify, platforms), the tab row (part A), the stepper (MR-D18). 834px frames added: `bookdetail`, `thisorthat`, `top`, `rebalance` (and `moveplan` by its rule), `calibre`, `settings`. Every phone bar's U+26B2 or text gear becomes the drawn icon (§9 already required it).

**Where the book sits (6.21).** Under the hero band, above *Next in*: one row per level, outermost first (universe, else the author followed as Reading; series; subseries), at most three. Columns: an 84px mono kind key (UNIVERSE, SERIES, SUBSERIES, AUTHOR; each deeper level's key indented 10px with a hairline elbow), the name (wraps; universe, series and author are links), a 52px meter (`--sunk` track, `--faint-deco` ring, `--ready` fill) and `read / total` in mono, right-aligned. 12/16 type. A level the book lacks draws nothing; a book on none draws no block. On the tablet and desktop it sits in the hero's text column, capped at `--lens-max`.

### 17.9 Departures (MR-D)

Adopted unless the owner rejects them.

| # | Departure | Changes | Frames |
|---|---|---|---|
| **MR-D1** | The phone media bar’s three media links become one medium button (*Books ▾*) that opens a *Switch medium* sheet listing all five. | mockups phone bar (D-120) | A5, A6 |
| **MR-D2** | Search returns to the phone bar, left of the gear, and opens global search; the thumb bar’s search slot is retired on every dashboard. | §9 Thumb bar; FP frames | A5, F16 |
| **MR-D3** | The tab row gains *Activity* after *Progress*, and a 1px divider before the across-media group. | task 2.2i tab row | A7 |
| **MR-D4** | The desktop sidebar’s three-way media well becomes a list of five media with the current one expanded; *Search · Ctrl K* sits under the wordmark; the every-medium-expanded sidebar in later mockups is retired; dashboard headers drop their *Search* verb at 1024px and up. | §14.6 Sidebar, Header; LedgerNav | A9 |
| **MR-D5** | The 1024px icon rail’s media well becomes one switch button with a flyout of five; the tablet rail’s well holds all five with names. | §14.5, §14.6 Icon rail | A8, A10 |
| **MR-D6** | Two new tokens: `--m-music` (= `--t2`) and `--m-games` (= `--t1`), both themes. | tokens.css, §6 | A11 |
| **MR-D7** | Settings → Appearance gains *Start on* (*Last used* by default, or a medium) for what `/` opens. | settings | E17 |
| **MR-D8** | Watch Now: the season is the unit. The per-episode strip and *S4 E3* go, with no lens in their place; the hero number is *S4*; the verb is *Mark S4 watched*. | Feel Review §5; §14.1 Watch | B1–B6 |
| **MR-D9** | Watch Up next: *Reorder* is removed; the slot’s control is *All · Film · TV*; the shelf is oldest added first and says so. | Feel Review §5; FP-D2 for watch | B1–B6 |
| **MR-D10** | The telescope gains a 1-rail variant (a show in no franchise). Watch’s coarse rail is the franchise in release order, marked by its hue as a 3px stripe and swatch; the unit badge reads *seasons*. | §2.7 Variants; Feel Review §5 | B1, B2 |
| **MR-D11** | The watch desktop keeps the telescope in main, in slot order, where the mockup moved it to the rail. | watchlist desktop note | B5, B6 |
| **MR-D12** | Album covers are square at the cover width tokens (112, 150, 168; 44 in rows); watch stills are 16:9; game covers use the 2:3 boxes, IGDB art cropped. | §7 cover; §4.3 | B, C, D |
| **MR-D13** | Music’s Now lens is one cell per track; a skipped track reuses the read-elsewhere dashed inset (grey, never red). | FP-D3 lens | C1 |
| **MR-D14** | Games’ Position is a new component, the time-to-beat bar: scaled to completionist, logged hours in `--ready`, dashed rules at the other estimates, the head marker at the logged total. | §1 Position drawn; new | D1s |
| **MR-D15** | Status tabs for watch, music and games gain medium groups: *Waiting for a new season* and *Films* (watch), *Artists · listening* (music), *In rotation* and a collapsed *Set aside* (games), all inside *In flight*. | status | B7, C6, D8 |
| **MR-D16** | *Remove from Listen next* is grey, not red, matching *Remove from shelf*. | status (task 5.14) | E8 |
| **MR-D17** | The finish toast keeps one *Now reading* chip plus *+N · Follow…*; *Keep going?* moves into the Follow… sheet; *Rank it* keeps its row. | finishoffer; thisorthat | E10 |
| **MR-D18** | The stepper’s number can be typed and a held button repeats (§9 rewritten); steppers sit on `--sunk` in sheets too, so the batch and finish sheets are redrawn from `--raise`. | §9 Stepper; batch, finish sheets | E11 |
| **MR-D19** | *Where the book sits* gains the ladder’s mono kind keys, an indent per level and fixed meter and count columns. | bdash (2.2g, 6.21) | E1–E6 |
| **MR-D20** | Library at the phone: *Owned* and *Sort* become dropdown chips on one row; the genre chip row is drawn. | blist | E7 |
| **MR-D21** | The parked review covers every medium, grouped by medium in nav order, with one cadence; the Inbox row and the dashboards’ line follow. | parked, capture, settings | F1–F4 |
| **MR-D22** | The offline strip and sync pill gain three states: retrying (amber, held, with a countdown), failed (grey ×, the row shows its real state) and undone while queued (grey). | §9 Sync pill; states | F11–F15 |
| **MR-D23** | Progress grows by kind (franchise, show, artist, game series) and its chips run to five media. | progress | E9 |
| **MR-D24** | Status controls for watch, music and games fill *Dropped*, *Skipped*, *Set aside* and *Park* grey when chosen, as books’ DNF and Park. | blist status control | B20, C11, D13 |

### 17.10 Decisions for the owner (MR-Q)

Each is drawn as recommended.

| # | Question | Recommendation | Considered |
|---|---|---|---|
| **MR-Q1** | How do five media fit the phone bar? | A medium switcher: *Books ▾* in the bar, a sheet with all five (A5, A6). | Five text tabs with no wordmark (A2): no room for search or a sixth. Icons with the current one named (A3): four of five are icons alone and the bar reflows. Three + More (A4): two media hidden for good. A bottom nav: the thumb bar owns the bottom. Swiping between media: undiscoverable and fights the shelves’ sideways scroll. |
| **MR-Q2** | What does `/` open? | The medium you used last (unchanged), plus a *Start on* setting. | Always one medium. A cross-media *Today* page: a sixth dashboard that breaks the five slots and repeats Progress. |
| **MR-Q3** | Where do Inbox, Progress and Activity live? | The tab row’s end after a divider; the sidebar’s *Across media* group; the rails after a rule. | Inside the Switch medium sheet only (hides Inbox’s count); a sixth pseudo-medium called Ledger in the switcher. |
| **MR-Q4** | Where is search on the phone? | In the bar, every screen; retire the thumb bar’s slot. | Both (two buttons for one thing); the thumb bar only (screens without a thumb bar lose search). |
| **MR-Q5** | Which accents for music and games? | `--t2` fuchsia and `--t1` blue. Games vs `--brand` is 13.4 in light, and is always shown beside its name. | Indigo `#4143c7` / `#8696f5`: 18.2 from brand, but 9.8 from comics. Plum `#7b38a3` / `#c88ef1`: 6.3 from comics in dark. Teal: 13.2 from ready. |
| **MR-Q6** | Does watch get a stored queue? | No: oldest added first, filtered by Film/TV and genre. | A watch queue with Reorder, like comics’; a single *Tonight* pin. |
| **MR-Q7** | What fills watch’s Situation slot? | *Paused*, as the feel pass drew it (FP-D12). | The mockup’s *What’s reachable* counts (seasons ready, shows never started, films waiting). |
| **MR-Q8** | Where does a caught-up show go when a new season appears? | Back to In flight under *Watching*, with a toast naming the season. | Up next (as a new title would). |
| **MR-Q9** | What does marking an album listened do to its tracks? | Marks every unmarked track listened; skipped tracks stay skipped. | Album status independent of tracks; require every track first. |
| **MR-Q10** | What is the control on music’s Up next? | *All · New* (released in the last 90 days). | An artist filter; a stored queue with Reorder. |
| **MR-Q11** | Do artists get a hue on the discography rail? | No: grey, since one artist’s rail has nothing to tell apart. | A `--t*` per artist, as franchises have. |
| **MR-Q12** | What is the song ranking’s scope? | One list across every artist, viewable by artist or year. | One ranking per year (books’ Top); one per artist. |
| **MR-Q13** | Where do a game’s hours come from? | You log them (*Log time*, a stepper). | Percent complete; a Steam or PSN sync (accounts, an outside call, and partial coverage); no hours, Position as estimate only. |
| **MR-Q14** | Which time-to-beat estimate measures a game? | Your choice per game, main by default. | One global setting. |
| **MR-Q15** | Where do set-aside rotation games go? | A collapsed *Set aside* group at the foot of In flight. | Done’s *Stopped* (but they never finish); not listed anywhere. |
| **MR-Q16** | How does the parked review read with several media? | One review, a group per medium. | One list by age, mixed media; a separate review per medium. |
| **MR-Q17** | One parked cadence or one per medium? | One. | Per medium (five settings for one habit). |
| **MR-Q18** | Steppers on `--sunk` or `--raise`? | `--sunk`, as §9 says, sheets included. | `--raise`, as the batch and finish sheets are drawn. |
| **MR-Q19** | Cap the finish toast? | Yes: one chip and *+N · Follow…*. | Keep it as built; move the offer to a sheet that opens after the finish. |
| **MR-Q20** | Where do undated reads go in Activity? | One *No date* group at the very end. | A *No date* group in every year. |
| **MR-Q21** | When does the Metron check for comics releases run? | Only when you tap *Check now*. | A weekly background job (still never at render). |
| **MR-Q22** | How does *Where to watch* refresh? | Only on *Check now*; greyed after 30 days. | On opening the sheet: an outside call when a page renders, which the rules forbid. |
| **MR-Q23** | Game cover shape? | 2:3, IGDB art cropped a little. | A 3:4 box and new cover tokens. |
| **MR-Q24** | Rule check: is *Log time* a “mark verb”? | Yes: the thumb bar’s first slot is the medium’s commonest write. For games that is logging time, not finishing. | Make *✓ Finished* primary and *Log time* secondary, which keeps the rule literal and buries the daily action. |
