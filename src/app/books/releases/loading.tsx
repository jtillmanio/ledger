import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): the loaded geometry in --sunk, so nothing jumps when the list
// arrives (task 5.7). The heading and *Add a book* (task 5.28), then two groups as the page draws them: a group head, and rows of cover,
// title and sub-line, and the Got it's box. `.sk-bookrow`, not `.book-row`: a test counting the loaded rows
// must not count these.
export default function Loading() {
  return (
    <LoadingMain>
      {/* The heading and *Add a book*'s box beside it (task 5.28). */}
      <div className="rel-head" aria-hidden="true">
        <Bar w="9rem" className="sk-h1" />
        <span className="sk rel-sk-add" />
      </div>
      {/* The *Sort* row (task 5.48): one dropdown chip. */}
      <div className="filters list-sort" aria-hidden="true"><Bar w="10rem" className="sk-chip sk-dd" /></div>
      {/* When dates were last checked, and *Check dates* (task 5.57). */}
      <div className="rel-check" aria-hidden="true"><span className="sk rel-sk-check" /></div>
      {[3, 2].map((rows, g) => (
        <section key={g} aria-hidden="true">
          <Bar w={g === 0 ? "5rem" : "7rem"} className="sk-head rel-sk-head" />
          <div className="rows">
            {Array.from({ length: rows }, (_, n) => (
              <div key={n} className="row sk-bookrow rel-sk-row">
                <span className="sk rcv" />
                <span className="rb">
                  <Bar w={`${50 + (((n + g) * 17) % 35)}%`} className="sk-title" />
                  <Bar w={`${35 + (((n + g) * 23) % 30)}%`} className="sk-sub" />
                </span>
                <span className="sk sk-gotit" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </LoadingMain>
  );
}
