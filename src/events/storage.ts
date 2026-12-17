import "server-only";
import { permits, type StaffIdentity } from "../staff/access";
import { localDemo } from "../demo";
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

export type EventSummary = Pick<StaffEvent, "id" | "title" | "status" | "slug" | "start_date" | "end_date" |
  "start_time" | "end_time" | "venue" | "city" | "external_registration_url"> & {
  upcoming: boolean;
  registration_count: number;
  waitlist_count: number;
  seats: number;
  seat_limit: number | null;
  sponsors: number;
  booths: number;
  booked: string;
  needs_setup: boolean;
};

// Keep both the staff task count and event filter aligned with publicRegistrationOffers.
// Refers only to the trusted events alias e. No user input is interpolated here.
export const registrationSetupNeeded = (practiceParameter: "$1" | "$2") => `e.external_registration_url is null
  and not exists(select 1 from public.ita_event_offers t where t.event_id=e.id and t.active
    and (t.price_cents=0 or (${practiceParameter} and t.price_cents>0 and exists(
      select from public.ita_qbo_items i where i.id=t.item_id and i.active))))`;

export async function staffEventSummaries(): Promise<EventSummary[]> {
  return await database().query(`
    select e.id,e.title,e.status,e.slug,e.start_date::text,e.end_date::text,left(e.start_time::text,5) as start_time,
      left(e.end_time::text,5) as end_time,e.venue,e.city,e.external_registration_url,e.seat_limit,
      e.end_date >= (now() at time zone $1)::date as upcoming,
      ${registrationSetupNeeded("$2")} as needs_setup,
      count(distinct coalesce(r.order_id,r.id)) filter(where r.status='confirmed')::int as registration_count,
      count(r.id) filter(where r.status='waitlisted')::int as waitlist_count,
      coalesce(sum(r.units*r.seats_per_unit) filter(where r.status='confirmed'),0)::int as seats,
      coalesce(sum(r.units) filter(where r.status='confirmed' and coalesce(r.booked_kind,o.kind)='sponsorship'),0)::int as sponsors,
      coalesce(sum(r.units) filter(where r.status='confirmed' and coalesce(r.booked_kind,o.kind)='exhibitor'),0)::int as booths,
      coalesce(sum(r.units::bigint*r.unit_price_cents) filter(where r.status='confirmed'),0)::text as booked
    from public.ita_events e left join public.ita_registrations r on r.event_id=e.id and r.status<>'cancelled'
    left join public.ita_event_offers o on o.id=r.offer_id
    group by e.id order by e.start_date,e.start_time nulls first,e.title,e.id`, [eventTimezone, localDemo()],
  ) as EventSummary[];
}

export async function staffEvent(id: string): Promise<StaffEvent | null> {
  const rows = await database().query(
    "select id,revision,status,seat_limit," + eventColumns + " from public.ita_events where id=$1", [id],
  ) as StaffEvent[];
  return rows[0] ?? null;
}

export async function storeEvent(fields: EventFields, user: StaffIdentity, key: { id: string; revision: number } | null, publish: boolean, seatLimit: number | null = null) {
  const sql = database();
  const checkout = permits(user.role, "checkoutLink");
  if (!checkout && fields.external_registration_url) throw new Error("Access denied");
  const actor = user.id;
  const status = publish ? "published" : "draft";
  if (!key) {
    const rows = await sql.query(
      "insert into public.ita_events (slug, title, description, start_date, end_date, start_time, end_time, venue, city, " +
      "legacy_event_url, external_registration_url, status, updated_by, seat_limit) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft',$12,$13) returning id",
      [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
        fields.venue, fields.city, fields.legacy_event_url, fields.external_registration_url, actor, seatLimit],
    ) as { id: string }[];
    return rows[0].id;
  }
  const rows = await sql.query(
    "update public.ita_events set slug=$1, title=$2, description=$3, start_date=$4, end_date=$5, start_time=$6, end_time=$7, " +
    "venue=$8, city=$9, legacy_event_url=$10, external_registration_url=case when $17::boolean then $11 else external_registration_url end, updated_by=$12, status=$13, revision=revision+1, " +
    "updated_at=now(), seat_limit=$16 where id=$14 and revision=$15 returning id",
    [fields.slug, fields.title, fields.description, fields.start_date, fields.end_date, fields.start_time, fields.end_time,
      fields.venue, fields.city, fields.legacy_event_url, fields.external_registration_url, actor, status, key.id, key.revision, seatLimit, checkout],
  ) as { id: string }[];
  return rows[0]?.id ?? null;
}
