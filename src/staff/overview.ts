import "server-only";
import { registrationSetupNeeded } from "../events/storage";
import { localDemo } from "../demo";
import { cache } from "react";
import { database } from "../database";

export type Attention = { matches: number; due: number; waiting: number; setup: number };
export const attention = cache(async () => {
  const [counts] = (await database().query(
    `select
    (select count(*)::int from public.ita_orders where company_id is null and cancelled_at is null) as matches,
    (select count(*)::int from public.ita_companies c where member_status<>'active' and follow_up<>'Closed'
       and follow_date <= (now() at time zone 'America/Chicago')::date
       and exists(select 1 from public.ita_registrations r where r.company_id=c.id and status='confirmed')) as due,
    (select count(*)::int from public.ita_registrations where status='waitlisted') as waiting,
    (select count(*)::int from public.ita_events e where e.end_date >= (now() at time zone 'America/Chicago')::date
      and ${registrationSetupNeeded("$1")}) as setup`,
    [localDemo()],
  )) as Attention[];
  return counts;
});

export type Daily = { day: string; seats: number; booked: number; guests: number };
export async function dailyTotals() {
  // Group registration lines before joining anything that can have multiple rows per order.
  return (await database().query(
    `with days as (
    select (now() at time zone 'America/Chicago')::date - n as d from generate_series(0,59) n
  ), sales as (
    select (r.created_at at time zone 'America/Chicago')::date as d,
      sum(r.units*r.seats_per_unit) as seats,
      sum(r.units::bigint*r.unit_price_cents) as booked,
      sum(r.units*r.seats_per_unit) filter(where c.member_status<>'active') as guests
      from public.ita_registrations r left join public.ita_companies c on c.id=r.company_id
      where r.status='confirmed' and r.created_at>=now()-interval '61 days' group by 1
  ) select d::text as day, coalesce(seats,0)::int as seats,coalesce(booked,0)::float8 as booked,
    coalesce(guests,0)::int as guests from days left join sales using(d) order by d`,
    [],
  )) as Daily[];
}

export type SearchResult = { label: string; detail: string; href: string };
export async function searchStaff(query: string) {
  const pattern = "%" + query.replace(/^#/, "").replace(/[\\%_]/g, "\\$&") + "%";
  return (await database().query(
    `
  (select c.name as label, concat_ws(' · ','Company',nullif(c.city,''),c.member_status) as detail,
       '/staff/crm/'||c.id as href from public.ita_companies c
    where concat_ws(' ',name,city,email,usdot,member_number) ilike $1
      or exists(select from public.ita_company_aliases a where a.company_id=c.id and a.name ilike $1)
      or exists(select from public.ita_contacts m where m.company_id=c.id and concat_ws(' ',first_name,last_name,m.email) ilike $1)
    order by name limit 5)
  union all
  (select title,'Event · '||start_date::text,'/staff/events/'||id from public.ita_events
    where concat_ws(' ',title,city,venue) ilike $1 order by start_date desc limit 5)
  union all
  (select coalesce(c.name,o.submitted_name),'Order #'||upper(left(o.id::text,8))||' · '||o.purchaser_name,
       '/staff/orders/'||o.id from public.ita_orders o left join public.ita_companies c on c.id=o.company_id
     where concat_ws(' ',o.id::text,o.submitted_name,c.name,o.purchaser_name,o.purchaser_email) ilike $1
     order by o.created_at desc limit 5)
  union all
  (select a.name,'Attendee · '||e.title, '/staff/events/'||e.id||'/registrations?booking='||r.id||'#'||r.id
     from public.ita_attendees a join public.ita_registrations r on r.id=a.registration_id
     join public.ita_events e on e.id=r.event_id where concat_ws(' ',a.name,a.email) ilike $1
     order by e.start_date desc limit 5)`,
    [pattern],
  )) as SearchResult[];
}
