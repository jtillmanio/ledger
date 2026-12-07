/**
 * A franchise's colour (task 8.1, TASK-182; the audit's addition to roadmap 8.1): one of the eight track
 * hues, `--t1`…`--t8`, so a franchise keeps one colour on the watch dashboard, its page and the sheet.
 * A set `franchises.hue` (1–8) wins; NULL falls back to a hash of the id, the same on every call and in
 * every process, so nothing about it is stored (hard rule 2).
 */
export function franchiseHue(franchise: { id: string; hue: number | null }): string {
  if (franchise.hue !== null && franchise.hue >= 1 && franchise.hue <= 8) return `--t${franchise.hue}`;
  // FNV-1a, 32-bit: a stable spread over short slugs, with no dependency.
  let h = 0x811c9dc5;
  for (let i = 0; i < franchise.id.length; i++) {
    h ^= franchise.id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `--t${((h >>> 0) % 8) + 1}`;
}
