import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AddIssues from "@/components/AddIssues";
import { knownSeries } from "@/db/book-add-queries";
import { addContext, runChoices, volumeRules } from "@/db/comics-queries";
import { requireUserId } from "@/lib/auth";
import { noteParam, queryParam } from "@/lib/inbox";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Add issues · Ledger" };

/**
 * Add issues (task 1.3c; architecture § Routes and data access, `/comics/[runId]/add`). Everything
 * the screen needs on load comes from here, in one wave: the run and its
 * placements, the series the parser knows, and the runs *Change* can pick.
 * The route handler is called only by a tap (task 0.9). An inbox note's
 * **Resolve** (task 1.4b) adds `?q=` (Search's starting text) and `?note=`
 * (the note the add resolves).
 */
export default async function AddIssuesPage({ params, searchParams }: {
  params: Promise<{ runId: string }>;
  searchParams?: Promise<{ q?: string | string[]; note?: string | string[] }>;
}) {
  const { runId } = await params;
  const { q, note } = (await searchParams) ?? {};
  await requireUserId();
  const [context, series, runs, rules] = await Promise.all([
    addContext(decodeURIComponent(runId)), knownSeries(), runChoices(), volumeRules(),
  ]);
  if (!context) notFound();
  return (
    <main className="add">
      <AddIssues initial={context} knownSeries={series} rules={rules} runs={runs} query={queryParam(q)} note={noteParam(note)} />
    </main>
  );
}
