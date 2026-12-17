import "server-only";
import { opportunityQuery, type Opportunity } from "./opportunities";
import { database } from "../database";
import { matchCompany, type Submission, type Candidate } from "./matching";

export type Order = Submission & {
  id: string; event_id: string; title: string; created: string; company_id: string | null;
  name: string | null; purchaser_name: string; billing_email: string; total_cents: string;
  payment: "free" | "simulated"; cancelled_at: string | null; decision: string | null;
  reviewed_at: string | null; customer_id: string | null; customer_name: string | null;
};
export type OrderLine = {
  order_id: string; booked_name: string; booked_kind: string; units: number; unit_price_cents: number;
  seats_per_unit: number; item_id: string | null; income_id: string | null; item: string | null; income: string | null;
};
export const usd = (cents: string | number) =>
  new Intl.NumberFormat("en-US",{ style:"currency", currency:"USD" }).format(Number(cents)/100);

function orderQuery(accounting:boolean) {
  return `select o.id,o.event_id,o.company_id,o.submitted_name,o.usdot,o.city,o.region,o.phone,o.purchaser_name,
    o.purchaser_email,o.selected_company,o.total_cents,o.payment,o.cancelled_at,o.decision,o.reviewed_at,e.title,c.name,
    ${accounting ? "o.billing_email,c.customer_id,q.name as customer_name" : "null as billing_email,null as customer_id,null as customer_name"},
    to_char(o.created_at at time zone 'America/Chicago','Mon DD, YYYY') as created
  from public.ita_orders o join public.ita_events e on e.id=o.event_id
  left join public.ita_companies c on c.id=o.company_id
  ${accounting ? "left join public.ita_qbo_customers q on q.id=c.customer_id and q.active" : ""} `;
}

export async function orders(queue: boolean, search = "", page = 1, accounting = false) {
  const rows = await database().query(orderQuery(accounting) + `
    where (not $1 or (o.company_id is null and o.cancelled_at is null)) and
    ($2='' or concat_ws(' ',o.submitted_name,o.purchaser_name,o.purchaser_email,c.name,o.id::text,e.title) ilike '%'||$2||'%')
    order by o.created_at desc,o.id limit 26 offset $3`, [queue,search,(page-1)*25]) as Order[];
  return { rows: rows.slice(0,25), next: rows.length>25 };
}

export async function orderById(id: string, accounting = false) {
  return (await database().query(orderQuery(accounting) + "where o.id=$1", [id]) as Order[])[0];
}

export async function orderLines(id: string, accounting = false) {
  return await database().query(`select r.order_id,r.booked_name,r.booked_kind,r.units,r.unit_price_cents,r.seats_per_unit,
    ${accounting ? "r.item_id,r.income_id,i.name as item,i.income_name as income" : "null as item_id,null as income_id,null as item,null as income"}
    from public.ita_registrations r
    ${accounting ? "left join public.ita_qbo_items i on i.id=r.item_id and i.income_id=r.income_id and i.active" : ""}
    where r.order_id=$1 order by r.booked_name,r.id`, [id]) as OrderLine[];
}

export async function candidates(order: Order, search: string, accounting = false) {
  const companies = await database().query(`
    select c.id,c.name,c.city,c.region,c.usdot,c.phone,c.email,c.member_status,case when $2::boolean then c.customer_id end as customer_id,
      array(select a.name from public.ita_company_aliases a where a.company_id=c.id) as aliases,
      exists(select from public.ita_contacts m where m.company_id=c.id and m.active and lower(m.email)=lower($1)) as known_contact
    from public.ita_companies c order by c.name`, [order.purchaser_email,accounting]) as Candidate[];
  return companies.map(row => matchCompany(order,row,search)).filter(m => m.include)
    .sort((a,b) => b.score-a.score).slice(0,12);
}

export async function opportunities() {
  return await database().query(opportunityQuery, []) as Opportunity[];
}
