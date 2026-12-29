import { and, eq, inArray, isNull, ne, not, or, sql } from "drizzle-orm";
import { db, books, bookStatus, listenQueue, readEvents, readingPlan, bookCopies, releases, shelfBooks } from "./index";
import { type Tx, addLock } from "./write-base";
import { reopenNote } from "./inbox-writes";
import { lockListen } from "./listen-writes";
import { type OwnedFormat, wantAgain } from "./book-copy-writes";
import { lockShelf, dropBareShelf } from "./book-shelf-writes";
import type { ReleaseDay } from "./book-release-writes";
import { inPlan, takeOutOfPlan } from "./plan-writes";
import { plannedIn, type AddedEntry, byDay } from "./book-add-writes";

// Moved to modules of their own (6.79), and exported from here until the last part of the split.
export {
  BOOK_STATUSES, SETTABLE_STATUSES, PARKS_FROM, IN_PROGRESS, RefusedStatus, isStamp, type Tx, type Period, textArray,
  addLock, shelfName,
} from "./write-base";
export { saveNote, type NoteLink, resolveNote, reopenNote } from "./inbox-writes";
export { saveReadingSettings, type ParkedReviewChange, markParkedReviewed, undoParkedReviewed } from "./settings-writes";
export { CALIBRE_DECISIONS, type CalibreDecision, decideCalibrePair } from "./calibre-writes";
export { type ListenQueued, queueListen, moveListen, removeListen, restoreListen } from "./listen-writes";
export {
  type IssuePrior, redateIssue, RANGE_MODES, type RangeMode, type RangeDates, type RangeResult, markRange, unmarkRange,
  removeIssueFromRun, type MetronFacts, addVolumeRules, type InsertResult, insertIssuesIntoRun, undoInsert, type Queued,
  queueRun, moveQueued, removeQueued, restoreQueued,
} from "./comics-writes";
export {
  OWNED_FORMATS, type OwnedFormat, type CopyState, type BookCopy, type CopyChange, type CopyWas, type CopyTaken,
  type CopyUnnamed, copyName, setOwned, addCopy, wantCopy, gotCopy, renameCopy, removeCopy, undoCopyChange,
} from "./book-copy-writes";
export {
  type NewShelf, createShelf, undoCreateShelf, type ShelfMove, moveOnShelf, undoShelfMove, type ShelfRemoval,
  takeOffShelf, undoTakeOffShelf, type ShelfNoteChange, saveShelfNote, undoShelfNote, type ShelfDescriptionChange,
  saveShelfDescription, undoShelfDescription, type ShelfRename, type RenameRefused, renameShelf, undoShelfRename,
  type ShelfDelete, deleteShelf, undoDeleteShelf,
} from "./book-shelf-writes";
export {
  type ReleaseSource, type ReleaseDay, type WantedRemoval, removeWanted, undoRemoveWanted, type DatedRelease,
  swapReleaseDate,
} from "./book-release-writes";
export {
  type BookName, type NameChange, type NameTaken, type NameEmpty, type NameSpelled, type NameSource, setBookName,
  useSourceName, undoBookName, keepBookName, unkeepBookName,
} from "./book-name-writes";
export {
  StartAfterFinish, type FinishFollow, redateBookRead, redateReadIn, undoBookRedate, type ReadCopyChange, setReadCopy,
  undoReadCopy, NotRead, type PastReadInput, type PastRead, logPastRead, logPastReadIn, makeListenIn, undoPastRead,
  type RankRow, type RankChange, type RankTarget, type RankExit, rankingLock, rankRead, isRankExit, undoRank,
} from "./book-read-writes";
export {
  ClosedQuarter, placeInPlan, takeOutOfPlan, reorderQuarter, moveInQuarter, moveToSomeday, type PlanEnd, type PlanPrior,
  type PlanMove, planMove, undoPlanMove, undoPlanMoves, type Place, type PlacedMany, PlacedSince, placeMany,
  undoPlaceMany, type PlanBudget, type PreviewAsk, previewPlanMove, type Acceptance, parsePlanMove, type Destination,
  SOMEDAY, type Unparked,
} from "./plan-writes";
export {
  type DeckedPrior, type Decked, type OnDeck, isDecked, FOLLOW_KINDS, type FollowKind, AUTO_KINDS, type AutoKind,
  isAutoKind, FOLLOW_STATES, type FollowState, type FollowValue, type FollowPass, type FollowPrior, setFollowPass,
  takeBackDecked, undoTakeBack, STARTED_DECISIONS, type StartedDecision, type StartedReview, isStartedReview,
  deckStartedSeries, skipStartedSeries, undoStartedSeries,
} from "./follow-writes";
export {
  type BookStatusInput, type BookStatusChange, saveBookStatus, type SavedStatus, saveBookStatusIn, undoBookStatus,
  type ReadDates, type BookRedate, type BookRedateInput, type NoteChange, saveBookNote, undoBookNote,
  type PositionChange, setBookPosition, undoBookPosition,
} from "./book-status-writes";
export {
  acceptStretch, undoAcceptance, keepQuarter, undoKeepQuarter, markQuarterPlanned, undoQuarterPlanned, UnknownGenre,
  RecipeChanged, saveRecipe, type QuarterCarry, undoClose, carryEndedQuarter, CLOSE_DECISIONS, type CloseDecision,
  type Decided, decideLeftover, nextQuarter, moveQuarterOverage, type OverageTo, moveOverage, type QuarterLayout,
  inTwoQuarters, evenOutQuarters, undoEvenOut,
} from "./plan-quarter-writes";
export {
  type NewBook, type BookItem, type AddedEntry, type Restored, type Dated, type Got, type AddBooksResult, type BookRow,
  AmbiguousSeries, createBooks, addBooks, restoreRemoved, type HardcoverItem, type PickedItem, type PickedResult,
  addPicked, type HandItem, type AddBookItem, type AddBookResult, addBook,
} from "./book-add-writes";



