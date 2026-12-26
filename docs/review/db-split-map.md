# Splitting `writes.ts` and `queries.ts`: what goes where

The map for roadmap 6.79 and 6.80 (D-282). The reasons are in
`docs/review/architecture-review.md` § AR-2 and § AR-3; this is the list each move PR works from.

Written by a script from `266c378d` (2026-12-26), with the TypeScript parser. It places every
top-level declaration once, and finds no circular value import and no module that needs one from a
later PR. It matches by name, so the type-check is the final word on each move.

**If the file has changed since:** a declaration that isn't listed goes with the code that uses it.
A listed one that is gone, or has moved to a module of its own, is skipped. Say so in the PR and correct this file in it.

**How to read it.** *PR n* is the split's own order, one task each. *Exported today* names stay on
the old file's re-export list until its last PR. *Shared with a sibling module only* names are private
today: they become exports of their module, and **don't** go on the re-export list. *Private* names stay private.

## `src/db/writes.ts`

364 declarations, 17 modules.

### `write-base.ts` · PR 2

- **Exported today:** `BOOK_STATUSES`, `SETTABLE_STATUSES`, `PARKS_FROM`, `IN_PROGRESS`, `RefusedStatus`, `isStamp`, `Tx`, `Period`, `textArray`, `addLock`, `shelfName`
- **Shared with a sibling module only:** `UNLISTS_FROM`, `stampOf`, `lockBook`
- **Private:** none
- **Imports values from:** neither file's other modules

### `inbox-writes.ts` · PR 3

- **Exported today:** `saveNote`, `NoteLink`, `resolveNote`, `reopenNote`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** neither file's other modules; types only from `write-base.ts`

### `settings-writes.ts` · PR 3

- **Exported today:** `saveReadingSettings`, `ParkedReviewChange`, `markParkedReviewed`, `undoParkedReviewed`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** neither file's other modules

### `calibre-writes.ts` · PR 3

- **Exported today:** `CALIBRE_DECISIONS`, `CalibreDecision`, `decideCalibrePair`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** neither file's other modules

### `listen-writes.ts` · PR 3

- **Exported today:** `ListenQueued`, `queueListen`, `moveListen`, `removeListen`, `restoreListen`
- **Shared with a sibling module only:** `lockListen`, `listenPosition`, `unqueueListen`, `restoreListenIn`, `LEAVES_LISTEN_QUEUE`
- **Private:** `inListen`, `listenable`, `parkedNow`, `listenLength`, `shiftListen`, `moveListenIn`
- **Imports values from:** `write-base.ts`

### `comics-writes.ts` · PR 3

- **Exported today:** `IssuePrior`, `redateIssue`, `RANGE_MODES`, `RangeMode`, `RangeDates`, `RangeResult`, `markRange`, `unmarkRange`, `removeIssueFromRun`, `MetronFacts`, `addVolumeRules`, `InsertResult`, `insertIssuesIntoRun`, `undoInsert`, `Queued`, `queueRun`, `moveQueued`, `removeQueued`, `restoreQueued`
- **Shared with a sibling module only:** none
- **Private:** `inQueue`, `queueRow`, `queueable`, `queueLength`, `shift`
- **Imports values from:** neither file's other modules; types only from `write-base.ts`

### `book-copy-writes.ts` · PR 3

- **Exported today:** `OWNED_FORMATS`, `OwnedFormat`, `CopyState`, `BookCopy`, `CopyChange`, `CopyWas`, `CopyTaken`, `CopyUnnamed`, `copyName`, `setOwned`, `addCopy`, `wantCopy`, `gotCopy`, `renameCopy`, `removeCopy`, `undoCopyChange`
- **Shared with a sibling module only:** `COPY`, `makeOwned`, `wantAgain`
- **Private:** `copyNamed`, `lockCopy`, `ownedOf`, `besideAny`, `dropCopy`, `idWasACopys`
- **Imports values from:** `write-base.ts`

### `book-shelf-writes.ts` · PR 3

