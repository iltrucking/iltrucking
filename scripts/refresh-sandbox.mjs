import { neon } from "@neondatabase/serverless";
import { readCatalog } from "../src/accounting/catalog.ts";

const apply = process.argv.includes("--apply");
const { QBO_SANDBOX_REALM_ID, QBO_SANDBOX_ACCESS_TOKEN, ITA_SANDBOX_DATABASE_URL } = process.env;
if (!QBO_SANDBOX_REALM_ID || !QBO_SANDBOX_ACCESS_TOKEN || (apply && !ITA_SANDBOX_DATABASE_URL)) {
  console.error("Set QBO_SANDBOX_REALM_ID and QBO_SANDBOX_ACCESS_TOKEN privately. Saving requires ITA_SANDBOX_DATABASE_URL.");
  process.exitCode = 1;
} else {
  try {
    const catalog = await readCatalog(QBO_SANDBOX_REALM_ID, QBO_SANDBOX_ACCESS_TOKEN);
    console.log("Sandbox companies: %d, mapped items: %d.",catalog.companies.length,catalog.items.length);
    if (apply) {
      const sql = neon(ITA_SANDBOX_DATABASE_URL);
      await sql.query("select public.ita_refresh_catalog($1)",[JSON.stringify(catalog)]);
      console.log("Saved the local sandbox snapshot. No writes to QuickBooks.");
    } else console.log("Read-only check complete. No data saved.");
  } catch {
    console.error("Catalog refresh failed. Check sandbox token, company, active items, accounts and database configuration.");
    process.exitCode = 1;
  }
}
