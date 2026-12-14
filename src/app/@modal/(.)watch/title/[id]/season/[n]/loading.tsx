import SeasonDetailSkeleton from "@/components/SeasonDetailSkeleton";

// The season's geometry in --sunk while it arrives, in the show's sheet, which stays put (task 8.4, UX floor).
export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">Loading</span>
      <SeasonDetailSkeleton as="sheet" />
    </>
  );
}
