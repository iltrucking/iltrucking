import Link from "next/link";
import { eventDate, type StaffEvent } from "../../../../src/events/model";
import { Back, PageHeader } from "../components";
import "./events.css";

export function EventStatus({ status }: { status: StaffEvent["status"] }) {
  return <span className={"event-status event-status-" + status}>{status === "draft" ? "Draft" : "Published"}</span>;
}

export function EventHeader({ event, section }: { event: StaffEvent; section: "details" | "registrations" }) {
  const href = "/staff/events/" + event.id;
  return <>
    <Back href="/staff/events">All events</Back>
    <PageHeader title={event.title} description={eventDate(event)}
      actions={<>
        <EventStatus status={event.status} />
        {event.status === "published" && <Link className="workspace-button workspace-secondary" href={"/events/" + event.slug}>View public event</Link>}
        {section === "registrations" && <a href={href + "/registrations/export"} className="workspace-button">Export roster CSV</a>}
      </>} />
    <nav className="event-tabs" aria-label="Event sections">
      <Link href={href} aria-current={section === "details" ? "page" : undefined}>Details</Link>
      <Link href={href + "/registrations"} aria-current={section === "registrations" ? "page" : undefined}>Registrations</Link>
    </nav>
  </>;
}
