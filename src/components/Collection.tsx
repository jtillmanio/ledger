import Link from "next/link";
import AddBooksButton from "@/components/AddBooksButton";
import CollectionList from "@/components/CollectionList";
import EmptySlate from "@/components/EmptySlate";
import type { Collection } from "@/db/collection-queries";
import type { CopyState } from "@/db/book-copy-writes";
import { collectionHref, type CollectionFormat } from "@/lib/collection";

const TABS: { tab: CopyState; label: string }[] = [{ tab: "want", label: "Want" }, { tab: "own", label: "Own" }];
const FORMATS: { format: CollectionFormat; label: string }[] = [
  { format: "physical", label: "Paper" }, { format: "audio", label: "Audiobook" }, { format: "both", label: "Both" },
];

const LEDE: Record<CopyState, string> = {
  want: "The copies you want, by series. Wanting one changes no status and no plan.",
  own: "The copies you own, by series, with the gaps showing.",
};

/** Each tab's empty slate: on *Both* the mockup's, in one format the format named, so *Both* is one tap away. */
const EMPTY: Record<CopyState, { title: Record<CollectionFormat, string>; body: React.ReactNode }> = {
  want: {
    title: { both: "Nothing wanted yet", physical: "No paper copies wanted", audio: "No audiobooks wanted" },
    // The Library's `⋯` gains *I want it on paper* with 5.54's last part (roadmap 5.54b); until then the slate names Add books alone.
    body: <>Copies you mean to get appear here. Add a book to <i>Want on paper</i> or <i>Want the audiobook</i>.</>,
  },
  own: {
    title: { both: "No copies yet", physical: "No paper copies yet", audio: "No audiobooks yet" },
    body: (
      <>Books you own on paper or as an audiobook appear here, by series. Paste a list into <i>Physical copy</i>, or
        choose <i>I own it on paper</i> from a book&rsquo;s &#8943; in the Library.</>
    ),
  },
};

/**
 * The Collection page's body (task 5.54, TASK-284, D-249; mockup `collection`): the heading with *Add a book*, which
 * opens Add books over the page on *Want* in this format (*Own*: the owned copy's destination; *Both* is paper), the
 * tabs *Want · Own* as links with their counts, the current one `aria-current`, and the format, *Paper · Audiobook ·
 * Both*, as chips; each link keeps the other choice. Then the lede and the list (`CollectionList`), or the tab's empty
 * slate, whose *Add a book* is then the page's only one. The format row goes only when the tab is empty on *Both*.
 * More than a page (`COLLECTION_PAGE`) links to the next one. A list, never a dashboard: no meter (D-249).
 */
export default function CollectionBody({ data, tab, format, page, today }: {
  data: Collection; tab: CopyState; format: CollectionFormat; page: number; today: string;
}) {
  const empty = data.series.length === 0 && data.loose.length === 0;
  const kind = tab === "want" ? "want" : "owned";
  const add = (className: string) => (
    <AddBooksButton target={{ kind, format: format === "audio" ? "audio" : "physical" }} label="Add a book" className={className} />
  );
  const counts: Record<CopyState, number> = { want: data.wanted, own: data.owned };
  return (
    <main className="cp">
      <div className="cp-head">
        <h1 tabIndex={-1}>Collection</h1>
        {!empty && add("btn sec sm cp-add")}
      </div>
      <nav className="cp-tabs" aria-label="Collection">
        {TABS.map((t) => (
          <Link key={t.tab} prefetch={false} href={collectionHref(t.tab, format)} aria-current={t.tab === tab ? "page" : undefined}>
            {t.label} <span className="n">{counts[t.tab]}</span>
          </Link>
        ))}
      </nav>
      {!(empty && format === "both") && (
        <div className="filters cp-formats" role="group" aria-label="Format">
          {FORMATS.map((f) => (
            <Link key={f.format} prefetch={false} className="chip" href={collectionHref(tab, f.format)}
              aria-current={f.format === format ? "true" : undefined}>
              {f.label}
            </Link>
          ))}
        </div>
      )}
      {empty ? (
        <EmptySlate title={EMPTY[tab].title[format]} action={add("btn sm cp-add")}>{EMPTY[tab].body}</EmptySlate>
      ) : (
        <>
          <p className="lede cp-lede">{LEDE[tab]}</p>
          <CollectionList tab={tab} format={format} series={data.series} loose={data.loose} today={today} />
        </>
      )}
      {(page > 1 || data.more) && (
        <nav className="cp-pages" aria-label="Pages">
          {page > 1 && <Link prefetch={false} className="btn sec sm" href={collectionHref(tab, format, page - 1)}>Previous page</Link>}
          {data.more && <Link prefetch={false} className="btn sec sm" href={collectionHref(tab, format, page + 1)}>Next page</Link>}
        </nav>
      )}
    </main>
  );
}
