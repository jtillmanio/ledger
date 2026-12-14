import RouteSheet from "@/components/RouteSheet";
import { titleHref } from "@/lib/watch-filters";

/**
 * `/watch/title/[id]` arrived at from a list (task 8.4, TASK-191; docs/04-design.md § 13): the film or show as a
 * sheet over it, as the book's is. The sheet is the layout, so it stays put while its skeleton gives way to the
 * title, and its focus and motion run once. Its label comes from the id (`movie-…`, `tv-…`), so it asks nothing.
 * A show's season (`season/[n]`, task 8.4, TASK-192) opens in this same sheet, in place of the show's content: the
 * sheet's `scope` is the title's path and everything under it.
 */
export default async function TitleSheetLayout({ children, params }: {
  children: React.ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RouteSheet label={id.startsWith("tv-") ? "Show" : "Film"} scope={titleHref(id)}>{children}</RouteSheet>;
}