/**
 * An add's undo (task 1.4c, AC-5; R1-09): the destination rows it wrote are
 * removed, and the books it created are soft-deleted (Hard rule 4). A book it
 * reused, and any status or shelf it had before, are left exactly as they
 * were, because only rows the add wrote are named. The authors and series it
 * created stay: catalog, and harmless. On deck (task 1.7), a year or a quarter (task 2.3) take out their
 * plan rows through the plan helpers, and the statuses they wrote with them.
 * An Unlisted book the add promoted (task 1.21) goes back to `unlisted`: an
 * update, never a delete, so the row and anything on it stay. A Parked book it
 * unparked (task 5.15) goes back to `parked` on the day it had, and refuses once
 * it is no longer `to_read`, has a plan row but the add's own, or has been queued
 * to listen since (task 5.18; a finish on its status from an earlier read is no
 * reason to refuse).
 *
 * Refuses, changing nothing, when anything moved in between: a status it wrote
 * is no longer a bare `to_read` (it gained a rating, a note, a finish, or a
 * plan row it didn't write), a book it promoted is no longer `to_read`, or has
 * a read or a plan row it didn't write, a shelf or `on_deck` row is gone, or a book it
 * created has gained another status, shelf or plan row, or a Calibre id (task 5.17b). A `created` book the
 * add didn't also place (and, On deck, give its status) is not one it made,
 * and is refused too.
 */
export async function undoAddBooks(
  userId: string, entry: AddedEntry, { note }: { note?: { id: number; bookId: string } } = {},
): Promise<boolean> {
  const refused = Symbol("refused");
  try {
    return await db.transaction(async (tx) => {
      if (!(await undoInside(tx, userId, entry, refused))) return false;
      // The note the add resolved goes back in the inbox with it (task 1.4b).
      if (note) await reopenNote(tx, userId, note.id, { bookId: note.bookId });
      return true;
    });
  } catch (e) {
    if (e === refused) return false;
    throw e;
  }
}

