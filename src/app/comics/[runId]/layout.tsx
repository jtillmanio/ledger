import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { runExists } from "@/db/comics-queries";
import { currentUserId } from "@/lib/auth";

const LONGEST_WAIT_MS = 1_000;

/**
 * A run that doesn't exist answers 404 (task 6.84). The run's loading file fixes the status at 200 before its
 * page calls `notFound()`, and this layout sits above that file. It asks on a document load only: a tap or a
 * prefetch of the router sends `empty` and paints its skeleton first. It gives up after a second or on an
 * error, so a cold database still gets the skeleton and the page's own read says what is wrong. The pages
 * below keep their own `notFound()`, which answers taps.
 */
export default async function RunLayout({ children, params }: {
  children: React.ReactNode; params: Promise<{ runId: string }>;
}) {
  if ((await headers()).get("sec-fetch-dest") === "empty" || !(await currentUserId())) return children;
  const { runId } = await params;
  const there = await Promise.race([
    runExists(decodeURIComponent(runId)).catch(() => true),
    new Promise<true>((resolve) => setTimeout(resolve, LONGEST_WAIT_MS, true)),
  ]);
  if (!there) notFound();
  return children;
}
