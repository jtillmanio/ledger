import Link from "next/link";
import EmptySlate from "@/components/EmptySlate";
import { Icon } from "@/components/nav/Icons";
import type { IconName } from "@/components/nav/items";
import { fillShare } from "@/components/WhereItSits";
import type { ProgressRow } from "@/db/progress-queries";
import type { Medium } from "@/lib/last-medium";
import {
  finishedLabel, kindLabel, nestRows, rowHref, type MediumChip, type ProgressNode, type ProgressTab,
} from "@/lib/progress";

// One entry per medium, so a new one is a type error here until it has its own (task 6.74). Where `null` is
// allowed it says the medium has no rows on /progress yet (`ON_PROGRESS`), never that it borrows another's words.
const MEDIUM_NAME: Record<Medium, string> = { books: "Books", comics: "Comics", watch: "Watch", music: "Music" };
const MEDIUM_ICON: Record<Medium, IconName> = { books: "book", comics: "book-open", watch: "tv", music: "music" };

const forTheNextOne = (missing: number) => (missing > 0 ? `Waiting · ${missing} not in the Library` : "Waiting for the next one");
const WAITING: Record<Medium, ((missing: number) => string) | null> = {
  books: forTheNextOne, comics: forTheNextOne, watch: () => "Waiting for a new season",
  music: null, // no rows until TASK-244
};

/** A waiting series' state in words (task 5.43): caught up, or caught up on what the Library holds. A show (or a
 * franchise holding one) caught up on a returning show says so as the status tab does (task 8.8, MR-D15). Null for
 * a medium with no rows here yet. */
export function waitingLabel(missing: number, medium: Medium): string | null {
  return WAITING[medium]?.(missing) ?? null;
}

/** A reread pass's state in words (task 5.50, D-227 (4)): *Rereading · 2 of 7*, the pass's own count. */
export function rereadingLabel(read: number, total: number): string {
  return `Rereading · ${read} of ${total}`;
}

/**
 * One row of /progress (task 5.12, D-109): the medium's glyph, the kind in words (`kindLabel`, task 5.41), the
 * name, `read / total` in mono, a meter filled with --ready (D-26; a track has none, D-29) and, on *In the middle of*, the next thing named or, on *Completed*, the
 * finish's month. The name is a link where the thing has a page (`rowHref`), and its `row-link` overlay makes
 * the whole row the target; a row with no page yet is text. The figure is the visible text, so the meter says
 * nothing to a screen reader. What a row holds nests beneath it, inside its list item, in a list of its own
 * (D-119, D-224). A series waiting for the next one says so in grey text wherever its tree sits (task 5.43), with
 * how many main books aren't in the Library when Hardcover calls it complete; an unread novella is still its next.
 * A level in a reread pass says so in grey text, *Rereading · 2 of 7* (task 5.50): its figure and meter are the
 * pass's, and its next is the pass's next. Words, never colour alone (design § 10).
 */
function Node({ node, tab }: { node: ProgressNode; tab: ProgressTab }) {
  const { row } = node;
  const href = rowHref(row, tab);
  const when = tab === "completed" ? finishedLabel(row.finishedMonth) : null;
  const waiting = row.waiting ? waitingLabel(row.missing, row.medium) : null;
  return (
    <li className="prog-li" data-kind={row.kind} data-medium={row.medium}>
      <div className="row prog-item">
        <span className="prog-glyph">
          <Icon name={MEDIUM_ICON[row.medium]} />
          <span className="sr-only">{MEDIUM_NAME[row.medium]}</span>
        </span>
        <div className="rb">
          <span className="rh">
            {href
              ? <Link prefetch={false} href={href} className="row-link rt prog-name">{row.name}</Link>
              : <span className="rt prog-name">{row.name}</span>}
            <span className="bdg dn prog-kind">{kindLabel(row)}</span>
            <span className="rm mono">{row.read} / {row.total}</span>
          </span>
          {/* A track is never drawn as one bar against the whole track (D-29): its `read / total` stays as text. */}
          {row.kind !== "track" && (
            <span className="emeter" aria-hidden="true"><i style={{ width: `${fillShare(row.read, row.total) * 100}%` }} /></span>
          )}
          {row.rereading && <div className="rs prog-state">{rereadingLabel(row.read, row.total)}</div>}
          {waiting && <div className="rs prog-state">{waiting}</div>}
          {tab === "middle" && row.next && <div className="rs prog-next">Next: {row.next.label}</div>}
          {when && <div className="rs prog-next">{when}</div>}
        </div>
        {href && <span className="chev" aria-hidden="true">&#8250;</span>}
      </div>
      {node.children.length > 0 && (
        <ul className="prog-kids" aria-label={`In ${row.name}`}>
          {node.children.map((c) => <Node key={`${c.row.kind}-${c.row.id}`} node={c} tab={tab} />)}
        </ul>
      )}
    </li>
  );
}

/** The rows of one list, nested by their parents (D-119) in the order the query gave (the page's *Sort*, task 5.47;
 * newest read first by default), so a parent's rows are sorted among themselves too. */
export default function ProgressRows({ rows, tab, label }: { rows: ProgressRow[]; tab: ProgressTab; label: string }) {
  return (
    <ul className="group prog-rows" aria-label={label}>
      {nestRows(rows).map((n) => <Node key={`${n.row.kind}-${n.row.id}`} node={n} tab={tab} />)}
    </ul>
  );
}

/** An empty tab's one action, and its line on each tab. */
type EmptyWords = { href: string; label: string } & Record<ProgressTab, string>;
const EVERY_BOOK = "A series, shelf or run with every book or issue read lands here.";
/** *All*'s, which books shares: following a series is the usual way in. */
const EMPTY_ALL: EmptyWords = {
  href: "/books/list", label: "Open the Library", middle: "Follow a series as Reading to see it here.", completed: EVERY_BOOK,
};
const EMPTY: Record<Medium, EmptyWords | null> = {
  books: EMPTY_ALL,
  comics: { href: "/comics/runs", label: "Open Runs", middle: "Runs you start land here.", completed: EVERY_BOOK },
  watch: {
    href: "/watch", label: "Open Watch", middle: "A show you have started, or a franchise part-watched, lands here.",
    completed: "A show or franchise with every season or title watched lands here.",
  },
  music: null, // no chip until TASK-244
};

/**
 * An empty tab (task 5.12; UX floor, design § 10): calm, with the one action that fills it, never a bare
 * "nothing here". *In the middle of* asks for a Reading follow (D-108) or, on *Comics*, a started run; its
 * action is the Library, or the run list on *Comics*; *Completed* says what lands there. Null for a medium with no
 * rows here yet, which has no chip to be empty under.
 */
export function ProgressEmpty({ tab, medium }: { tab: ProgressTab; medium: MediumChip }) {
  const words = medium === "all" ? EMPTY_ALL : EMPTY[medium];
  return words && (
    <EmptySlate title={tab === "middle" ? "Nothing in the middle." : "Nothing completed yet."} href={words.href} label={words.label}>
      {words[tab]}
    </EmptySlate>
  );
}
