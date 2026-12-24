export function screenRanges(mockup: string): Map<string, string>;
export function syncIndex(
  index: string,
  mockup: string,
): { text: string; changed: { id: string; was: string; now: string }[]; missing: string[] };