- **Exported today:** `NewShelf`, `createShelf`, `undoCreateShelf`, `ShelfMove`, `moveOnShelf`, `undoShelfMove`, `ShelfRemoval`, `takeOffShelf`, `undoTakeOffShelf`, `ShelfNoteChange`, `saveShelfNote`, `undoShelfNote`, `ShelfDescriptionChange`, `saveShelfDescription`, `undoShelfDescription`, `ShelfRename`, `RenameRefused`, `renameShelf`, `undoShelfRename`, `ShelfDelete`, `deleteShelf`, `undoDeleteShelf`
- **Shared with a sibling module only:** `shelfNamed`, `newShelf`, `lockShelf`, `dropBareShelf`
- **Private:** `placementRow`, `shelfOrder`, `setShelfOrder`, `placementNote`
- **Imports values from:** `write-base.ts`

### `book-release-writes.ts` · PR 3

- **Exported today:** `ReleaseSource`, `ReleaseDay`, `WantedRemoval`, `removeWanted`, `undoRemoveWanted`, `DatedRelease`, `swapReleaseDate`
- **Shared with a sibling module only:** none
- **Private:** `lockWanted`, `wantedHeld`
- **Imports values from:** `write-base.ts`

### `book-name-writes.ts` · PR 3

- **Exported today:** `BookName`, `NameChange`, `NameTaken`, `NameEmpty`, `NameSpelled`, `NameSource`, `setBookName`, `useSourceName`, `undoBookName`, `keepBookName`, `unkeepBookName`
- **Shared with a sibling module only:** none
- **Private:** `lockName`, `nameTaken`, `authorHad`, `authorNamed`, `nameOf`
- **Imports values from:** `write-base.ts`

### `book-read-writes.ts` · PR 4

- **Exported today:** `StartAfterFinish`, `FinishFollow`, `redateBookRead`, `redateReadIn`, `undoBookRedate`, `ReadCopyChange`, `setReadCopy`, `undoReadCopy`, `NotRead`, `PastReadInput`, `PastRead`, `logPastRead`, `logPastReadIn`, `makeListenIn`, `undoPastRead`, `RankRow`, `RankChange`, `RankTarget`, `RankExit`, `rankingLock`, `rankRead`, `isRankExit`, `undoRank`
- **Shared with a sibling module only:** `checkListenCopy`, `latestRead`, `NO_START`, `asStart`, `newestRead`, `readSortsAfter`, `readBefore`, `keepFinishInStep`, `readDates`, `inTx`, `setRanks`, `rankedRead`, `leaveYear`, `asLeft`, `rankedAcross`
- **Private:** `ownsAudiobook`, `asFinish`, `readOf`, `sameDates`, `redateFinished`, `bookLogState`, `inRanking`, `yearRanking`, `rerank`, `MAX_RANK_ROWS`, `isRowId`, `isRankRows`
- **Imports values from:** `write-base.ts`; types only from `book-status-writes.ts`, `follow-writes.ts`

### `plan-writes.ts` · PR 4

- **Exported today:** `ClosedQuarter`, `placeInPlan`, `takeOutOfPlan`, `reorderQuarter`, `moveInQuarter`, `moveToSomeday`, `PlanEnd`, `PlanPrior`, `PlanMove`, `planMove`, `undoPlanMove`, `undoPlanMoves`, `Place`, `PlacedMany`, `PlacedSince`, `placeMany`, `undoPlaceMany`, `PlanBudget`, `PreviewAsk`, `previewPlanMove`, `Acceptance`, `parsePlanMove`, `Destination`, `SOMEDAY`, `Unparked`
- **Shared with a sibling module only:** `inPlan`, `planRow`, `PRIOR_FIELDS`, `assertOpen`, `closeGap`, `movePlan`, `takeFromPlan`, `isQuarter`, `restoreToPlan`, `toRead`, `promote`
- **Private:** `asPrior`, `nextOrdinal`, `insertPlan`, `isRanked`, `movePlanEnd`, `undoMoveIn`, `MAX_PRIOR`
- **Imports values from:** `book-read-writes.ts`, `listen-writes.ts`, `write-base.ts`; types only from `book-copy-writes.ts`, `book-release-writes.ts`

### `follow-writes.ts` · PR 5

