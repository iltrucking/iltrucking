import Link from "next/link";
import { requireStaff } from "../../../../src/staff/guard";
import { rosterEvents } from "../../../../src/staff/registrations";
import { Empty, Notice, PageHeader, Panel } from "../components";

export default async function Registrations({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  await requireStaff();
  const [events, { notice }] = await Promise.all([rosterEvents(), searchParams]);
  return <>
    <PageHeader title="Registrations" description="Manage registration types, bookings, waitlists, attendee rosters, and check-in by event."
      actions={<Link href="/staff/events" className="workspace-button workspace-secondary">Manage events</Link>} />
    <Notice code={notice} />
    <Panel>
      {events.length ? <div className="workspace-table-wrap"><table className="workspace-table">
        <thead><tr><th>Event</th><th>Starts</th><th>Event status</th><th>Active bookings</th><th>Seat limit</th></tr></thead>
        <tbody>{events.map((event) => <tr key={event.id}>
          <th scope="row"><Link href={"/staff/registrations/" + event.id}>{event.title}</Link></th>
          <td>{event.start_date}</td><td className="workspace-status">{event.status}</td>
          <td>{event.registration_count}</td><td>{event.seat_limit ?? "Unlimited"}</td>
        </tr>)}</tbody>
      </table></div> : <Empty>Create an event to start taking registrations.</Empty>}
    </Panel>
  </>;
}
