import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const databaseUrl = process.env.DATABASE_URL;
const authUrl = process.env.NEON_AUTH_BASE_URL;
const hostname = process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL;
if (!databaseUrl || !authUrl || !hostname || process.env.VERCEL_ENV !== "preview") {
  throw new Error("A Vercel preview connected to Neon is required for this verification.");
}

const sql = neon(databaseUrl);
const id = randomUUID();
const slug = "ita-verification-" + id;
const results = await sql.transaction([
  sql.query(
    "insert into public.ita_events (id, slug, title, start_date, end_date) " +
    "values ($1, $2, 'Deployment verification', current_date, current_date)", [id, slug],
  ),
  sql.query("select count(*)::int as count from public.ita_events where id=$1 and status='published'", [id]),
  sql.query("update public.ita_events set status='published', revision=revision+1 where id=$1 and revision=1", [id]),
  sql.query("select count(*)::int as count from public.ita_events where id=$1 and status='published' and revision=2", [id]),
  sql.query("delete from public.ita_events where id=$1", [id]),
  sql.query("select count(*)::int as count from public.ita_events where id=$1", [id]),
]);
if (results[1][0].count !== 0 || results[3][0].count !== 1 || results[5][0].count !== 0) {
  throw new Error("The event database did not enforce the expected draft and publish states.");
}
console.log("Neon verification: draft private, update to published confirmed, verification row removed.");

const endpoint = new URL("sign-in/email", authUrl.replace(/\/?$/, "/"));
const response = await fetch(endpoint, {
  method: "POST",
  headers: { Origin: "https://" + hostname, "Content-Type": "application/json" },
  body: JSON.stringify({ email: "ita-preview-check-" + id + "@example.com", password: "temporary-verification-value" }),
  signal: AbortSignal.timeout(8000),
});
const payload = await response.json().catch(() => ({}));
const code = typeof payload.code === "string" && /^[A-Z0-9_]+$/.test(payload.code) ? payload.code : "no-provider-code";
console.log("Neon Auth preview origin check:", response.status, code);