- **Exported today:** `DeckedPrior`, `Decked`, `OnDeck`, `isDecked`, `FOLLOW_KINDS`, `FollowKind`, `AUTO_KINDS`, `AutoKind`, `isAutoKind`, `FOLLOW_STATES`, `FollowState`, `FollowValue`, `FollowPass`, `FollowPrior`, `setFollowPass`, `takeBackDecked`, `undoTakeBack`, `STARTED_DECISIONS`, `StartedDecision`, `StartedReview`, `isStartedReview`, `deckStartedSeries`, `skipStartedSeries`, `undoStartedSeries`
- **Shared with a sibling module only:** `followRow`, `followFinish`, `deckNext`, `stillDecked`, `undeck`
- **Private:** `FollowRow`, `followSet`, `LEVEL`, `leftAt`, `FINISH_LEVELS`, `DECK_LEVELS`, `placeable`, `placeDecked`, `StaleReview`, `stillStarted`, `markReviewed`, `review`
- **Imports values from:** `plan-writes.ts`, `write-base.ts`; types only from `book-read-writes.ts`

### `book-status-writes.ts` · PR 5

- **Exported today:** `BookStatusInput`, `BookStatusChange`, `saveBookStatus`, `SavedStatus`, `saveBookStatusIn`, `undoBookStatus`, `ReadDates`, `BookRedate`, `BookRedateInput`, `NoteChange`, `saveBookNote`, `undoBookNote`, `PositionChange`, `setBookPosition`, `undoBookPosition`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** `book-read-writes.ts`, `follow-writes.ts`, `listen-writes.ts`, `plan-writes.ts`, `write-base.ts`

### `plan-quarter-writes.ts` · PR 5

- **Exported today:** `acceptStretch`, `undoAcceptance`, `keepQuarter`, `undoKeepQuarter`, `markQuarterPlanned`, `undoQuarterPlanned`, `UnknownGenre`, `RecipeChanged`, `saveRecipe`, `QuarterCarry`, `undoClose`, `carryEndedQuarter`, `CLOSE_DECISIONS`, `CloseDecision`, `Decided`, `decideLeftover`, `nextQuarter`, `moveQuarterOverage`, `OverageTo`, `moveOverage`, `QuarterLayout`, `inTwoQuarters`, `evenOutQuarters`, `undoEvenOut`
- **Shared with a sibling module only:** none
- **Private:** `countCarried`, `inHandIn`, `quarterRows`, `layOut`
- **Imports values from:** `book-status-writes.ts`, `plan-writes.ts`, `write-base.ts`

### `book-add-writes.ts` · PR 6

- **Exported today:** `NewBook`, `BookItem`, `AddedEntry`, `Restored`, `Dated`, `Got`, `AddBooksResult`, `BookRow`, `AmbiguousSeries`, `createBooks`, `addBooks`, `restoreRemoved`, `HardcoverItem`, `PickedItem`, `PickedResult`, `addPicked`, `HandItem`, `AddBookItem`, `AddBookResult`, `addBook`
- **Shared with a sibling module only:** `plannedIn`, `byDay`
- **Private:** `Placed`, `sameDay`, `Refused`, `seriesFor`, `ownShelf`, `refuseDestination`, `placeDestination`, `writeDestination`, `booksNamed`, `sameBooks`, `removedBooks`, `HardcoverMatch`, `matchHardcover`, `copiesHad`, `copyHas`, `newBookRows`
- **Imports values from:** `book-copy-writes.ts`, `book-shelf-writes.ts`, `inbox-writes.ts`, `plan-writes.ts`, `write-base.ts`; types only from `book-release-writes.ts`

### `book-add-undo.ts` · PR 6

- **Exported today:** `undoAddBooks`
- **Shared with a sibling module only:** none
- **Private:** `undoInside`, `undoRelease`, `undoCopies`
- **Imports values from:** `book-add-writes.ts`, `book-copy-writes.ts`, `book-shelf-writes.ts`, `inbox-writes.ts`, `listen-writes.ts`, `plan-writes.ts`, `write-base.ts`; types only from `book-release-writes.ts`

## `src/db/queries.ts`

266 declarations, 17 modules.

### `query-parts.ts` · PR 1

- **Exported today:** `WithTotal`
- **Shared with a sibling module only:** `likeText`, `ownedAs`, `ownedFormats`, `inLength`, `inSeries`, `PlanFor`, `targetStart`, `newAuthor`, `plannedIn`, `bookWords`, `wordsEstimated`, `latestRead`, `filterTests`, `meets`, `notOnSheet`, `sheetPool`
- **Private:** `SqlPart`, `inGenre`, `isRead`, `fillsSlot`, `wordSource`
- **Imports values from:** neither file's other modules

