import { Bar, BookRowsSkeleton, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9). The watch list's rows (task 8.3, TASK-187): a cover's box, the
// title, a sub-line and the status badge, the loaded row's geometry. TASK-188 puts the filters beside them:
// the *All · Film · TV* segment and a row of chips, in the loaded page's two columns. 8.7 (TASK-196) gives
// /watch the dashboard and its own skeleton, and this moves with the list to /watch/list.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="6rem" className="sk-h1" />
      <div className="dash-cols watch-cols">
        <div className="dash-side watch-side" aria-hidden="true">
          <span className="sk sk-kindseg" />
          <div className="filters">
            {[5, 6.5, 5.5, 5].map((w, n) => <Bar key={n} w={`${w}rem`} className="sk-chip sk-dd" />)}
          </div>
        </div>
        <div className="dash-main">
          <Bar w="55%" className="sk-line" />
          <BookRowsSkeleton rows={6} />
        </div>
      </div>
    </LoadingMain>
  );
}
