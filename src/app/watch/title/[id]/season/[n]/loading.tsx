import { LoadingMain } from "@/components/Skeleton";
import SeasonDetailSkeleton from "@/components/SeasonDetailSkeleton";

// Painted the moment a direct load lands (task 8.4, TASK-192): the season page's geometry in --sunk.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="book-page title-page"><SeasonDetailSkeleton as="page" /></div>
    </LoadingMain>
  );
}