async function undoInside(tx: Tx, userId: string, entry: AddedEntry, refused: symbol): Promise<boolean> {
  await addLock(tx);
  const { destination, created, added, statused } = entry;
  const promoted = new Set(entry.promoted ?? []);
  // A Parked book the add moved onto your list (task 5.15), with the day it was parked.
  const unparkedDays = new Map((entry.unparked ?? []).map((u) => [u.bookId, u.parkedOn] as const));
  if (unparkedDays.size !== (entry.unparked ?? []).length) return false;
  const unparkedIds = [...unparkedDays.keys()];
  if (added.length === 0 && created.length === 0) return false;
  const placed = new Set(added);
  if (created.some((id) => !placed.has(id))) return false;
  // An add answers a new shelf as the shelf it made (task 5.1): an entry never names one.
  if (destination.kind === "new_shelf") return false;
  // Only *Coming out* dates its books one by one (task 5.55).
  if ((entry.dates?.length || entry.restored?.length) && destination.kind !== "release") return false;
  if (destination.kind === "owned" || destination.kind === "want") return undoCopies(tx, userId, { ...entry, destination }, refused);
  if (destination.kind === "release") return undoRelease(tx, userId, { ...entry, destination }, refused);
  const isShelf = destination.kind === "shelf";
  if (entry.newShelf && !isShelf) return false;
  // On deck, a year or a quarter (task 2.3): the plan period the add wrote its rows in.
  const period = plannedIn(destination);
  const toPlan = period !== null;
  if (toPlan && created.some((id) => !statused.includes(id))) return false;
  // Only Someday and the plan's levels (On deck, a year, a quarter) promote, and only books they placed and didn't create (task 1.21).
  if ([...promoted].some((id) => isShelf || !placed.has(id) || created.includes(id) || statused.includes(id))) return false;
  // So does a Parked book (task 5.15), and a book is one or the other, never both.
  if (unparkedIds.some((id) => isShelf || !placed.has(id) || created.includes(id) || statused.includes(id) || promoted.has(id))) return false;
  // Locked before its rows are read or deleted, in the order a move takes it (task 5.1): never the other way round.
  if (isShelf && !(await lockShelf(tx, userId, destination.shelfId))) return false;

  // The statuses this add wrote: Someday's are its destination rows; a plan level names its own.
  // An Unlisted book it promoted had a status already: that goes back to `unlisted`, not away.
  const statuses = new Set((destination.kind === "someday" ? added : toPlan ? statused : [])
    .filter((id) => !promoted.has(id) && !unparkedDays.has(id)));
  const touched = [...statuses, ...promoted];
  // A Parked book it unparked had a status already: it goes back to `parked` and its day, never away. It is
  // `to_read` still, with no day: a book started, read or given up since is the user's now. Not `promotedRows`:
  // an earlier read leaves a finish on its status, and that is no reason to refuse.
  const unparkedRows = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, unparkedIds),
    eq(bookStatus.status, "to_read"), isNull(bookStatus.parkedOn));
  // A promoted book still on your list as the add left it; a rating or note it had stays with it.
  const promotedRows = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, [...promoted]),
    eq(bookStatus.status, "to_read"), isNull(bookStatus.finishedOn));
  // The rows this add wrote, exactly as it wrote them: a status that has since
  // gained anything is the user's now. The same conditions guard the delete.
  const shelfRows = isShelf
    ? and(eq(shelfBooks.shelfId, destination.shelfId), inArray(shelfBooks.bookId, added)) : undefined;
  const bareStatus = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, [...statuses]), eq(bookStatus.status, "to_read"),
    isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn));
  // A plan row this add didn't write: any, except the add's own period's.
  const notOurs = period !== null ? ne(readingPlan.period, period) : undefined;
  if (isShelf && added.length) {
    const ours = await tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(shelfRows);
    if (ours.length !== placed.size) return false;
  }
  if (period !== null && added.length) {
    const ours = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(and(
      eq(readingPlan.userId, userId), eq(readingPlan.period, period), inArray(readingPlan.bookId, added)));
    if (ours.length !== placed.size) return false;
  }
  if (statuses.size) {
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(bareStatus);
    if (ours.length !== statuses.size) return false;
  }
  if (promoted.size) {
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(promotedRows);
    if (ours.length !== promoted.size) return false;
  }
  if (unparkedIds.length) {
    // Locked in id order, before the plan lock below: a park takes the status row, then the plan lock.
    const ours = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(unparkedRows)
      .orderBy(bookStatus.bookId).for("update");
    if (ours.length !== unparkedIds.length) return false;
  }
  if (touched.length || unparkedIds.length) {
    // Taking a status away from a book that has been planned since would leave a plan row with no to-read book;
    // and a Parked book is in no plan.
    const planned = await tx.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, [...touched, ...unparkedIds]), notOurs)).limit(1);
    if (planned.length) return false;
  }
  if (touched.length) {
    // Nor from one read since and set back to To read: it has history now (task 1.5).
    const read = await tx.select({ id: readEvents.id }).from(readEvents)
      .where(and(eq(readEvents.userId, userId), inArray(readEvents.bookId, touched))).limit(1);
    if (read.length) return false;
  }

  if (created.length) {
    // A book the Calibre sync (4.4) has linked since is Calibre's now: removing it would make the sync skip it for
    // good (task 5.17b), as undoOwned and undoRelease refuse it. The sync takes the add lock, so this check holds.
    // FOR UPDATE, in id order: a copy's write (wantCopy, setOwned) takes the book's lock and not the add lock, so it
    // waits here and then finds the book gone (task 5.54, owner's answer 1).
    const live = await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, created), isNull(books.deletedAt), isNull(books.calibreId))).orderBy(books.id).for("update");
    if (live.length !== new Set(created).size) return false;
    // A new book has nothing but the rows this add wrote: its own status for
    // Someday, that and its plan row (On deck, a year or a quarter), or its place on this shelf. Anything
    // else came later.
    const [others, shelved, planned, copied] = await Promise.all([
      tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(and(inArray(bookStatus.bookId, created),
        isShelf ? undefined : ne(bookStatus.userId, userId))).limit(1),
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(and(inArray(shelfBooks.bookId, created),
        isShelf ? ne(shelfBooks.shelfId, destination.shelfId) : undefined)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(and(inArray(readingPlan.bookId, created),
        toPlan ? or(ne(readingPlan.userId, userId), notOurs) : undefined)).limit(1),
      // Any copy, owned or wanted: it is yours since, and the book goes with this undo (task 5.54, owner's answer 1).
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(inArray(bookCopies.bookId, created)).limit(1),
    ]);
    if (others.length + shelved.length + planned.length + copied.length > 0) return false;
  }

  // Something else wrote between a check and its delete: roll it all back.
  if (isShelf && added.length) {
    const gone = await tx.delete(shelfBooks).where(shelfRows).returning({ bookId: shelfBooks.bookId });
    if (gone.length !== placed.size) throw refused;
  }
  // A shelf this add made (task 5.1) goes with its book, while it is as the add left it.
  if (isShelf && entry.newShelf && !(await dropBareShelf(tx, userId, destination.shelfId))) throw refused;
  if (period !== null) {
    for (const id of placed) if (!(await takeOutOfPlan(userId, id, period, tx))) throw refused;
  }
  if (statuses.size) {
    const gone = await tx.delete(bookStatus).where(bareStatus).returning({ bookId: bookStatus.bookId });
    if (gone.length !== statuses.size) throw refused;
  }
  if (promoted.size) {
    const back = await tx.update(bookStatus).set({ status: "unlisted" }).where(promotedRows)
      .returning({ bookId: bookStatus.bookId });
    if (back.length !== promoted.size) throw refused;
  }
  // Back to Parked on the day it had, after its plan row is out: a Parked book is in no plan (task 5.15). The plan
  // is read again under its lock: a plan write that committed since the check above refuses the whole undo.
  if (unparkedIds.length) {
    const stray = await inPlan(userId, tx, (t) => t.select({ bookId: readingPlan.bookId }).from(readingPlan)
      .where(and(eq(readingPlan.userId, userId), inArray(readingPlan.bookId, unparkedIds))).limit(1));
    if (stray.length) throw refused;
    // Nor on the listen queue (task 5.18): a row written since it was unparked refuses the undo. Read under the
    // queue's lock, after the status rows and the plan lock, the order a park takes them.
    await lockListen(tx);
    const queued = await tx.select({ bookId: listenQueue.bookId }).from(listenQueue)
      .where(inArray(listenQueue.bookId, unparkedIds)).limit(1);
    if (queued.length) throw refused;
  }
  for (const [bookId, parkedOn] of unparkedDays) {
    const back = await tx.update(bookStatus).set({ status: "parked", parkedOn })
      .where(and(unparkedRows, eq(bookStatus.bookId, bookId))).returning({ bookId: bookStatus.bookId });
    if (back.length !== 1) throw refused;
  }
  if (created.length) {
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}

