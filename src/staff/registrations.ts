import "server-only";
import { permits, type StaffIdentity } from "./access";
import { boothLabel } from "./booths";
import { database } from "../database";
import { type EditKey, email, integer, isUuid, type offerFields, oneOf, registrationStatuses, text, uuid } from "./fields";

export function registrationFields(form: FormData) {
  const affiliation = text(form, "affiliation", 73);
  const [company, contact, extra] = affiliation.split(":");
  if (extra !== undefined || !isUuid(company) || (contact && !isUuid(contact))) {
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
export type Offer = OfferFields & EditKey & { reserved_units: number; held_units: number };
export type Registration = RegistrationFields & EditKey & {
  kind: Offer["kind"]; order_id: string | null; payment: string | null; offer_name: string; company_name: string | null; seats_per_unit: number; unit_price_cents: number | null;
};
export type Attendee = Pick<AttendeeFields, "name" | "email"> & EditKey & { registration_id: string; checked_in_at: string | null };
export type Affiliation = { company_id: string; company_name: string; contact_id: string | null; contact_name: string | null };

export async function eventRoster(event: string, includeAffiliations = true, accounting = false) {
  const sql = database();
  const [offers, registrations, attendees, affiliations] = await Promise.all([
    sql.query(
      "select o.id,o.name,o.description,o.kind,o.active,o.revision,case when $2::boolean then o.item_id end as item_id,o.price_cents,o.seats_per_unit,o.unit_limit, " +
      "coalesce(sum(r.units),0)::int as reserved_units, " +
      "(select count(*)::int from public.ita_booth_spaces s where s.offer_id=o.id and s.registration_id is null) as held_units " +
      "from public.ita_event_offers o left join public.ita_registrations r " +
      "on r.offer_id=o.id and r.status='confirmed' where o.event_id=$1 group by o.id order by o.active desc,o.name", [event,accounting],
    ).then((rows) => rows as Offer[]),
    sql.query(
      "select r.id,r.revision,r.offer_id,r.company_id,r.contact_id,r.purchaser_name,r.purchaser_email,r.units,r.status,r.notes," +
      "r.order_id,r.seats_per_unit,r.unit_price_cents,coalesce(r.booked_kind,o.kind) as kind,coalesce(r.booked_name,o.name) as offer_name,coalesce(c.name,b.submitted_name) as company_name,b.payment " +
      "from public.ita_registrations r join public.ita_event_offers o on o.id=r.offer_id left join public.ita_orders b on b.id=r.order_id " +
      "left join public.ita_companies c on c.id=r.company_id where r.event_id=$1 order by (r.status='cancelled'),r.created_at,r.id", [event],
    ).then((rows) => rows as Registration[]),
    sql.query(
      "select a.id,a.revision,a.registration_id,a.name,a.email,a.checked_in_at::text from public.ita_attendees a join public.ita_registrations r " +
      "on r.id=a.registration_id where r.event_id=$1 order by a.name,a.id", [event],
    ).then((rows) => rows as Attendee[]),
    !includeAffiliations ? [] : sql.query(
      "select c.id as company_id,c.name as company_name,null::uuid as contact_id,null::text as contact_name from public.ita_companies c " +
      "union all select c.id,c.name,m.id,m.first_name || ' ' || m.last_name from public.ita_contacts m " +
      "join public.ita_companies c on c.id=m.company_id where m.active order by company_name,contact_name nulls first", [],
    ).then((rows) => rows as Affiliation[]),
  ]);
  return { offers, registrations, attendees, affiliations };
}

export async function saveOffer(event: string, fields: OfferFields, user: StaffIdentity, key: EditKey | null) {
  const accounting = permits(user.role, "accounting");
  if (!permits(user.role, "pricing") || (fields.item_id && !accounting)) throw new Error("Access denied");
  const sql = database();
  const values = [
    event, fields.name, fields.kind, fields.seats_per_unit, fields.unit_limit, fields.price_cents, fields.active, user.id, fields.item_id, fields.description,
  ];
  const rows = key ? await sql.query(
    "update public.ita_event_offers set name=$2,kind=$3,seats_per_unit=$4,unit_limit=$5,price_cents=$6,active=$7," +
    "updated_by=$8,item_id=case when $13::boolean then $9 else item_id end,description=$10,revision=revision+1 " +
    "where event_id=$1 and id=$11 and revision=$12 and ($13 or item_id is null or kind=$3) returning id", [...values, key.id, key.revision, accounting],
  ) : await sql.query(
    "insert into public.ita_event_offers (event_id,name,kind,seats_per_unit,unit_limit,price_cents,active,updated_by,item_id,description) " +
    "values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id", values,
  );
  return rows.length === 1;
}

export async function saveRegistration(event: string, fields: RegistrationFields, actor: string, key: EditKey | null, request: string) {
  const sql = database();
  const rows = await sql.query("select public.ita_save_registration($1,$2,$3,$4,$5,$6) as id " +
    "where not exists(select from public.ita_registrations where id=$2 and order_id is not null)",
    [event, key?.id ?? null, key?.revision ?? null, request, JSON.stringify(fields), actor]) as { id: string }[];
  if (!rows.length) throw new Error("Invalid order edit");
  return rows[0].id;
}

export async function saveAttendee(event: string, registration: string, fields: AttendeeFields, actor: string, key: EditKey | null, request: string) {
  const sql = database();
  await sql.query("select public.ita_save_attendee($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [event, registration, key?.id ?? null, key?.revision ?? null, request, fields.name, fields.email, fields.checked_in, actor]);
}

export async function rosterExport(event: string) {
  const sql = database();
  const rows = await sql.query(
    "select e.title as event,r.status,coalesce(r.booked_name,o.name) as registration_type,r.units,r.units*r.seats_per_unit as seats,r.purchaser_name," +
    "r.purchaser_email,coalesce(c.name,b.submitted_name) as company,a.name as attendee,a.email as attendee_email,a.checked_in_at::text," +
    "array(select position from public.ita_booth_spaces s where s.registration_id=r.id order by position) as positions " +
    "from public.ita_registrations r join public.ita_events e on e.id=r.event_id join public.ita_event_offers o on o.id=r.offer_id " +
    "left join public.ita_orders b on b.id=r.order_id left join public.ita_companies c on c.id=r.company_id left join public.ita_attendees a on a.registration_id=r.id " +
    "where r.event_id=$1 order by r.status,r.purchaser_name,a.name", [event],
  ) as (Record<string, unknown> & { positions: number[] })[];
  return rows.map(({ positions, ...entry }): Record<string, unknown> => ({
    ...entry, booth_spaces: positions.map(boothLabel).join(", "),
  }));
}
