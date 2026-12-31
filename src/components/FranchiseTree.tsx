"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { bookInitials, RowCover } from "@/components/Cover";
import FranchiseEdit from "@/components/FranchiseEdit";
import { comesBack, HandOnButton, type HandOnTo } from "@/components/HandOn";
import { useUndo } from "@/components/Undo";
import type { FranchiseChild, FranchiseTitle } from "@/db/franchise-queries";
import { franchiseUrl, undoFranchiseChange } from "@/lib/franchise-client";
import { franchiseHref, franchiseTitleMeta } from "@/lib/franchises";
import { send } from "@/lib/send";
import { statusBadge } from "@/lib/watch-badge";

/** A title's sheet (D-223), as `TitleRow`'s `titleHref`: not imported, since that file pulls in the status control. */
const titleHref = (id: string) => `/watch/title/${id}`;

export type Order = "release" | "chronological";

/** A named group of the tree: the franchise's own titles, or one of its children. */
type Group = { id: string; name: string | null; link: boolean; watched: number | null; total: number; titles: FranchiseTitle[] };

/** What a row can do to its title: the write it sends, the words the toast says, and the id its Undo returns to. */
type Verb = { body: Record<string, unknown>; done: string; back?: string };

/** The row verbs that take their row away: with none left, the page's heading takes focus. */
const PLACE: HandOnTo = { kind: "fr-place", rest: ["h1"] };
const UNPLACE: HandOnTo = { kind: "fr-unplace", rest: ["h1"] };
const REMOVE: HandOnTo = { kind: "fr-remove", rest: ["h1"] };

/** A group's titles with a place in the story order, in that order. */
const placed = (g: Group) => g.titles.filter((t) => t.chronology !== null).sort((a, b) => a.chronology! - b.chronology!);

type RowProps = {
  t: FranchiseTitle;
  /** The group's placed titles, in story order. */
  siblings: FranchiseTitle[];
  /** The rows drawn in this group, in the order chosen. */
  drawn: FranchiseTitle[];
  chronological: boolean;
  isUnplaced: boolean;
  editing: boolean;
  /** A write is out, or the page is being read again after one: a press does nothing. */
  busy: boolean;
  /** The franchise that holds the title. */
  from: string | undefined;
  onWrite: (t: FranchiseTitle, verb: Verb) => void;
};

/** One row: the title's link and facts, its status (or *Place it*), and in edit mode its verbs. */
function TreeRow({ t, siblings, drawn, chronological, isUnplaced, editing, busy, from, onWrite }: RowProps) {
  const badge = statusBadge(t.status);
  // Counted on the rows drawn, sent as stored: a title removed from the Ledger keeps its position here, unseen.
  const at = drawn.findIndex((s) => s.id === t.id);
  const key = chronological ? "chronology" : "release";
  const above = at > 0 ? drawn[at - 1][key] : null;
  const below = at !== -1 && at < drawn.length - 1 ? drawn[at + 1][key] : null;
  const end = (siblings.at(-1)?.chronology ?? 0) + 1;
  const move = (to: number, done: string): Verb => ({ body: { [key]: to }, done });
  const canMove = !isUnplaced && at !== -1;
  const row = `${t.franchiseId}:${t.id}`;
  const place = (): Verb => ({ body: { chronology: end }, done: `Placed ${t.name} in story order`, back: `${PLACE.kind}:${row}` });
  return (
    <li className="row fr-row" data-title-id={t.id} data-franchise-id={t.franchiseId}>
      <RowCover url={t.poster} text={bookInitials(t.name)} />
      <div className="rb row-text">
        <span className="rh">
          <Link href={titleHref(t.id)} scroll={false} prefetch={false} className="row-link rt">{t.name}</Link>
        </span>
        <span className="rs fr-meta">{franchiseTitleMeta(t)}</span>
      </div>
      {isUnplaced && !editing ? (
        <HandOnButton focusId={`${PLACE.kind}:${row}`} to={PLACE} className="btn sec sm fr-place"
          aria-label={`Place ${t.name} in story order`} aria-disabled={busy ? true : undefined}
          onClick={() => onWrite(t, place())}>
          Place it
        </HandOnButton>
      ) : (
        <span className={`bdg ${badge.tone}`}>{badge.glyph && <span aria-hidden="true">{badge.glyph}</span>}{badge.text}</span>
      )}
      {editing && (
        <div className="fr-verbs">
          {canMove && (
            <>
              <button type="button" className="btn sec sm" aria-label={`Move ${t.name} up`}
                aria-disabled={busy || above === null ? true : undefined}
                onClick={() => above !== null && onWrite(t, move(above, `Moved ${t.name} up`))}>↑ Up</button>
              <button type="button" className="btn sec sm" aria-label={`Move ${t.name} down`}
                aria-disabled={busy || below === null ? true : undefined}
                onClick={() => below !== null && onWrite(t, move(below, `Moved ${t.name} down`))}>↓ Down</button>
            </>
          )}
          {chronological && !isUnplaced && (
            <HandOnButton focusId={`${UNPLACE.kind}:${row}`} to={UNPLACE} className="btn sec sm"
              aria-label={`Take ${t.name} out of story order`} aria-disabled={busy ? true : undefined}
              onClick={() => onWrite(t, { body: { chronology: null }, done: `Unplaced ${t.name}`, back: `${UNPLACE.kind}:${row}` })}>
              Unplace
            </HandOnButton>
          )}
          {isUnplaced && (
            <HandOnButton focusId={`${PLACE.kind}:${row}`} to={PLACE} className="btn sec sm"
              aria-label={`Place ${t.name} in story order`} aria-disabled={busy ? true : undefined}
              onClick={() => onWrite(t, place())}>
              Place it
            </HandOnButton>
          )}
          <HandOnButton focusId={`${REMOVE.kind}:${row}`} to={REMOVE} className="btn sec sm"
            aria-label={`Remove ${t.name} from ${from}`} aria-disabled={busy ? true : undefined}
            onClick={() => onWrite(t, { body: { remove: true }, done: `Removed ${t.name}`, back: `${REMOVE.kind}:${row}` })}>
            Remove
          </HandOnButton>
        </div>
      )}
    </li>
  );
}

