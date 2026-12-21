import { Bar, LoadingMain } from "@/components/Skeleton";

// Painted the moment a tap lands (task 0.9): the loaded geometry in --sunk, so nothing jumps when the list arrives
// (task 5.54). The heading and *Add a book*, the *Want · Own* tabs, the format chips, the lede, then a group head and
// rows of cover, title, line and the row's button. `.sk-bookrow`, not `.book-row`: a test counting the loaded rows
// must not count these.
export default function Loading() {
  return (
    <LoadingMain>
      <div className="cp" aria-hidden="true">
        <div className="cp-head">
          <Bar w="8rem" className="sk-h1" />
          <span className="sk cp-sk-add" />
        </div>
        <div className="cp-tabs cp-sk-tabs"><Bar w="4rem" className="sk-chip" /><Bar w="4rem" className="sk-chip" /></div>
        <div className="filters cp-formats">
          {["4rem", "6rem", "3.5rem"].map((w) => <Bar key={w} w={w} className="sk-chip" />)}
        </div>
        <Bar w="70%" className="sk-sub cp-lede" />
        <div className="group cp-list">
          <Bar w="9rem" className="sk-head cp-sk-head" />
          {[0, 1, 2, 3].map((n) => (
            <div key={n} className="row sk-bookrow cp-sk-row">
              <span className="sk rcv" />
              <span className="rb">
                <Bar w={`${50 + ((n * 17) % 35)}%`} className="sk-title" />
                <Bar w={`${35 + ((n * 23) % 30)}%`} className="sk-sub" />
              </span>
              <span className="sk cp-sk-btn" />
            </div>
          ))}
        </div>
      </div>
    </LoadingMain>
  );
}
