import { Bar, BookRowsSkeleton, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9). The watch list's rows (task 8.3, TASK-187): a cover's box, the
// title, a sub-line and the status badge, the loaded row's geometry. 8.7 (TASK-196) gives /watch the
// dashboard and its own skeleton, and this moves with the list to /watch/list.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="6rem" className="sk-h1" />
      <Bar w="55%" className="sk-line" />
      <BookRowsSkeleton rows={6} />
    </LoadingMain>
  );
}