/**
 * An add to *Coming out*, undone (task 5.7): the `releases` row it wrote goes,
 * while it still has the date and the source the add gave it, and a book it created is
 * soft-deleted (Hard rule 4). A book it brought back from *Remove* keeps its row instead, given back the date,
 * source and last move it was removed with (`restored`, task 5.7c), so a later add restores it again. Refuses, changing nothing, when a row it wrote is
 * gone or re-dated, when a book it placed has a status since (*Got it*, or
 * anything else: the book is on your list now), or when a book it created has
 * gained a shelf, a plan row, a read, an owned format or a Calibre id. Called
 * inside `undoInside`'s lock.
 */
async function undoRelease(
  tx: Tx, userId: string, entry: AddedEntry & { destination: { kind: "release" } & ReleaseDay }, refused: symbol,
): Promise<boolean> {
  const { destination, created, added, statused } = entry;
  if (entry.promoted?.length || entry.unparked?.length || statused.length || added.length === 0) return false;
  const placed = new Set(added);
  // A book the add dated on its own day (task 5.55) is checked against that day; every other against the destination's.
  const own = new Map<string, ReleaseDay>((entry.dates ?? []).map((d) => [d.bookId, d]));
  if (own.size !== (entry.dates ?? []).length || [...own.keys()].some((id) => !placed.has(id))) return false;
  // A restored book is one the add placed and counts as created.
  const back = new Map((entry.restored ?? []).map((r) => [r.bookId, r]));
  if (back.size !== (entry.restored ?? []).length || [...back.keys()].some((id) => !placed.has(id) || !created.includes(id))) return false;
  // FOR UPDATE, before anything is read: a status write (*Got it*, saveBookStatus) takes the book FOR NO KEY
  // UPDATE without the add lock, so it waits here, and an undo that waited sees the status it wrote. Its absence
  // can't guard a delete, so the lock is what makes the check hold.
  const live = await tx.select({ id: books.id, calibreId: books.calibreId }).from(books)
    .where(and(inArray(books.id, [...placed].sort()), isNull(books.deletedAt))).orderBy(books.id).for("update");
  if (live.length !== placed.size) return false;
  // A book the Calibre sync (4.4) has linked since is Calibre's now: removing it would make the sync skip it for good.
  const made = new Set(created);
  if (live.some((b) => made.has(b.id) && b.calibreId !== null)) return false;
  const days = byDay([...placed], (id) => own.get(id) ?? destination);
  const rows = or(...days.map(({ day, ids }) => and(inArray(releases.bookId, ids),
    day.date === null ? isNull(releases.releaseDate) : and(eq(releases.releaseDate, day.date), eq(releases.source, day.source)))));
  const ours = await tx.select({ bookId: releases.bookId }).from(releases).where(rows);
  if (ours.length !== placed.size) return false;
  const since = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
    .where(and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, added))).limit(1);
  if (since.length) return false;
  if (created.length) {
    // A new book has nothing but its release: anything else came later.
    const later = await Promise.all([
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(inArray(shelfBooks.bookId, created)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(inArray(readingPlan.bookId, created)).limit(1),
      tx.select({ id: readEvents.id }).from(readEvents).where(inArray(readEvents.bookId, created)).limit(1),
      // Any copy, a wanted one too (task 5.53): it is the owner's since.
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies).where(inArray(bookCopies.bookId, created)).limit(1),
    ]);
    if (later.some((r) => r.length)) return false;
  }
  const inserted = [...placed].filter((id) => !back.has(id));
  if (inserted.length) {
    const gone = await tx.delete(releases).where(and(rows, inArray(releases.bookId, inserted))).returning({ bookId: releases.bookId });
    if (gone.length !== inserted.length) throw refused;
  }
  for (const { bookId, date, source, wasDate, movedOn } of back.values()) {
    const put = await tx.update(releases).set({ releaseDate: date, source, wasDate, movedOn })
      .where(and(rows, eq(releases.bookId, bookId))).returning({ bookId: releases.bookId });
    if (put.length !== 1) throw refused;
  }
  if (created.length) {
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}

