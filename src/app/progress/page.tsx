import type { Metadata } from "next";
import Link from "next/link";
import ListSort from "@/components/ListSort";
import OnHold from "@/components/OnHold";
import ProgressRows, { ProgressEmpty } from "@/components/ProgressRows";
import Tablist from "@/components/Tablist";
import { progressRows } from "@/db/progress-queries";
import { requireUserId } from "@/lib/auth";
import { parseListSort } from "@/lib/list-sort";
import {
  byMedium, MEDIUMS, parseMedium, parseProgressTab, progressHref, type MediumChip, type ProgressTab,
} from "@/lib/progress";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress · Ledger" };

const TAB_NAMES: Record<ProgressTab, string> = { middle: "In the middle of", completed: "Completed" };
const CHIP_NAMES: Record<MediumChip, string> = { all: "All", books: "Books", comics: "Comics", watch: "Watch", music: "Music" };

/**
 * Progress (task 5.12; mockup `progress`; F-69, D-109): everything you are in the middle of and everything you
 * have completed, books, comics and watch together or one medium at a time (*All · Books · Comics · Watch*), the bigger things
 * with their parts nested beneath them (D-119). The tab (`?tab=`) and the chip (`?medium=`) are real links, so a
 * reload keeps both, and the heading names the medium chosen (5.44: the nav's Progress opens on yours). *On hold* (D-118)
 * and *Waiting for the next one* (5.43, D-224) are collapsed groups under *In the middle of*, each absent when empty. One read, nothing stored
 * (hard rule 2): the rows are `progressRows`, each `read / total` its progress view's. *Sort* (task 5.47, D-227 (2))
 * orders each section and each parent's nested rows, *Recently read* by default, in the URL beside the chip
 * (`?sort=`, `?dir=`); the tabs and chips keep it.
 */
export default async function ProgressPage({ searchParams }: {
  searchParams: Promise<{ tab?: string | string[]; medium?: string | string[]; sort?: string | string[]; dir?: string | string[] }>;
}) {
  const [asked, userId] = await Promise.all([searchParams, requireUserId()]);
  const tab = parseProgressTab(asked.tab);
  const medium = parseMedium(asked.medium);
  const { sort, dir } = parseListSort("progress", asked.sort, asked.dir);
  const all = await progressRows(userId, sort, dir);
  const middle = byMedium(all.middle, medium);
  const onHold = byMedium(all.onHold, medium);
  const waiting = byMedium(all.waiting, medium);
  const completed = byMedium(all.completed, medium);

  const tabs = (["middle", "completed"] as const).map((t) => ({
    key: t, name: TAB_NAMES[t], href: progressHref(t, medium, sort, dir), count: t === "middle" ? middle.length : completed.length,
  }));
  const anyRows = tab === "middle" ? middle.length + onHold.length + waiting.length > 0 : completed.length > 0;

  return (
    <main className="progress-page">
      <div className="series-head">
        <h1>{medium === "all" ? "Progress" : `Progress · ${CHIP_NAMES[medium]}`}</h1>
        <p className="lede">What you are in the middle of, and what you have finished</p>
      </div>
      <Tablist tabs={tabs} selected={tab} label="Progress" panelId="progress-panel">
        {/* Real links, so the chip is in the URL and keeps the tab; the chosen one carries aria-current. */}
        <div className="filters genre-row prog-chips" role="group" aria-label="Medium">
          {MEDIUMS.map((m) => (
            <Link key={m} prefetch={false} href={progressHref(tab, m, sort, dir)} className="chip" aria-current={m === medium || undefined}>
              {CHIP_NAMES[m]}
            </Link>
          ))}
        </div>
        {/* The order (task 5.47): its own row, since the chip row scrolls sideways and would clip the dropdown. It
            sorts each section and each parent's rows among themselves; absent with nothing to sort. */}
        {anyRows && (
          <div className="filters list-sort" role="group" aria-label="Order">
            <ListSort list="progress" params={{ tab, medium }} sort={sort} dir={dir} />
          </div>
        )}
        {tab === "middle" && (
          <>
            {middle.length === 0 ? (
              <ProgressEmpty tab="middle" medium={medium} />
            ) : (
              <ProgressRows rows={middle} tab="middle" label="In the middle of" />
            )}
            {onHold.length > 0 && (
              <OnHold count={onHold.length}>
                <ProgressRows rows={onHold} tab="middle" label="On hold" />
              </OnHold>
            )}
            {waiting.length > 0 && (
              <OnHold count={waiting.length} name="Waiting for the next one" id="waiting">
                <ProgressRows rows={waiting} tab="middle" label="Waiting for the next one" />
              </OnHold>
            )}
          </>
        )}
        {tab === "completed" && (
          completed.length === 0 ? (
            <ProgressEmpty tab="completed" medium={medium} />
          ) : (
            <ProgressRows rows={completed} tab="completed" label="Completed" />
          )
        )}
      </Tablist>
    </main>
  );
}
