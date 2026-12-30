"use client";

import Link from "next/link";
import AddBooksButton from "@/components/AddBooksButton";
import BookPlace from "@/components/BookPlace";
import { ArtCover } from "@/components/Cover";
import EmptySlate from "@/components/EmptySlate";
import { bookHref } from "@/components/StatusBookRow";
import { useShelfPager } from "@/components/useShelfPager";
import type { PlannedShelfBook } from "@/db/book-dashboard-queries";
import { bookSub, subParts, wordsK } from "@/lib/format";
import { BOOKS_NEXT_HREF } from "@/lib/status-tabs";

/**
 * *Up next in Qn* (§14.1 slot 2, FP-D2; task 2.2): the current quarter's books still to read, as
 * covers in the order you gave them, each with its place on a chip, a two-line title, the author with
 * where the book belongs, wrapping (`bookSub`; task 2.2j, D-134), and mono
 * *304 pp · 92k*. The comics shelf's pattern (`QueueShelf`): the row scrolls and snaps, and from
 * 1024px a fine pointer gets ‹ › only while it overflows. **Reorder** opens 1.9's reorder for this
 * quarter on Status. A card's title is its one link, named by the title alone (its place stays
 * outside it): it opens the book's sheet over the dashboard (task 3.5b, D-157). A Read book planned again
 * has a grey *Reread* tag under its title (task 5.32), as On deck's. With nothing planned,
 * an empty slate with one primary, *Add a book* (to On deck).
 */
export default function PlanShelf({ rows, period, quarter }: { rows: PlannedShelfBook[]; period: string; quarter: string }) {
  const { row, pager, edge, page } = useShelfPager<HTMLUListElement>();
  const head = `Up next in ${quarter}`;
  return (
    <section className="shelf-slot" aria-labelledby="up-next" data-slot="next">
      <div className="slot-head">
        <h2 id="up-next">{head}</h2>
        <span className="mono n">{rows.length}</span>
        <span className="grow" />
        {pager && rows.length > 0 && (
          <span className="pager">
            <button type="button" className="btn sec pg" aria-label={`Earlier in ${head}`}
                    aria-disabled={edge.start || undefined} onClick={() => !edge.start && page(-1)}>‹</button>
            <button type="button" className="btn sec pg" aria-label={`Later in ${head}`}
                    aria-disabled={edge.end || undefined} onClick={() => !edge.end && page(1)}>›</button>
          </span>
        )}
        {rows.length > 1 && <Link href={`${BOOKS_NEXT_HREF}#plan-${period}`} prefetch={false} className="btn sec reorder">Reorder</Link>}
      </div>
      {rows.length === 0 ? (
        <EmptySlate
          title={`Nothing planned for ${quarter}.`}
          action={<AddBooksButton target={{ kind: "on_deck" }} label="Add a book" className="btn sm" />}
        >
          Plan a book from On deck, or add one.
        </EmptySlate>
      ) : (
        <ul ref={row} className="shelf" aria-label={`${head}, in your order`}>
          {rows.map((b) => (
            <li key={b.id} className="card">
              <span className="cover">
                <ArtCover url={b.cover_url} w={112} />
                <span className="pos mono" aria-hidden="true">{b.ordinal}</span>
              </span>
              <span className="card-title">
                <span className="sr-only">{b.ordinal}. </span>
                <Link href={bookHref(b.id)} scroll={false} prefetch={false} className="card-link">{b.title}</Link>
              </span>
              {b.reread && <span className="bdg dn plan-reread">Reread</span>}
              {bookSub(b) && <span className="card-sub"><BookPlace parts={subParts(b)} /></span>}
              <span className="card-meta mono">
                {[b.pages && `${b.pages} pp`, wordsK(b.words)].filter(Boolean).join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
