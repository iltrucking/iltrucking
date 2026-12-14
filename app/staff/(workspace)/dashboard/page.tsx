import Link from "next/link";
import { database } from "../../../../src/database";
import { requireStaff } from "../../../../src/staff/guard";
import { Empty, PageHeader, Panel } from "../components";

export default async function StaffDashboard() {
  await requireStaff();
  const sql = database();
  const [counts, upcoming] = await Promise.all([
    sql.query("select (select count(*)::int from public.ita_companies) as companies," +
      "(select count(*)::int from public.ita_contacts where active) as contacts," +
      "(select count(*)::int from public.ita_orders where company_id is null and cancelled_at is null) as review," +
      "(select count(distinct c.id)::int from public.ita_companies c join public.ita_registrations r on r.company_id=c.id where c.member_status<>'active' and r.status='confirmed') as prospects," +
      "(select count(*)::int from public.ita_events where status='draft') as drafts," +
      "(select count(*)::int from public.ita_registrations where status='waitlisted') as waitlist", []),
    sql.query("select id,title,start_date::text,status from public.ita_events where end_date>=(now() at time zone 'America/Chicago')::date " +
      "order by start_date,title limit 8", []).then((rows) => rows as { id: string; title: string; start_date: string; status: string }[]),
  ]);
  return <>
    <PageHeader title="Overview" actions={<Link className="workspace-button" href="/staff/events/new">Add Event</Link>} />
    <div className="workspace-metrics">
      {[
        { href: "/staff/review", label: "Awaiting review", value: counts[0]?.review },
        { href: "/staff/opportunities", label: "Opportunities", value: counts[0]?.prospects },
        { href: "/staff/crm", label: "Companies", value: counts[0]?.companies },
        { href: "/staff/crm", label: "Active contacts", value: counts[0]?.contacts },
        { href: "/staff/events?view=draft", label: "Draft events", value: counts[0]?.drafts },
        { href: "/staff/events?view=waitlist", label: "Waitlisted registrations", value: counts[0]?.waitlist },
      ].map((item) => <Link className="workspace-metric" key={item.label} href={item.href}>
        <span>{item.label}</span><strong>{item.value ?? 0}</strong>
      </Link>)}
    </div>
    <Panel title="Upcoming events">
      {upcoming.length ? <div className="workspace-table-wrap"><table className="workspace-table">
        <thead><tr><th>Event</th><th>Starts</th><th>Status</th><th>Roster</th></tr></thead>
        <tbody>{upcoming.map((event) => <tr key={event.id}>
          <th scope="row"><Link href={"/staff/events/" + event.id}>{event.title}</Link></th>
          <td>{event.start_date}</td><td className="workspace-status">{event.status}</td>
          <td><Link href={"/staff/events/" + event.id + "/registrations"}>View roster<span className="workspace-sr"> for {event.title}</span></Link></td>
        </tr>)}</tbody>
      </table></div> : <Empty>No upcoming events.</Empty>}
    </Panel>
  </>;
}
