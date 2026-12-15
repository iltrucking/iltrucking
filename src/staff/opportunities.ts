export const activityKinds = ["Note", "Call", "Email", "Meeting"] as const;
export const stages = ["New", "Contacted", "Interested", "Follow up", "Closed"] as const;
export const opportunityFilters = [
  "",
  ...stages,
  "All",
  "Guests",
  "Returning",
  "Attended",
  "Non-members",
  "Lapsed",
  "Due",
] as const;
export type OpportunityFilter = (typeof opportunityFilters)[number];

export type Opportunity = {
  id: string;
  name: string;
  member_status: string;
  city: string;
  region: string;
  follow_up: string;
  follow_date: string | null;
  follow_note: string;
  revision: number;
  registrations: number;
  events: number;
  attended: number;
  seats: number;
  value_cents: string;
  last_event: string;
  contact: string;
  email: string;
  phone: string;
  due: boolean;
};

// A prospect is a CRM status. Retain confirmed non-member guests for the
// other views and use the same rule for reminders in the inbox.
export const eligibleOpportunity = `(c.member_status in ('prospect','non-member','lapsed') or
  (c.member_status<>'active' and exists (
     select 1 from public.ita_registrations b where b.company_id=c.id and b.status='confirmed'
  )))`;
export const dueOpportunity = `(c.follow_up<>'Closed' and c.follow_date is not null
  and c.follow_date <= (now() at time zone 'America/Chicago')::date)`;

// The revision check, next step and activity entry must succeed together.
export const logActivitySql = `
  with changed as (
    update public.ita_companies c
    set member_status=case when $8 and c.member_status='non-member' then 'prospect' else c.member_status end,
        follow_up=$1,follow_date=$2,follow_note=coalesce(nullif($3,''),c.follow_note),
        updated_by=$4,updated_at=now(),revision=revision+1
    where c.id=$5 and c.revision=$6 and ${eligibleOpportunity}
    returning id,revision,follow_up,follow_date,updated_by
  )
  insert into public.ita_company_activity(company_id,revision,stage,next_date,note,actor,kind)
  select id,revision,follow_up,follow_date,$3,updated_by,$7 from changed returning company_id`;

// Select a single CRM contact and check attendance by existence. Neither
// extra company contacts nor multiple check-ins should multiply the sales.
export const opportunityQuery = `
  select c.id,c.name,c.member_status,c.city,c.region,c.follow_up,c.follow_date::text,c.follow_note,c.revision,
    ${dueOpportunity} as due,
    count(distinct r.event_id)::int as events,count(distinct coalesce(r.order_id,r.id))::int as registrations,
    count(distinct r.event_id) filter (where exists(select 1 from public.ita_attendees a
      where a.registration_id=r.id and a.checked_in_at is not null))::int as attended,
    coalesce(sum(r.units*r.seats_per_unit),0)::int as seats,
    coalesce(sum(r.units::bigint*r.unit_price_cents),0)::text as value_cents,
    coalesce((array_agg(e.title order by r.created_at desc,r.id))[1],'') as last_event,
    coalesce(nullif((array_agg(r.purchaser_name order by r.created_at desc,r.id))[1],''),person.name,'') as contact,
    coalesce(nullif((array_agg(r.purchaser_email order by r.created_at desc,r.id))[1],''),nullif(person.email,''),c.email) as email,
    coalesce(nullif(person.phone,''),c.phone) as phone
  from public.ita_companies c
  left join public.ita_registrations r on r.company_id=c.id and r.status='confirmed'
  left join public.ita_events e on e.id=r.event_id
  left join lateral (
    select concat_ws(' ',m.first_name,m.last_name) as name,m.email,m.phone
    from public.ita_contacts m where m.company_id=c.id and m.active
    order by m.is_primary desc,lower(m.last_name),lower(m.first_name),m.id limit 1
  ) person on true
  where ${eligibleOpportunity}
  group by c.id,person.name,person.email,person.phone
  order by lower(c.name),c.id`;

export function filterOpportunities(rows: Opportunity[], filter: OpportunityFilter, query: string) {
  const needle = query.trim().toLowerCase();
  return rows.filter((c) => {
    const prospect = c.member_status === "prospect";
    const matches =
      filter === "All" ||
      (filter === "Guests" && c.events > 0) ||
      (filter === "Returning" && c.events > 1) ||
      (filter === "Attended" && c.attended > 1) ||
      (filter === "Non-members" && c.member_status === "non-member") ||
      (filter === "Lapsed" && c.member_status === "lapsed") ||
      (filter === "Due" && c.due) ||
      (prospect && (!filter || filter === c.follow_up));
    return (
      matches &&
      (!needle ||
        [c.name, c.city, c.region, c.email, c.phone, c.contact, c.last_event]
          .join(" ")
          .toLowerCase()
          .includes(needle))
    );
  });
}
