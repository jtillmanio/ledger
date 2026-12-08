import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): the loaded geometry in --sunk, so nothing jumps when the review
// arrives (task 5.37, TASK-218). The heading and the lede, a group heading, then rows of place line, next book
// and the two verbs' box. `.sk-row`-style classes, not `.started-row`: a test counting the loaded rows must not
// count these.
export default function Loading() {
  return (
    <LoadingMain>
      <Bar w="14rem" className="sk-h1" />
      <Bar w="18rem" className="sk-sub" />
      <section aria-hidden="true">
        <Bar w="5rem" className="sk-head rel-sk-head" />
        <div className="group">
          {Array.from({ length: 4 }, (_, n) => (
            <div key={n} className="row started-sk-row">
              <span className="rb">
                <Bar w={`${45 + ((n * 17) % 35)}%`} className="sk-title" />
                <Bar w={`${35 + ((n * 23) % 30)}%`} className="sk-sub" />
              </span>
              <span className="sk sk-verbs" />
            </div>
          ))}
        </div>
      </section>
    </LoadingMain>
  );
}
