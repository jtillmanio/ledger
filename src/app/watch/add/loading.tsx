import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): the title and the search box, at the loaded size.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="4rem" className="sk-h1" />
      <Bar w="100%" className="sk-input" />
    </LoadingMain>
  );
}