function GroupHead({ g, n }: { g: Group; n?: string }) {
  return (
    <h2 className="ghead">
      {g.name !== null && (g.link
        ? <Link href={franchiseHref(g.id)} prefetch={false} className="fr-group-link">{g.name}</Link>
        : <span>{g.name}</span>)}
      {n !== undefined && <span className="n mono">{n}</span>}
    </h2>
  );
}

/**
 * The franchise page's tree (task 8.5, TASK-194; F-52; frames B28 and B29, design/MR-B2-Watch-screens-2.dc.html):
 * the order toggle (*Release · Chronological*, two buttons with `aria-pressed`) above the tree it reorders, both
 * orders sorted here from the one read. A franchise's children are its named groups, each a link to its own page
 * with its own `watched / total`; its own titles come first, under *Not in a series* once there are children.
 * Each row is a link to its title's sheet (`scroll={false}`, as the list's rows: a tap opens the sheet over this
 * page) with a grey *film · 1999* or *show · 2022 · 1 / 2* line and the status in words with its glyph.
 *
 * With *Chronological* chosen, a title with no `chronology_ordinal` sits in *Unplaced in chronology*, in release
 * order, each with *Place it*, which puts it last in story order (the end of the story order is where TMDB's
 * *Create* leaves none of them: nothing invents one, D-231). *Edit order* opens the rest: rename, *Part of…*
 * (`FranchiseEdit`), and on each row *Move up* and *Move down* in the order drawn, *Unplace* in the story order
 * and *Remove*. Every write is one `PATCH` to `/api/watch/franchises/<id>` of the franchise holding the row (a
 * child's rows name the child), answers a `change`, and pushes the toast's Undo (D-231); the page then reads
 * again (`router.refresh`), keeping the order and the mode chosen. The next press is taken once that read is
 * drawn, so a move counts from the order shown. *Place it*, *Unplace* and *Remove* take their row away, so a
 * keyboard press hands focus on (`HandOn`, 6.106).
 */
