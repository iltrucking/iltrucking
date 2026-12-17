import "server-only";
import { readFile } from "node:fs/promises";
import type { neon } from "@neondatabase/serverless";
import type { PGlite } from "@electric-sql/pglite";

// This switch must NEVER grant staff access to a configured database.
export function localDemo() {
  if (process.env.NODE_ENV !== "development" || process.env.ITA_LOCAL_DEMO !== "1" || process.env.VERCEL) return false;
  if (process.env.DATABASE_URL || process.env.NEON_AUTH_BASE_URL) {
    throw new Error("Local practice requires a separate checkout without database or authentication settings.");
  }
  return true;
}

async function seedDemo() {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  for (const file of ["001-events", "002-staff-workspace", "003-banner-media", "004-event-registration-url", "005-company-orders", "006-booth-spaces", "007-staff-email", "008-offer-details", "009-membership", "010-financial-controls"]) {
    await db.exec(await readFile(process.cwd() + "/db/" + file + ".sql", "utf8"));
  }
  await db.exec(await readFile(process.cwd()+"/scripts/fixtures/demo.sql","utf8"));
  return db;
}

// The app uses the Neon HTTP client's lazy query and transaction interface.
// Demo data is process-local and is never written to a configured database.
const cache = globalThis as typeof globalThis & { itaLocalPractice?: Promise<PGlite> };
export function demoDatabase() {
  if (!localDemo()) throw new Error("Demo is unavailable.");
  const db = cache.itaLocalPractice ??= seedDemo();
  type Query = { query: string; params: unknown[] };
  return {
    query(query: string, params: unknown[] = []) {
      return { query, params, then(resolve: (rows: unknown[]) => void, reject: (reason: unknown) => void) {
        return db.then((client) => client.query(query, params)).then((out) => out.rows).then(resolve, reject);
      } };
    },
    async transaction(queries: Query[]) {
      return (await db).transaction(async (tx) => {
        const results = [];
        for (const { query, params } of queries) results.push((await tx.query(query, params)).rows);
        return results;
      });
    },
  } as unknown as ReturnType<typeof neon<false, false>>;
}
