// Tasks 6.79 and 6.80 (D-282): the two big files of src/db, `writes` and `queries`, were split by subject, and both are
// gone. What moved, module by module, from docs/review/db-split-map.md: each name is declared in its module.
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { DB, declared, parse } from "./db-source";

/**
 * `exported`: exported before the move, from the old file. `shared`: private there, and exported since for a sibling
 * module. `own`: still private.
 */
type Moved = { exported: string[]; shared?: string[]; own?: string[] };

/** The old files, by bare name: 6.79's last part deleted the first, 6.80's the second. */
const GONE = ["writes", "queries"];

const MOVED: Record<string, Record<string, Moved>> = {
  writes: {
    "src/db/write-base.ts": {
      exported: [
        "BOOK_STATUSES", "SETTABLE_STATUSES", "PARKS_FROM", "IN_PROGRESS", "RefusedStatus", "isStamp", "Tx", "Period", "textArray", "addLock",
        "shelfName",
      ],
      shared: ["UNLISTS_FROM", "stampOf", "lockBook"],
    },
    "src/db/inbox-writes.ts": {
      exported: ["saveNote", "NoteLink", "resolveNote", "reopenNote"],
    },
    "src/db/settings-writes.ts": {
      exported: ["saveReadingSettings", "ParkedReviewChange", "markParkedReviewed", "undoParkedReviewed"],
    },
    "src/db/calibre-writes.ts": {
      exported: ["CALIBRE_DECISIONS", "CalibreDecision", "decideCalibrePair"],
    },
    "src/db/listen-writes.ts": {
      exported: ["ListenQueued", "queueListen", "moveListen", "removeListen", "restoreListen"],
      shared: ["lockListen", "listenPosition", "unqueueListen", "restoreListenIn", "LEAVES_LISTEN_QUEUE"],
      own: ["inListen", "listenable", "parkedNow", "listenLength", "shiftListen", "moveListenIn"],
    },
    "src/db/comics-writes.ts": {
      exported: [
        "IssuePrior", "redateIssue", "RANGE_MODES", "RangeMode", "RangeDates", "RangeResult", "markRange", "unmarkRange",
        "removeIssueFromRun", "MetronFacts", "addVolumeRules", "InsertResult", "insertIssuesIntoRun", "undoInsert", "Queued", "queueRun",
        "moveQueued", "removeQueued", "restoreQueued",
      ],
      own: ["inQueue", "queueRow", "queueable", "queueLength", "shift"],
    },
    "src/db/book-copy-writes.ts": {
      exported: [
        "OWNED_FORMATS", "OwnedFormat", "CopyState", "BookCopy", "CopyChange", "CopyWas", "CopyTaken", "CopyUnnamed", "copyName",
        "setOwned", "addCopy", "wantCopy", "gotCopy", "renameCopy", "removeCopy", "undoCopyChange",
      ],
      shared: ["COPY", "makeOwned", "wantAgain"],
      own: ["copyNamed", "lockCopy", "ownedOf", "besideAny", "dropCopy", "idWasACopys"],
    },
    "src/db/book-shelf-writes.ts": {
      exported: [
        "NewShelf", "createShelf", "undoCreateShelf", "ShelfMove", "moveOnShelf", "undoShelfMove", "ShelfRemoval", "takeOffShelf",
        "undoTakeOffShelf", "ShelfNoteChange", "saveShelfNote", "undoShelfNote", "ShelfDescriptionChange", "saveShelfDescription",
        "undoShelfDescription", "ShelfRename", "RenameRefused", "renameShelf", "undoShelfRename", "ShelfDelete", "deleteShelf",
        "undoDeleteShelf",
      ],
      shared: ["shelfNamed", "newShelf", "lockShelf", "dropBareShelf"],
      own: ["placementRow", "shelfOrder", "setShelfOrder", "placementNote"],
    },
    "src/db/book-release-writes.ts": {
      exported: ["ReleaseSource", "ReleaseDay", "WantedRemoval", "removeWanted", "undoRemoveWanted", "DatedRelease", "swapReleaseDate"],
      own: ["lockWanted", "wantedHeld"],
    },
    "src/db/book-name-writes.ts": {
      exported: [
        "BookName", "NameChange", "NameTaken", "NameEmpty", "NameSpelled", "NameSource", "setBookName", "useSourceName", "undoBookName",
        "keepBookName", "unkeepBookName",
      ],
      own: ["lockName", "nameTaken", "authorHad", "authorNamed", "nameOf"],
    },
    "src/db/book-read-writes.ts": {
      exported: [
        "StartAfterFinish", "FinishFollow", "redateBookRead", "redateReadIn", "undoBookRedate", "ReadCopyChange", "setReadCopy",
        "undoReadCopy", "NotRead", "PastReadInput", "PastRead", "logPastRead", "logPastReadIn", "makeListenIn", "undoPastRead", "RankRow",
        "RankChange", "RankTarget", "RankExit", "rankingLock", "rankRead", "isRankExit", "undoRank",
      ],
      shared: [
        "checkListenCopy", "latestRead", "NO_START", "asStart", "newestRead", "readSortsAfter", "readBefore", "keepFinishInStep",
        "readDates", "inTx", "setRanks", "rankedRead", "leaveYear", "asLeft", "rankedAcross",
      ],
      own: [
        "ownsAudiobook", "asFinish", "readOf", "sameDates", "redateFinished", "bookLogState", "inRanking", "yearRanking", "rerank",
        "MAX_RANK_ROWS", "isRankRows",
      ],
    },
    "src/db/plan-writes.ts": {
      exported: [
        "ClosedQuarter", "placeInPlan", "takeOutOfPlan", "reorderQuarter", "moveInQuarter", "moveToSomeday", "PlanEnd", "PlanPrior",
        "PlanMove", "planMove", "undoPlanMove", "undoPlanMoves", "Place", "PlacedMany", "PlacedSince", "placeMany", "undoPlaceMany",
        "PlanBudget", "PreviewAsk", "previewPlanMove", "Acceptance", "parsePlanMove", "Destination", "SOMEDAY", "Unparked",
      ],
      shared: [
        "inPlan", "planRow", "PRIOR_FIELDS", "assertOpen", "closeGap", "movePlan", "takeFromPlan", "isQuarter", "restoreToPlan", "toRead",
        "promote",
      ],
      own: ["asPrior", "nextOrdinal", "insertPlan", "isRanked", "movePlanEnd", "undoMoveIn", "MAX_PRIOR"],
    },
    "src/db/follow-writes.ts": {
      exported: [
        "DeckedPrior", "Decked", "OnDeck", "isDecked", "FOLLOW_KINDS", "FollowKind", "AUTO_KINDS", "AutoKind", "isAutoKind",
        "FOLLOW_STATES", "FollowState", "FollowValue", "FollowPass", "FollowPrior", "setFollowPass", "takeBackDecked", "undoTakeBack",
        "STARTED_DECISIONS", "StartedDecision", "StartedReview", "isStartedReview", "deckStartedSeries", "skipStartedSeries",
        "undoStartedSeries",
      ],
      shared: ["followRow", "followFinish", "deckNext", "stillDecked", "undeck"],
      own: [
        "FollowRow", "followSet", "LEVEL", "leftAt", "FINISH_LEVELS", "DECK_LEVELS", "placeable", "placeDecked", "StaleReview",
        "stillStarted", "markReviewed", "review",
      ],
    },
    "src/db/book-status-writes.ts": {
      exported: [
        "BookStatusInput", "BookStatusChange", "saveBookStatus", "SavedStatus", "saveBookStatusIn", "undoBookStatus", "ReadDates",
        "BookRedate", "BookRedateInput", "NoteChange", "saveBookNote", "undoBookNote", "PositionChange", "setBookPosition",
        "undoBookPosition",
      ],
    },
    "src/db/plan-quarter-writes.ts": {
      exported: [
        "acceptStretch", "undoAcceptance", "keepQuarter", "undoKeepQuarter", "markQuarterPlanned", "undoQuarterPlanned", "UnknownGenre",
        "RecipeChanged", "saveRecipe", "QuarterCarry", "undoClose", "carryEndedQuarter", "CLOSE_DECISIONS", "CloseDecision", "Decided",
        "decideLeftover", "nextQuarter", "moveQuarterOverage", "OverageTo", "moveOverage", "QuarterLayout", "inTwoQuarters",
        "evenOutQuarters", "undoEvenOut",
      ],
      own: ["countCarried", "inHandIn", "quarterRows", "layOut"],
    },
    "src/db/book-add-writes.ts": {
      exported: [
        "NewBook", "BookItem", "AddedEntry", "Restored", "Dated", "Got", "AddBooksResult", "BookRow", "AmbiguousSeries", "createBooks",
        "addBooks", "restoreRemoved", "HardcoverItem", "PickedItem", "PickedResult", "addPicked", "HandItem", "AddBookItem",
        "AddBookResult", "addBook",
      ],
      shared: ["plannedIn", "byDay"],
      own: [
        "Placed", "sameDay", "Refused", "seriesFor", "ownShelf", "refuseDestination", "placeDestination", "writeDestination", "booksNamed",
        "sameBooks", "removedBooks", "HardcoverMatch", "matchHardcover", "copiesHad", "copyHas", "newBookRows",
      ],
    },
    "src/db/book-add-undo.ts": {
      exported: ["undoAddBooks"],
      own: ["undoInside", "undoRelease", "undoCopies"],
    },
  },
  queries: {
    "src/db/query-parts.ts": {
      exported: ["WithTotal"],
      shared: [
        "likeText", "ownedAs", "ownedFormats", "inLength", "inSeries", "PlanFor", "targetStart", "newAuthor", "plannedIn", "bookWords",
        "wordsEstimated", "latestRead", "filterTests", "meets", "notOnSheet", "sheetPool",
      ],
      own: ["SqlPart", "inGenre", "isRead", "fillsSlot", "wordSource"],
    },
    "src/db/library-queries.ts": {
      exported: ["BookRow", "OWNED_FILTERS", "OwnedFilter", "OwnedKind", "listBooks", "GenreChip", "listCounts"],
      shared: ["bookListOrder", "listOrder", "STILL_TO_READ"],
      own: ["LIBRARY_KEYS", "libraryOrder", "GroupCols"],
    },
    "src/db/shared-queries.ts": {
      exported: [
        "healthCheck", "WantedRelease", "wantedReleases", "InboxNote", "unresolvedNotes", "inboxCount", "wordsPerPage", "readingSettings",
        "ParkedReview", "parkedReview", "ParkedBook", "parkedBooks", "CalibreRun", "calibreRuns", "calibreReports", "lastCalibreSync",
        "createdBookAuthors", "waitingDecisions", "notInCalibre",
      ],
    },
    "src/db/comics-queries.ts": {
      exported: [
        "RunRow", "listRuns", "readyToRead", "QueueRow", "upNext", "readyNotQueued", "inProgressRuns", "InFlightRun", "inFlightRuns",
        "DoneRun", "doneRuns", "nextUnread", "runDetail", "IssuePlacement", "IssueCredit", "IssueDetail", "issueDetail", "catalogTotals",
        "trackSummary", "volumeRules", "addContext", "AddContext", "catalogMatches", "metronFacts", "liveRun", "lastTouchedRun",
        "runChoices", "volumeMapCounts",
      ],
      own: ["runHeader", "runSpine", "runPrereqs", "isDate"],
    },
    "src/db/plan-queries.ts": {
      exported: [
        "planReminder", "CloseBook", "QuarterClose", "quarterClose", "endedQuarterInHand", "QuarterLookBack", "quarterLookBack",
        "PeriodCapacity", "planCapacity", "YearCapacity", "planYears", "PlanDecision", "planDecision", "YearAcceptance", "planAcceptance",
        "OverageBook", "planOverage", "QuarterPace", "quarterPace", "readingPlanCount", "quarterOverage", "PlanBook", "planBook",
        "QuarterBlock", "quarterBlocks", "planRail", "UnplannedBook", "unplannedInHand", "PlanRow", "planRows", "UnplacedBook",
        "unplacedBooks",
      ],
      shared: ["TOP_GENRES", "planPeriod"],
      own: ["capacityRows", "emptyYear"],
    },
    "src/db/plan-pick-queries.ts": {
      exported: [
        "SUGGESTION_REASONS", "SuggestionReason", "PlanSuggestion", "planSuggestions", "SuggestionViews", "planSuggestionViews",
        "FOLLOW_REF", "planNext", "PlanSearchHit", "planSearch", "PlanEverything", "planEverything", "PlanFilterChoices",
        "planFilterChoices",
      ],
      shared: ["planRoom"],
      own: ["SuggestionRow", "suggestionRows"],
    },
    "src/db/plan-recipe-queries.ts": {
      exported: [
        "planRecipe", "recipeGenreNames", "RecipeFillBook", "recipeFill", "DraftPickRow", "QuarterDraft", "QuarterSwap", "quarterDraft",
        "quarterSwap", "SurpriseBook", "QuarterSurprise", "quarterSurprise", "seriesToFinish", "SeriesFinish", "seriesFinish",
      ],
      own: ["recipeBooks", "PoolBook", "DraftAsk", "draftPool", "draftStart", "ownLine", "pickRow", "fillBook"],
    },
    "src/db/book-status-queries.ts": {
      exported: [
        "TO_READ_LEVELS", "ToReadLevel", "StatusBook", "FlyingBook", "booksInFlight", "PlannedBook", "booksUpNext", "ListenNextBook",
        "booksListenNext", "DoneBook", "booksDone",
      ],
    },
    "src/db/collection-queries.ts": {
      exported: [
        "CollectionBook", "CollectionSeries", "Collection", "COLLECTION_PAGE", "NameDifference", "bookNameDifferences", "collection",
      ],
    },
    "src/db/book-detail-queries.ts": {
      exported: ["BookRead", "bookReads", "bookAudiobooks", "HistoryRead", "BookDetail", "SourceName", "OwnedBookCopy", "bookDetail"],
      own: ["bookFacts"],
    },
    "src/db/follow-queries.ts": {
      exported: [
        "StartedGroup", "StartedSeries", "startedSeries", "startedSeriesCount", "Grouping", "FollowPassCount", "bookGroupings", "followable",
        "followTargetExists", "followPass", "FinishOffer", "finishOffer",
      ],
      shared: ["PASS_JSON"],
      own: ["BOOK_COLUMN"],
    },
    "src/db/grouping-queries.ts": {
      exported: [
        "SeriesNext", "SeriesSummary", "seriesList", "SeriesShow", "parseSeriesShow", "seriesCounts", "UniverseSummary", "universesList",
        "universeCounts", "SeriesBook", "SeriesPageData", "seriesPage", "GroupingBook", "GroupingPageData", "authorPage", "universePage",
      ],
      own: ["groupingNext"],
    },
    "src/db/shelf-queries.ts": {
      exported: ["shelfFor", "bookShelves", "ShelfNext", "ShelfSummary", "shelfList", "ShelfRow", "ShelfDetail", "shelfDetail"],
    },
    "src/db/book-top-queries.ts": {
      exported: ["TopBookYears", "topBookYears", "TopRead", "topBooksYear", "rankSorterRead"],
    },
    "src/db/book-dashboard-queries.ts": {
      exported: [
        "InHandBook", "Level", "NextIn", "booksInHand", "ShelfBook", "PlannedShelfBook", "quarterShelf", "onDeck", "LastFinish",
        "lastFinish", "YearSoFar", "yearSoFar", "KeepLevel", "KeepGoing", "keepGoing",
      ],
      own: ["REASON_ORDER"],
    },
    "src/db/book-add-queries.ts": {
      exported: [
        "knownSeries", "CatalogHit", "catalogSearch", "takenIds", "LibraryHit", "librarySearch", "LibraryMatch", "authorSpelling",
        "libraryMatches", "bookMatches",
      ],
      own: ["BookMatchRow"],
    },
    "src/db/progress-queries.ts": {
      exported: ["ProgressKind", "ProgressNext", "ProgressRow", "ProgressRows", "progressRows", "trackedTitles"],
    },
  },
};

const statements = (file: string) => (file in DB ? [...parse(file, DB[file]).statements] : []);
const isExported = (s: ts.Statement) =>
  ts.canHaveModifiers(s) && Boolean(ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));

const parts = Object.entries(MOVED).flatMap(([old, modules]) =>
  Object.entries(modules).map(([module, { exported, shared = [], own = [] }]) => ({ old, module, exported, shared, own })));

describe.each(parts)("$module, moved out of $old", ({ module, exported, shared, own }) => {
  it("exists, declares each name once, and exports all but its own", () => {
    expect(Object.keys(DB)).toContain(module);
    const all = statements(module);
    const names = all.flatMap(declared);
    const moved = [...exported, ...shared, ...own];
    expect(names.filter((n) => moved.includes(n)).sort()).toEqual([...moved].sort());
    const out = all.filter(isExported).flatMap(declared);
    expect(out.filter((n) => moved.includes(n)).sort()).toEqual([...exported, ...shared].sort());
  });
});

it.each(GONE)("src/db has no %s module again", (name) => {
  expect(Object.keys(DB).filter((file) => new RegExp(`^src/db/${name}(\\.tsx?$|/)`).test(file))).toEqual([]);
});
