// Which Neon branch `npm run db:refresh` may reset, decided without the network so it can be tested
// (scripts/db-refresh.mjs makes the calls). The branch is the one .env's DATABASE_URL connects to,
// found by its endpoint, and it is reset only when it is a child of the project's default branch
// (production): the reset then copies production, never a snapshot or a preview.
import { endpointId } from "./preview.mjs";
import { dbIdentity } from "./testdb.mjs";

const isDefault = (b) => Boolean(b && (b.default || b.primary));

/**
 * `{ branch, parent }` to reset, or `{ error }` saying why not. Refuses:
 * - LEDGER_LIVE true in .env (development keeps it false forever, START-HERE Step 10);
 * - DATABASE_URL unset, not a Neon endpoint, or the same database as TEST_DATABASE_URL;
 * - an endpoint this project doesn't have;
 * - the default branch itself, a protected or root branch;
 * - a branch whose parent isn't the default branch;
 * - a branch with children (Neon would need to keep its old state as a new branch).
 */
export function planRefresh({ url, testUrl, live, branches, endpoints }) {
  if (!["", "false", "0", "no"].includes(String(live ?? "").trim().toLowerCase())) {
    return { error: "LEDGER_LIVE is true in .env, which is only ever development. Nothing was changed." };
  }
  if (!url) return { error: "DATABASE_URL is not set in .env." };
  if (testUrl && dbIdentity(testUrl) === dbIdentity(url)) {
    return { error: "DATABASE_URL names the same database as TEST_DATABASE_URL. Nothing was changed." };
  }
  const ep = endpointId(url);
  if (!ep?.startsWith("ep-")) return { error: "DATABASE_URL isn't a Neon endpoint (ep-…), so there is no branch to reset." };
  const endpoint = endpoints.find((e) => e.id === ep);
  if (!endpoint) return { error: `Endpoint ${ep} isn't in NEON_PROJECT_ID's project. Nothing was changed.` };
  const branch = branches.find((b) => b.id === endpoint.branch_id);
  if (!branch) return { error: `Endpoint ${ep}'s branch ${endpoint.branch_id} isn't listed. Nothing was changed.` };
  if (isDefault(branch)) {
    return { error: `DATABASE_URL is the default branch \`${branch.name}\`: production. Nothing was changed.` };
  }
  if (branch.protected) return { error: `\`${branch.name}\` is a protected branch. Nothing was changed.` };
  if (!branch.parent_id) return { error: `\`${branch.name}\` is a root branch, with no parent to copy.` };
  const parent = branches.find((b) => b.id === branch.parent_id);
  if (!isDefault(parent)) {
    return {
      error: `\`${branch.name}\`'s parent is \`${parent?.name ?? branch.parent_id}\`, not the default branch, so a ` +
        "reset would copy that, not production. Re-create the development branch from the default branch in Neon.",
    };
  }
  const children = branches.filter((b) => b.parent_id === branch.id).map((b) => b.name);
  if (children.length) {
    return {
      error: `\`${branch.name}\` has child branches (${children.join(", ")}); Neon resets it only by keeping its ` +
        "old state as a new branch. Delete the children in Neon first.",
    };
  }
  return { branch, parent };
}

/** The operations a restore started are done: `null` while any is still going, else an error message or "". */
export function operationsDone(operations) {
  const failed = operations.find((o) => ["failed", "cancelled", "cancelling"].includes(o.status));
  if (failed) return `Neon operation ${failed.action ?? failed.id} ${failed.status}${failed.error ? `: ${failed.error}` : ""}`;
  return operations.every((o) => ["finished", "skipped"].includes(o.status)) ? "" : null;
}
