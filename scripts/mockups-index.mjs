// Bring design/mockups-index.md's line ranges in step with design/mockups.html:
//   npm run mockups:index
// Run it after every edit to the mockup, and after a rebase that touched it:
// any edit moves every section below it, and test/mockup*.test.ts check the rows.
import { readFileSync, writeFileSync } from "node:fs";
import { syncIndex } from "./lib/mockups-index.mjs";

const INDEX = "design/mockups-index.md";
try {
  const { text, changed, missing } = syncIndex(readFileSync(INDEX, "utf8"), readFileSync("design/mockups.html", "utf8"));
  if (changed.length > 0) writeFileSync(INDEX, text);
  console.log(changed.length > 0 ? `mockups-index: ${changed.length} row(s) updated.` : "mockups-index: already in step.");
  if (missing.length > 0) {
    console.error(`mockups-index: no such screen in design/mockups.html: ${missing.join(", ")}. Rename or drop the row(s).`);
    process.exit(1);
  }
} catch (e) {
  console.error(`mockups-index: ${e.message}`);
  process.exit(1);
}
