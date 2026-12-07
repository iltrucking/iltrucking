import "server-only";
import { database, databaseConfigured } from "../database";
import { eventTimezone, type EventFields, type StaffEvent } from "./model";

export { databaseConfigured };

const eventColumns =
  "slug, title, description, start_date::text, end_date::text, " +
  "left(start_time::text, 5) as start_time, left(end_time::text, 5) as end_time, venue, city, legacy_event_url, external_registration_url";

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
    "select id, revision, status, seat_limit, " + eventColumns + " from public.ita_events order by start_date, start_time nulls first, id",
    [],
  ) as StaffEvent[];
}

export async function storeEvent(fields: EventFields, actor: string, key: { id: string; revision: number } | null, publish: boolean, seatLimit: number | null = null) {
  const sql = database();
  const status = publish ? "published" : "draft";
  if (!key) {
    await sql.query(
      "insert into public.ita_events (slug, title, description, start_date, end_date, start_time, end_time, venue, city, " +
      "legacy_event_url, external_registration_url, status, updated_by, seat_limit) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft',$12,$13)",
      [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
        fields.venue, fields.city, fields.legacy_event_url, fields.external_registration_url, actor, seatLimit],
    );
    return true;
  }
  const rows = await sql.query(
    "update public.ita_events set slug=$1, title=$2, description=$3, start_date=$4, end_date=$5, start_time=$6, end_time=$7, " +
    "venue=$8, city=$9, legacy_event_url=$10, external_registration_url=$11, updated_by=$12, status=$13, revision=revision+1, " +
    "updated_at=now(), seat_limit=$16 where id=$14 and revision=$15 returning id",
    [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
      fields.venue, fields.city, fields.legacy_event_url, fields.external_registration_url, actor, status, key.id, key.revision, seatLimit],
  );
  return rows.length === 1;
}
