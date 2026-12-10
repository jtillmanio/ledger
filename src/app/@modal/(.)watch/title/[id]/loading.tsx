import TitleDetailSkeleton from "@/components/TitleDetailSkeleton";

// The sheet rises at once over the list, the title's geometry in --sunk until it arrives (task 8.4, UX floor).
export default function Loading() {
  return (
    <>
      <span className="sr-only" role="status">Loading</span>
      <TitleDetailSkeleton as="sheet" />
    </>
  );
}
