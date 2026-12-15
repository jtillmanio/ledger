/**
 * A title's status as a badge: glyph plus text, never colour alone (design §11). Search's tracked hits (task 8.2)
 * and the person page's rows (task 8.10) read it; `tone` is the `.bdg` modifier (`rd` read-green, `rg` reading,
 * `dn` grey).
 */
export function statusBadge(status: string | null): { glyph: string; text: string; tone: string } {
  switch (status) {
    case "watched": return { glyph: "✓", text: "watched", tone: "rd" };
    case "caught_up": return { glyph: "✓", text: "caught up", tone: "rd" };
    case "watching": return { glyph: "◐", text: "watching", tone: "rg" };
    case "to_watch": return { glyph: "", text: "to watch", tone: "dn" };
    case "dropped": return { glyph: "", text: "dropped", tone: "dn" };
    case "parked": return { glyph: "", text: "parked", tone: "dn" };
    default: return { glyph: "", text: "tracked", tone: "dn" };
  }
}
