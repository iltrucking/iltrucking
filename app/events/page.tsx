import Link from "next/link";
import { eventDate, legacyCalendar, registrationHref } from "../../src/events/model";
import { upcomingEvents } from "../../src/events/storage";

export const dynamic = "force-dynamic";

export default async function EventCalendar() {
  const events = await upcomingEvents().catch(() => []);
  return (
    <main className="event-shell">
      <Link href="/">Illinois Trucking Association</Link>
      <h1>Events</h1>
      {events.length ? (
        <ul className="calendar-list">
          {events.map((event) => (
            <li key={event.slug}>
              <h2><Link href={"/events/" + event.slug}>{event.title}</Link></h2>
              <p>{eventDate(event)}</p>
              <p>{[event.venue, event.city].filter(Boolean).join(" · ")}</p>
              <a className="event-button" href={registrationHref(event)} aria-label={"Register for " + event.title}>Register</a>
            </li>
          ))}
        </ul>
      ) : <p>The current ITA calendar has the latest event listings and registration information.</p>}
      <a className="event-button" href={legacyCalendar}>View the current ITA calendar</a>
    </main>
  );
}
