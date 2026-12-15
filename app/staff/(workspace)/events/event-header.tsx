import Link from "next/link";
import { ArrowLeft, ArrowUpRight, CalendarDays, MapPin, Plus } from "lucide-react";
import { eventDate, type StaffEvent } from "../../../../src/events/model";
import "./events.css";

export function EventStatus({ status }: { status: StaffEvent["status"] }) {
  return (
    <span className={"event-status event-status-" + status}>{status === "draft" ? "Draft" : "Published"}</span>
  );
}
const sections = [
  ["overview", "Overview", ""],
  ["registrations", "Roster", "/registrations"],
  ["sponsors", "Sponsors", "/registrations?area=sponsors"],
  ["booths", "Booths", "/registrations?area=booths"],
  ["types", "Pricing & types", "/registrations?area=types"],
  ["details", "Edit event", "?edit=1"],
] as const;

export function EventHeader({ event, section }: { event: StaffEvent; section: (typeof sections)[number][0] }) {
  const href = "/staff/events/" + event.id;
  const place = [event.venue, event.city].filter(Boolean).join(", ");
  return (
    <div className="event-head">
      <div className="ita-event-banner">
        <div className="event-breadcrumb">
          <Link href="/staff/events">
            <ArrowLeft size={15} /> All events
          </Link>
          <span className={"banner-" + event.status}>{event.status === "draft" ? "Draft" : "Published"}</span>
          {event.status === "published" && (
            <Link href={"/events/" + event.slug}>
              Public page <ArrowUpRight size={14} />
            </Link>
          )}
        </div>
        <h1>{event.title}</h1>
        <div className="event-metadata">
          <span>
            <CalendarDays size={16} />
            {eventDate(event)}
          </span>
          {place && (
            <span>
              <MapPin size={16} />
              {place}
            </span>
          )}
        </div>
      </div>
      <div className="event-links">
        <nav aria-label="Manage this event">
          {sections.map(([id, label, path]) => (
            <Link key={id} href={href + path} aria-current={section === id ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <Link href={href + "/registrations?add=1#roster"} className="workspace-button event-add">
          <Plus size={16} /> Add registration
        </Link>
      </div>
    </div>
  );
}
