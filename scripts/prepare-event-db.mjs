import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const requested = process.argv.includes("--apply");
if (!requested && (process.env.VERCEL !== "1" || !process.env.DATABASE_URL)) process.exit(0);
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required to prepare the event database.");

const sql = neon(process.env.DATABASE_URL);
const schema = await readFile(new URL("../db/001-events.sql", import.meta.url), "utf8");
const workspace = await readFile(new URL("../db/002-staff-workspace.sql", import.meta.url), "utf8");
const media = await readFile(new URL("../db/003-banner-media.sql", import.meta.url), "utf8");
const registration = await readFile(new URL("../db/004-event-registration-url.sql", import.meta.url), "utf8");
const orders = await readFile(new URL("../db/005-company-orders.sql", import.meta.url), "utf8");
const booths = await readFile(new URL("../db/006-booth-spaces.sql", import.meta.url), "utf8");
const staffEmail = await readFile(new URL("../db/007-staff-email.sql", import.meta.url), "utf8");
const offers = await readFile(new URL("../db/008-offer-details.sql", import.meta.url), "utf8");
const membership = await readFile(new URL("../db/009-membership.sql", import.meta.url), "utf8");
const financialControls = await readFile(new URL("../db/010-financial-controls.sql", import.meta.url), "utf8");
const drafts = JSON.parse(await readFile(new URL("../db/legacy-event-drafts.json", import.meta.url), "utf8"));
try {
  const results = await sql.transaction([
    sql`select pg_advisory_xact_lock(hashtext('ita-event-drafts-v1'))`,
    sql.query(schema),
    ...workspace.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...media.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    sql.query(registration),
    ...orders.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...booths.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...staffEmail.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...offers.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...membership.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    ...financialControls.split(/^-- statement\s*$/m).map((statement) => sql.query(statement.trim())),
    sql`create index if not exists ita_events_calendar_idx on public.ita_events (start_date, start_time, id) where status = 'published'`,
    ...drafts.map((event) => sql`
      insert into public.ita_events (
        source_id, slug, title, description, start_date, end_date, start_time, end_time, venue, city, legacy_event_url
      ) values (
        ${event.sourceId}, ${event.slug}, ${event.title}, ${event.description}, ${event.startDate}, ${event.endDate},
        ${event.startTime}, ${event.endTime}, ${event.venue}, ${event.city}, ${event.legacyEventUrl}
      ) on conflict do nothing
    `),
    sql`select count(*)::int as count from public.ita_events`,
  ]);
  console.log("Neon event database ready. Event rows: " + results.at(-1)[0].count);
} catch (error) {
  console.error("Preparing the Neon event database failed. Verify the linked database and its permissions.", error?.code ?? "");
  process.exitCode = 1;
}
