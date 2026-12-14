"use client";

import { useRef } from "react";
import { useMadeShelfFocus } from "@/components/NewShelf";

/**
 * A title shelf's name, its page's heading (task 8.6, TASK-202). Arriving from *+ New shelf*'s *Create*, it takes
 * focus once (`useMadeShelfFocus`), as a book shelf's does. Plain text: title shelves have no rename (D-229).
 */
export default function TitleShelfHeading({ shelfId, name }: { shelfId: string; name: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useMadeShelfFocus(shelfId, heading);
  return (
    <div className="shelf-title">
      <h1 ref={heading} tabIndex={-1}>{name}</h1>
    </div>
  );
}
