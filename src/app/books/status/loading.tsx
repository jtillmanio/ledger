import { Bar, BookRowsSkeleton, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 1.9): the title, the tab strip, then a
// group's rows, each with its cover's box (task 6.37), at the loaded size so
// nothing moves when the plan arrives. In flight's *Sort* row (task 5.48) between them.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="9rem" className="sk-h1" />
      <span className="sk sk-tabs" aria-hidden="true" />
      {/* The *Sort* row on In flight, the tab it opens on (task 5.48): one dropdown chip. */}
      <div className="filters list-sort" aria-hidden="true"><Bar w="10rem" className="sk-chip sk-dd" /></div>
      <BookRowsSkeleton rows={5} />
    </LoadingMain>
  );
}