/**
 * An add to a format you own or a copy you want, undone (tasks 5.17, 5.17b, 5.54, D-132): the unnamed copies it
 * wrote go, and the books it created lose the Unlisted status an owned add gave them (a wanted add gave none) and
 * are soft-deleted (Hard rule 4). A row a book had before the add was never in `added`, so it stays. A copy you
 * wanted that the add made the one you own (`got`, D-260) is wanted again, as `wantAgain` has it: its Unlisted
 * status goes with it when the add gave it. Refuses, changing nothing, when a row it wrote is gone, has a name
 * now or is the copy a read names (task 5.53), when a book it created has any status beyond the bare Unlisted an
 * owned add wrote (a status, a rating, a note, a finish, a start or a place since) or has gained anything else:
 * another copy (a wanted one too), a shelf, a plan row, a read or a Calibre id, or when a copy it got can't be
 * wanted again. Called inside `undoInside`'s lock.
 */
async function undoCopies(
  tx: Tx, userId: string, entry: AddedEntry & { destination: { kind: "owned" | "want"; format: OwnedFormat } }, refused: symbol,
): Promise<boolean> {
  const { destination: { kind, format }, created, added, statused } = entry;
  const want = kind === "want";
  const made = new Set(created);
  const placed = new Set(added);
  const got = new Map((entry.got ?? []).map((g) => [g.bookId, g.unlisted] as const));
  if (entry.promoted?.length || entry.unparked?.length || got.size !== (entry.got ?? []).length) return false;
  // An owned add's statuses are exactly the books it created; a wanted add writes none and gets nothing.
  if (want ? statused.length > 0 || got.size > 0 : statused.length !== made.size || statused.some((id) => !made.has(id))) return false;
  // A copy it got is a book you had, never one the add made, and the add placed it.
  if ([...got.keys()].some((id) => !placed.has(id) || made.has(id))) return false;
  const written = and(eq(bookCopies.format, format), isNull(bookCopies.name), eq(bookCopies.state, want ? "want" : "own"));
  const rows = and(written, inArray(bookCopies.bookId, added));
  const dropping = added.filter((id) => !got.has(id));
  const unlisted = and(eq(bookStatus.userId, userId), inArray(bookStatus.bookId, created), eq(bookStatus.status, "unlisted"),
    isNull(bookStatus.rating), isNull(bookStatus.notes), isNull(bookStatus.finishedOn),
    isNull(bookStatus.startedOn), isNull(bookStatus.positionPercent));
  let ours: { id: number; bookId: string }[] = [];
  if (added.length) {
    // Each book's lock, as lockBook takes it and in one order: a listen being saved with one of these copies
    // (saveBookStatus, setReadCopy) is waited for, and then seen below (task 5.53).
    await tx.select({ id: books.id }).from(books).where(inArray(books.id, added)).orderBy(books.id).for("no key update");
    ours = await tx.select({ id: bookCopies.id, bookId: bookCopies.bookId }).from(bookCopies).where(rows);
    if (ours.length !== new Set(added).size) return false;
    const listened = await tx.select({ id: readEvents.id }).from(readEvents)
      .where(inArray(readEvents.copyId, ours.map((r) => r.id))).limit(1);
    if (listened.length) return false;
  }
  if (made.size) {
    // FOR UPDATE, in id order: a copy's write locks the book (lockBook) without the add lock, so it waits here and
    // then finds it gone. A book Calibre has linked since (4.4's sync, by title and author) is Calibre's now:
    // removing it would make the sync skip it for good.
    const live = await tx.select({ id: books.id }).from(books)
      .where(and(inArray(books.id, created), isNull(books.deletedAt), isNull(books.calibreId))).orderBy(books.id).for("update");
    if (live.length !== made.size) return false;
    if (!want) {
      const bare = await tx.select({ bookId: bookStatus.bookId }).from(bookStatus).where(unlisted);
      if (bare.length !== made.size) return false;
    }
    // A new book has nothing but its row (and, to a format you own, its Unlisted status): anything else came later.
    const later = await Promise.all([
      tx.select({ bookId: bookStatus.bookId }).from(bookStatus)
        .where(and(inArray(bookStatus.bookId, created), want ? undefined : ne(bookStatus.userId, userId))).limit(1),
      tx.select({ bookId: bookCopies.bookId }).from(bookCopies)
        .where(and(inArray(bookCopies.bookId, created), not(written!))).limit(1),
      tx.select({ bookId: shelfBooks.bookId }).from(shelfBooks).where(inArray(shelfBooks.bookId, created)).limit(1),
      tx.select({ bookId: readingPlan.bookId }).from(readingPlan).where(inArray(readingPlan.bookId, created)).limit(1),
      tx.select({ id: readEvents.id }).from(readEvents).where(inArray(readEvents.bookId, created)).limit(1),
    ]);
    if (later.some((r) => r.length > 0)) return false;
  }

  // Something else wrote between a check and its delete: roll it all back.
  if (dropping.length) {
    const gone = await tx.delete(bookCopies).where(and(written, inArray(bookCopies.bookId, dropping))).returning({ bookId: bookCopies.bookId });
    if (gone.length !== new Set(dropping).size) throw refused;
  }
  for (const [bookId, wasUnlisted] of got) {
    const copy = ours.find((c) => c.bookId === bookId);
    if (!copy) throw refused;
    if (!(await wantAgain(tx, userId, { id: copy.id, bookId, format, name: null, state: "own" }, { name: null, unlisted: wasUnlisted }))) throw refused;
  }
  if (made.size) {
    if (!want) {
      const gone = await tx.delete(bookStatus).where(unlisted).returning({ bookId: bookStatus.bookId });
      if (gone.length !== made.size) throw refused;
    }
    await tx.update(books).set({ deletedAt: sql`now()` }).where(and(inArray(books.id, created), isNull(books.deletedAt)));
  }
  return true;
}
