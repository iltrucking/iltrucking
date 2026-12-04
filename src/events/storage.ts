import "server-only";
import { neon } from "@neondatabase/serverless";
import { eventTimezone, type EventFields, type StaffEvent } from "./model";

export const databaseConfigured = () => Boolean(process.env.DATABASE_URL);

function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("The event database is not configured.");
  return neon(url);
}

const eventColumns =
  "slug, title, description, start_date::text, end_date::text, " +
  "left(start_time::text, 5) as start_time, left(end_time::text, 5) as end_time, venue, city, legacy_event_url";

export async function upcomingEvents(): Promise<EventFields[]> {
  if (!databaseConfigured()) return [];
  const sql = database();
  return await sql.query(
    "select " + eventColumns + " from public.ita_events where status = 'published' and end_date >= (now() at time zone $1)::date " +
    "order by start_date, start_time nulls first, id limit 100",
    [eventTimezone],
  ) as EventFields[];
}

export async function publishedEvent(slug: string): Promise<EventFields | null> {
  if (!databaseConfigured()) return null;
  const sql = database();
  const rows = await sql.query(
    "select " + eventColumns + " from public.ita_events where slug = $1 and status = 'published'", [slug],
  ) as EventFields[];
  return rows[0] ?? null;
}

export async function staffEvents(): Promise<StaffEvent[]> {
  const sql = database();
  return await sql.query(
    "select id, revision, status, " + eventColumns + " from public.ita_events order by start_date, start_time nulls first, id",
    [],
  ) as StaffEvent[];
}

export async function storeEvent(fields: EventFields, actor: string, key: { id: string; revision: number } | null, publish: boolean) {
  const sql = database();
  const status = publish ? "published" : "draft";
  if (!key) {
    await sql.query(
      "insert into public.ita_events (slug, title, description, start_date, end_date, start_time, end_time, venue, city, legacy_event_url, status, updated_by) " +
      "values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11)",
      [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
        fields.venue, fields.city, fields.legacy_event_url, actor],
    );
    return true;
  }
  const rows = await sql.query(
    "update public.ita_events set slug=$1, title=$2, description=$3, start_date=$4, end_date=$5, start_time=$6, end_time=$7, " +
    "venue=$8, city=$9, legacy_event_url=$10, updated_by=$11, status=$12, revision=revision+1, updated_at=now() " +
    "where id=$13 and revision=$14 returning id",
    [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
      fields.venue, fields.city, fields.legacy_event_url, actor, status, key.id, key.revision],
  );
  return rows.length === 1;
}
