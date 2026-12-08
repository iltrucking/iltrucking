import type { Metadata } from "next";
import Link from "next/link";
import { eventDate, legacyCalendar, registrationHref } from "../../src/events/model";
import { upcomingEvents } from "../../src/events/storage";
import { EventHero } from "./event-hero";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Events | Illinois Trucking Association" };

export default async function EventCalendar() {
  const events = await upcomingEvents().catch(() => null);
  return <>
    <EventHero title="Events" calendar />
    <section className="ita-event-container ita-event-content" aria-labelledby="upcoming-events">
      <h2 id="upcoming-events">Upcoming events</h2>
      {events?.length ? <>
        <ul className="ita-calendar-list">
          {events.map((event) => {
            const location = [event.venue, event.city].filter(Boolean).join(" · ");
            return <li key={event.slug} className="ita-calendar-event">
              <div>
                <time dateTime={event.start_date}>{eventDate(event)}</time>
                <h3><Link href={"/events/" + event.slug}>{event.title}</Link></h3>
                {location && <p>{location}</p>}
              </div>
              <a className="ita-event-cta" href={registrationHref(event)} aria-label={"Register for " + event.title}>Register</a>
            </li>;
          })}
        </ul>
        <a className="ita-legacy-calendar" href={legacyCalendar}>View the GrowthZone calendar</a>
      </> : <div className="ita-calendar-empty">
        <p>{events ? "There are no upcoming events listed here yet. Visit the ITA calendar for event listings and registration." :
          "This calendar is temporarily unavailable. Visit the ITA calendar for event listings and registration."}</p>
        <a className="ita-event-cta" href={legacyCalendar}>View the current ITA calendar</a>
      </div>}
    </section>
  </>;
}
