import { Bar, BookRowsSkeleton, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 8.8, TASK-198; the UX floor): the title, the tab strip, then a group's
// rows, each with its poster's 28×42 box, at the loaded size so nothing moves when the tab arrives. The same
// geometry as the books status screen's (task 1.9, 6.37): a watch row is a cover row too.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="10rem" className="sk-h1" />
      <span className="sk sk-tabs" aria-hidden="true" />
      <BookRowsSkeleton rows={5} />
    </LoadingMain>
  );
}
