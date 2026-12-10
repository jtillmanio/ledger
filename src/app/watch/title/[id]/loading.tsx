import { LoadingMain } from "@/components/Skeleton";
import TitleDetailSkeleton from "@/components/TitleDetailSkeleton";

// Painted the moment a direct load lands (task 8.4): the title page's geometry in --sunk.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="book-page title-page"><TitleDetailSkeleton as="page" /></div>
    </LoadingMain>
  );
}