export default function FranchiseTree({ franchiseId, name, hasParent, own, series, initialOrder }: {
  franchiseId: string; name: string; hasParent: boolean; own: FranchiseTitle[]; series: FranchiseChild[]; initialOrder: Order;
}) {
  const router = useRouter();
  const undo = useUndo();
  const panel = useId();
  const [order, setOrder] = useState<Order>(initialOrder);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const held = busy || refreshing;

  const groups: Group[] = [
    ...(own.length > 0 || series.length === 0
      ? [{ id: franchiseId, name: series.length > 0 ? "Not in a series" : null, link: false, watched: null, total: own.length, titles: own }]
      : []),
    ...series.map((c) => ({ id: c.id, name: c.name, link: true, watched: c.watched, total: c.total, titles: c.titles })),
  ];
  /** The names of the franchises that hold titles, for each row's write and toast. */
  const holder = new Map<string, string>([[franchiseId, name], ...series.map((c) => [c.id, c.name] as [string, string])]);
  const chronological = order === "chronological";
  const unplaced = chronological ? groups.flatMap((g) => g.titles.filter((t) => t.chronology === null)) : [];

  async function write(t: FranchiseTitle, verb: Verb) {
    if (held) return;
    setBusy(true);
    try {
      const res = await send(franchiseUrl(t.franchiseId), "PATCH", { titleId: t.id, ...verb.body });
      if (!res.ok) {
        undo.notify(res.error ? `Couldn't change ${t.name}: ${res.error}` : `Couldn't change ${t.name}. Nothing changed.`);
        return;
      }
      undo.push({
        label: verb.done, detail: holder.get(t.franchiseId),
        undo: async () => {
          await undoFranchiseChange(res.body.change);
          if (verb.back) comesBack(verb.back);
          startRefresh(() => router.refresh());
        },
      });
      startRefresh(() => router.refresh());
    } catch {
      undo.fail({ label: `Couldn't change ${t.name}. Nothing changed.`, retry: () => void write(t, verb) });
    } finally {
      setBusy(false);
    }
  }

  const row = (t: FranchiseTitle, group: Group, isUnplaced: boolean) => {
    const siblings = placed(group);
    return (
      <TreeRow key={t.id} t={t} siblings={siblings} drawn={chronological ? siblings : group.titles} chronological={chronological}
        isUnplaced={isUnplaced} editing={editing} busy={held} from={holder.get(t.franchiseId)}
        onWrite={(title, verb) => void write(title, verb)} />
    );
  };

  return (
    <div className="franchise-tree" data-order={order}>
      <div className="fr-controls">
        <div className="seg" role="group" aria-label="Order">
          <button type="button" aria-pressed={!chronological} onClick={() => setOrder("release")}>Release</button>
          <button type="button" aria-pressed={chronological} onClick={() => setOrder("chronological")}>Chronological</button>
        </div>
        <button type="button" className="btn sec sm fr-edit" aria-expanded={editing} aria-controls={panel}
          onClick={() => setEditing((e) => !e)}>{editing ? "Done" : "Edit order"}</button>
      </div>
      {editing && (
        <div id={panel}>
          <FranchiseEdit franchiseId={franchiseId} name={name} hasParent={hasParent} hasChildren={series.length > 0} />
        </div>
      )}

      {groups.map((g) => {
        const rows = chronological ? placed(g) : g.titles;
        const n = g.watched !== null ? `${g.watched} / ${g.total}` : undefined;
        // A franchise's own group with no name and nothing placed draws no empty box.
        if (g.name === null && rows.length === 0) return null;
        return (
          <div key={g.id} className="group fr-group" data-group={g.id}>
            {g.name !== null && <GroupHead g={g} n={n} />}
            {rows.length > 0
              ? (
                <ol className="fr-list" aria-label={g.name ?? `${name}, ${order} order`}>
                  {rows.map((t) => row(t, g, false))}
                </ol>
              )
              : <p className="fr-none lede">{g.titles.length === 0 ? "Nothing in it yet." : "Nothing placed in story order yet."}</p>}
          </div>
        );
      })}

      {chronological && unplaced.length > 0 && (
        <div className="group fr-group fr-unplaced" data-group="unplaced">
          <h2 className="ghead"><span>Unplaced in chronology</span><span className="n mono">{unplaced.length}</span></h2>
          <p className="fr-none lede">
            {groups.every((g) => placed(g).length === 0)
              ? "No story order yet: TMDB doesn’t know it. Place each title where it falls."
              : "No place in the story order yet."}
          </p>
          <ol className="fr-list" aria-label="Unplaced in chronology">
            {unplaced.map((t) => row(t, groups.find((g) => g.id === t.franchiseId)!, true))}
          </ol>
        </div>
      )}
    </div>
  );
}
