import "server-only";
import { database } from "../database";
import { type EditKey, email, integer, isUuid, offerKinds, offerPrice, oneOf, registrationStatuses, text, uuid } from "./fields";

export function offerFields(form: FormData) {
  return {
    name: text(form, "name", 150, true), kind: oneOf(form, "kind", offerKinds),
    seats_per_unit: integer(form, "seats_per_unit", 0, 100, true),
    unit_limit: integer(form, "unit_limit", 1, 100000), price_cents: offerPrice(form), active: form.get("active") === "on",
  };
}

export function registrationFields(form: FormData) {
  const affiliation = text(form, "affiliation", 73);
  const [company, contact, extra] = affiliation.split(":");
  if (extra !== undefined || (company && !isUuid(company)) || (contact && (!company || !isUuid(contact)))) {
    throw new Error("Invalid company or contact");
  }
  return {
    offer_id: uuid(form, "offer_id", true), company_id: company || null, contact_id: contact || null,
    purchaser_name: text(form, "purchaser_name", 180, true), purchaser_email: email(form, "purchaser_email"),
    units: integer(form, "units", 1, 100, true), status: oneOf(form, "status", registrationStatuses), notes: text(form, "notes", 4000),
  };
}

export function attendeeFields(form: FormData) {
  return { name: text(form, "name", 180, true), email: email(form, "email"), checked_in: form.get("checked_in") === "on" };
}

type OfferFields = ReturnType<typeof offerFields>;
type RegistrationFields = ReturnType<typeof registrationFields>;
type AttendeeFields = ReturnType<typeof attendeeFields>;
export type Offer = OfferFields & EditKey & { reserved_units: number };
export type Registration = RegistrationFields & EditKey & {
  offer_name: string; company_name: string | null; seats_per_unit: number; unit_price_cents: number | null;
};
export type Attendee = Pick<AttendeeFields, "name" | "email"> & EditKey & { registration_id: string; checked_in_at: string | null };
export type RosterEvent = { id: string; title: string; start_date: string; status: string; seat_limit: number | null };
export type Affiliation = { company_id: string; company_name: string; contact_id: string | null; contact_name: string | null };

export async function rosterEvents() {
  const sql = database();
  return await sql.query(
    "select e.id, e.title, e.start_date::text, e.status, e.seat_limit, count(r.id)::int as registration_count " +
    "from public.ita_events e left join public.ita_registrations r on r.event_id=e.id and r.status<>'cancelled' " +
    "group by e.id order by e.start_date desc,e.title", [],
  ) as (RosterEvent & { registration_count: number })[];
}

export async function eventRoster(event: string) {
  const sql = database();
  const [events, offers, registrations, attendees, affiliations] = await Promise.all([
    sql.query("select id,title,start_date::text,status,seat_limit from public.ita_events where id=$1", [event]).then((rows) => rows as RosterEvent[]),
    sql.query(
      "select o.*,coalesce(sum(r.units),0)::int as reserved_units from public.ita_event_offers o left join public.ita_registrations r " +
      "on r.offer_id=o.id and r.status='confirmed' where o.event_id=$1 group by o.id order by o.active desc,o.name", [event],
    ).then((rows) => rows as Offer[]),
    sql.query(
      "select r.*,o.name as offer_name,c.name as company_name from public.ita_registrations r join public.ita_event_offers o on o.id=r.offer_id " +
      "left join public.ita_companies c on c.id=r.company_id where r.event_id=$1 order by (r.status='cancelled'),r.created_at,r.id", [event],
    ).then((rows) => rows as Registration[]),
    sql.query(
      "select a.id,a.revision,a.registration_id,a.name,a.email,a.checked_in_at::text from public.ita_attendees a join public.ita_registrations r " +
      "on r.id=a.registration_id where r.event_id=$1 order by a.name,a.id", [event],
    ).then((rows) => rows as Attendee[]),
    sql.query(
      "select c.id as company_id,c.name as company_name,null::uuid as contact_id,null::text as contact_name from public.ita_companies c " +
      "union all select c.id,c.name,m.id,m.first_name || ' ' || m.last_name from public.ita_contacts m " +
      "join public.ita_companies c on c.id=m.company_id where m.active order by company_name,contact_name nulls first", [],
    ).then((rows) => rows as Affiliation[]),
  ]);
  return { event: events[0] ?? null, offers, registrations, attendees, affiliations };
}

export async function saveOffer(event: string, fields: OfferFields, actor: string, key: EditKey | null) {
  const sql = database();
  const values = [
    event, fields.name, fields.kind, fields.seats_per_unit, fields.unit_limit, fields.price_cents, fields.active, actor,
  ];
  const rows = key ? await sql.query(
    "update public.ita_event_offers set name=$2,kind=$3,seats_per_unit=$4,unit_limit=$5,price_cents=$6,active=$7," +
    "updated_by=$8,revision=revision+1 where event_id=$1 and id=$9 and revision=$10 returning id", [...values, key.id, key.revision],
  ) : await sql.query(
    "insert into public.ita_event_offers (event_id,name,kind,seats_per_unit,unit_limit,price_cents,active,updated_by) " +
    "values ($1,$2,$3,$4,$5,$6,$7,$8) returning id", values,
  );
  return rows.length === 1;
}

export async function saveRegistration(event: string, fields: RegistrationFields, actor: string, key: EditKey | null, request: string) {
  const sql = database();
  const rows = await sql.query("select public.ita_save_registration($1,$2,$3,$4,$5,$6) as id",
    [event, key?.id ?? null, key?.revision ?? null, request, JSON.stringify(fields), actor]) as { id: string }[];
  return rows[0].id;
}

export async function saveAttendee(event: string, registration: string, fields: AttendeeFields, actor: string, key: EditKey | null, request: string) {
  const sql = database();
  await sql.query("select public.ita_save_attendee($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [event, registration, key?.id ?? null, key?.revision ?? null, request, fields.name, fields.email, fields.checked_in, actor]);
}

export async function rosterExport(event: string) {
  const sql = database();
  return await sql.query(
    "select e.title as event,r.status,o.name as registration_type,r.units,r.units*r.seats_per_unit as seats,r.purchaser_name," +
    "r.purchaser_email,c.name as company,a.name as attendee,a.email as attendee_email,a.checked_in_at::text " +
    "from public.ita_registrations r join public.ita_events e on e.id=r.event_id join public.ita_event_offers o on o.id=r.offer_id " +
    "left join public.ita_companies c on c.id=r.company_id left join public.ita_attendees a on a.registration_id=r.id " +
    "where r.event_id=$1 order by r.status,r.purchaser_name,a.name", [event],
  ) as Record<string, string | number | null>[];
}
