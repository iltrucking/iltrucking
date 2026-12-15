import "server-only";
import { database, databaseConfigured } from "../database";
import { localDemo } from "../demo";
import type { checkoutFields, DirectoryEntry, PublicOffer } from "./checkout";
import { eventTimezone } from "./model";

export async function publicRegistrationOffers(slug: string): Promise<PublicOffer[]> {
  return await database().query(`
    select o.id,o.name,o.description,o.revision,o.kind,o.seats_per_unit,o.price_cents,
      o.unit_limit - coalesce(sum(r.units),0)::int
        - (select count(*)::int from public.ita_booth_spaces s where s.offer_id=o.id and s.registration_id is null) as remaining
    from public.ita_event_offers o join public.ita_events e on e.id=o.event_id
    left join public.ita_registrations r on r.offer_id=o.id and r.status='confirmed'
    left join public.ita_qbo_items i on i.id=o.item_id and i.active
    where e.slug=$1 and e.status='published' and e.external_registration_url is null
      and e.end_date >= (now() at time zone $2)::date and o.active
      and (o.price_cents=0 or ($3 and o.price_cents>0 and i.id is not null))
    group by o.id order by case o.kind when 'attendee' then 1 when 'table or team' then 2
        when 'sponsorship' then 3 else 4 end,o.name,o.id`, [slug, eventTimezone, localDemo()],
  ) as PublicOffer[];
}

// Only intentionally published labels are searchable. No contact, alias,
// membership, accounting or internal CRM identifier leaves the server.
export async function directorySearch(term: string): Promise<DirectoryEntry[]> {
  if (!databaseConfigured() || term.length > 180 || term.replace(/[^\p{L}\p{N}]/gu, "").length < 3) return [];
  return await database().query(`
    with search as (select public.ita_company_key($1) as k)
    select directory_id,name,city,region from public.ita_companies,search
    where listed and length(k)>=3 and (starts_with(public.ita_company_key(name),k)
      or starts_with(lower(name),lower($1)))
    order by public.ita_company_key(name)=k desc,name,city,directory_id limit 6`, [term],
  ) as DirectoryEntry[];
}

export async function registerPublicly(slug: string, request: string, fields: ReturnType<typeof checkoutFields>) {
  const [result] = await database().query("select * from public.ita_checkout($1,$2,$3,$4)",
    [slug, request, JSON.stringify(fields), localDemo()]);
  return { reference: String(result.reference).slice(0, 8).toUpperCase(),
    total: Number(result.total), simulated: result.payment_mode === "simulated" };
}
