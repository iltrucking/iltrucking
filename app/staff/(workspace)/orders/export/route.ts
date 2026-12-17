import { permits } from "../../../../../src/staff/access";
import { database } from "../../../../../src/database";
import { staffUser } from "../../../../../src/events/auth";
import { disableStaffCache } from "../../../../../src/staff/guard";

const columns = ["order_id","created","company","submitted_name","company_review","sandbox_customer","event","billing_email",
  "offer","units","unit_price","line_amount","item_id","income_id","status"];

function cell(value: unknown) {
  const text = String(value ?? "");
  return '"' + (/^\s*[=+@-]|^[\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"','""') + '"';
}

export async function GET(request:Request) {
  const user=await staffUser();
  if (user && !permits(user.role, "financialExport")) return new Response("Financial Admin access required",{status:403,headers:disableStaffCache});
  if (!user) return new Response("Staff access required",{status:401,headers:disableStaffCache});
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0,120) ?? "";
  const rows = await database().query(`
    with exported as materialized (
    select o.id as order_id,(o.created_at at time zone 'America/Chicago')::date::text as created,
      coalesce(c.name,o.submitted_name) as company,o.submitted_name,
      case when o.company_id is null then 'pending' else 'reviewed' end as company_review,
      c.customer_id as sandbox_customer,e.title as event,o.billing_email,r.booked_name as offer,r.units,
      round(r.unit_price_cents/100.0,2) as unit_price,round(r.units::bigint*r.unit_price_cents/100.0,2) as line_amount,
      r.item_id,r.income_id,case when o.cancelled_at is not null then 'cancelled' else o.payment end as status
    from public.ita_orders o join public.ita_registrations r on r.order_id=o.id join public.ita_events e on e.id=o.event_id
    left join public.ita_companies c on c.id=o.company_id
    where ($1='' or concat_ws(' ',o.submitted_name,o.purchaser_name,o.purchaser_email,c.name,o.id::text,e.title) ilike '%'||$1||'%')
    ), logged as (
      insert into public.ita_financial_audit(actor,action,label,after_values)
      select $2,'export','Orders CSV',jsonb_build_object('rows',count(*)) from exported
    ) select * from exported order by company,created,order_id,offer`,[q,user.id]);
  const csv = [columns.join(","), ...rows.map(row=>columns.map(k=>cell(row[k])).join(","))].join("\r\n");
  return new Response(csv+"\r\n",{headers:{...disableStaffCache,"Content-Type":"text/csv; charset=utf-8",
    "Content-Disposition":'attachment; filename="ita-order-review.csv"'}});
}
