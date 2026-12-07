import "server-only";
import { database } from "../database";
import { email, integer, text, uuid } from "../staff/fields";
import { eventTimezone } from "./model";

export type PublicOffer = { id: string; name: string; price_cents: number | null };

// Apply the same eligibility rules when displaying the form and when recording a reservation.
const openRegistration = "e.slug=$1 and e.status='published' and e.external_registration_url is null " +
  "and e.end_date >= (now() at time zone $2)::date";

export async function publicRegistrationOffers(slug: string): Promise<PublicOffer[]> {
  return await database().query(
    "select o.id,o.name,o.price_cents from public.ita_event_offers o join public.ita_events e on e.id=o.event_id " +
    "where " + openRegistration + " and o.active order by o.name,o.id", [slug, eventTimezone],
  ) as PublicOffer[];
}

export function publicRegistrationFields(form: FormData) {
  const purchaserEmail = email(form, "purchaser_email");
  if (!purchaserEmail) throw new Error("Email required");
  return {
    offer_id: uuid(form, "offer_id", true),
    purchaser_name: text(form, "purchaser_name", 180, true),
    purchaser_email: purchaserEmail,
    units: integer(form, "units", 1, 100, true),
    status: "confirmed",
    notes: "",
  };
}

export async function registerPublicly(slug: string, request: string, fields: ReturnType<typeof publicRegistrationFields>) {
  // Lock the event before checking its registration mode so an admin edit cannot race the submission.
  const rows = await database().query(
    "with eligible as (select e.id from public.ita_events e where " + openRegistration + " for update) " +
    "select public.ita_save_registration(id,null,null,$3,$4,'public-registration') from eligible",
    [slug, eventTimezone, request, JSON.stringify(fields)],
  );
  return rows.length === 1;
}