### `library-queries.ts` · PR 1

- **Exported today:** `BookRow`, `OWNED_FILTERS`, `OwnedFilter`, `OwnedKind`, `listBooks`, `GenreChip`, `listCounts`
- **Shared with a sibling module only:** `bookListOrder`, `listOrder`, `STILL_TO_READ`
- **Private:** `LIBRARY_KEYS`, `libraryOrder`, `GroupCols`
- **Imports values from:** `query-parts.ts`; types only from `book-status-queries.ts`

### `shared-queries.ts` · PR 1

- **Exported today:** `healthCheck`, `WantedRelease`, `wantedReleases`, `InboxNote`, `unresolvedNotes`, `inboxCount`, `wordsPerPage`, `readingSettings`, `ParkedReview`, `parkedReview`, `ParkedBook`, `parkedBooks`, `CalibreRun`, `calibreRuns`, `calibreReports`, `lastCalibreSync`, `createdBookAuthors`, `waitingDecisions`, `notInCalibre`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** `library-queries.ts`, `query-parts.ts`

### `comics-queries.ts` · PR 2

- **Exported today:** `RunRow`, `listRuns`, `readyToRead`, `QueueRow`, `upNext`, `readyNotQueued`, `inProgressRuns`, `InFlightRun`, `inFlightRuns`, `DoneRun`, `doneRuns`, `nextUnread`, `runDetail`, `IssuePlacement`, `IssueCredit`, `IssueDetail`, `issueDetail`, `catalogTotals`, `trackSummary`, `volumeRules`, `addContext`, `AddContext`, `catalogMatches`, `metronFacts`, `liveRun`, `lastTouchedRun`, `runChoices`, `volumeMapCounts`
- **Shared with a sibling module only:** none
- **Private:** `runHeader`, `runSpine`, `runPrereqs`, `isDate`
- **Imports values from:** neither file's other modules; types only from `query-parts.ts`

### `plan-queries.ts` · PR 2

- **Exported today:** `planReminder`, `CloseBook`, `QuarterClose`, `quarterClose`, `endedQuarterInHand`, `QuarterLookBack`, `quarterLookBack`, `PeriodCapacity`, `planCapacity`, `YearCapacity`, `planYears`, `PlanDecision`, `planDecision`, `YearAcceptance`, `planAcceptance`, `OverageBook`, `planOverage`, `QuarterPace`, `quarterPace`, `readingPlanCount`, `quarterOverage`, `PlanBook`, `planBook`, `QuarterBlock`, `quarterBlocks`, `planRail`, `UnplannedBook`, `unplannedInHand`, `PlanRow`, `planRows`, `UnplacedBook`, `unplacedBooks`
- **Shared with a sibling module only:** `TOP_GENRES`, `planPeriod`
- **Private:** `capacityRows`, `emptyYear`
- **Imports values from:** `query-parts.ts`, `shared-queries.ts`; types only from `book-status-queries.ts`

### `plan-pick-queries.ts` · PR 2

- **Exported today:** `SUGGESTION_REASONS`, `SuggestionReason`, `PlanSuggestion`, `planSuggestions`, `SuggestionViews`, `planSuggestionViews`, `FOLLOW_REF`, `planNext`, `PlanSearchHit`, `planSearch`, `PlanEverything`, `planEverything`, `PlanFilterChoices`, `planFilterChoices`
- **Shared with a sibling module only:** `planRoom`
- **Private:** `SuggestionRow`, `suggestionRows`
- **Imports values from:** `plan-queries.ts`, `query-parts.ts`; types only from `book-status-queries.ts`

### `plan-recipe-queries.ts` · PR 2

- **Exported today:** `planRecipe`, `recipeGenreNames`, `RecipeFillBook`, `recipeFill`, `DraftPickRow`, `QuarterDraft`, `QuarterSwap`, `quarterDraft`, `quarterSwap`, `SurpriseBook`, `QuarterSurprise`, `quarterSurprise`, `seriesToFinish`, `SeriesFinish`, `seriesFinish`
- **Shared with a sibling module only:** none
- **Private:** `recipeBooks`, `PoolBook`, `DraftAsk`, `draftPool`, `draftStart`, `ownLine`, `pickRow`, `fillBook`
- **Imports values from:** `plan-pick-queries.ts`, `plan-queries.ts`, `query-parts.ts`, `shared-queries.ts`

