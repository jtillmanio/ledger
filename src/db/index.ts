// A client file that reaches this module, through any other, fails the build (task 6.73). The syntax-tree half is
// test/module-boundaries.test.ts.
import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { queryLogFile, withQueryLog } from "@/lib/query-log";
import * as schema from "./schema";

// Neon's pooled endpoint plus a small client pool. prepare:false is required
// for transaction-mode poolers. In development, LEDGER_QUERY_LOG logs each
// query's time for npm run perf:server (task 0.14f); never in production.
const client = withQueryLog(postgres(process.env.DATABASE_URL!, { max: 5, prepare: false }), queryLogFile());

export const db = drizzle(client, { schema });
export { client as sql };
export * from "./schema";