### `book-status-queries.ts` · PR 3

- **Exported today:** `TO_READ_LEVELS`, `ToReadLevel`, `StatusBook`, `FlyingBook`, `booksInFlight`, `PlannedBook`, `booksUpNext`, `ListenNextBook`, `booksListenNext`, `DoneBook`, `booksDone`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** `library-queries.ts`, `plan-queries.ts`, `query-parts.ts`

### `book-detail-queries.ts` · PR 3

- **Exported today:** `BookRead`, `bookReads`, `bookAudiobooks`, `HistoryRead`, `BookDetail`, `SourceName`, `OwnedBookCopy`, `bookDetail`
- **Shared with a sibling module only:** none
- **Private:** `bookFacts`
- **Imports values from:** `collection-queries.ts`, `query-parts.ts`; types only from `book-status-queries.ts`, `library-queries.ts`

### `collection-queries.ts` · PR 3

- **Exported today:** `CollectionBook`, `CollectionSeries`, `Collection`, `COLLECTION_PAGE`, `NameDifference`, `bookNameDifferences`, `collection`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** neither file's other modules; types only from `book-detail-queries.ts`

### `follow-queries.ts` · PR 3

- **Exported today:** `StartedGroup`, `StartedSeries`, `startedSeries`, `startedSeriesCount`, `Grouping`, `FollowPassCount`, `bookGroupings`, `followable`, `followTargetExists`, `followPass`, `FinishOffer`, `finishOffer`
- **Shared with a sibling module only:** `PASS_JSON`
- **Private:** `BOOK_COLUMN`
- **Imports values from:** neither file's other modules

### `grouping-queries.ts` · PR 3

- **Exported today:** `SeriesNext`, `SeriesSummary`, `seriesList`, `SeriesShow`, `parseSeriesShow`, `seriesCounts`, `UniverseSummary`, `universesList`, `universeCounts`, `SeriesBook`, `SeriesPageData`, `seriesPage`, `GroupingBook`, `GroupingPageData`, `authorPage`, `universePage`
- **Shared with a sibling module only:** none
- **Private:** `groupingNext`
- **Imports values from:** `follow-queries.ts`, `library-queries.ts`, `query-parts.ts`

### `shelf-queries.ts` · PR 3

- **Exported today:** `shelfFor`, `bookShelves`, `ShelfNext`, `ShelfSummary`, `shelfList`, `ShelfRow`, `ShelfDetail`, `shelfDetail`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** `library-queries.ts`

### `book-top-queries.ts` · PR 3

- **Exported today:** `TopBookYears`, `topBookYears`, `TopRead`, `topBooksYear`, `rankSorterRead`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** neither file's other modules

### `book-dashboard-queries.ts` · PR 4

- **Exported today:** `InHandBook`, `Level`, `NextIn`, `booksInHand`, `ShelfBook`, `PlannedShelfBook`, `quarterShelf`, `onDeck`, `LastFinish`, `lastFinish`, `YearSoFar`, `yearSoFar`, `KeepLevel`, `KeepGoing`, `keepGoing`
- **Shared with a sibling module only:** none
- **Private:** `REASON_ORDER`
- **Imports values from:** `library-queries.ts`, `query-parts.ts`

### `book-add-queries.ts` · PR 4

- **Exported today:** `knownSeries`, `CatalogHit`, `catalogSearch`, `takenIds`, `LibraryHit`, `librarySearch`, `LibraryMatch`, `authorSpelling`, `libraryMatches`, `bookMatches`
- **Shared with a sibling module only:** none
- **Private:** `BookMatchRow`
- **Imports values from:** `query-parts.ts`; types only from `book-status-queries.ts`

### `progress-queries.ts` · PR 4

- **Exported today:** `ProgressKind`, `ProgressNext`, `ProgressRow`, `ProgressRows`, `progressRows`, `trackedTitles`
- **Shared with a sibling module only:** none
- **Private:** none
- **Imports values from:** `library-queries.ts`
