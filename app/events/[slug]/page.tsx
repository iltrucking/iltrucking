import Link from "next/link";
import { notFound } from "next/navigation";
import { eventDate, registrationHref } from "../../../src/events/model";
import { publishedEvent } from "../../../src/events/storage";
import { EventHero } from "../event-hero";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await publishedEvent(slug);
  if (!event) notFound();
  const location = [event.venue, event.city].filter(Boolean).join(" · ");
  return <>
    <EventHero title={event.title}><Link href="/events">All events</Link></EventHero>
    <section className="ita-event-container ita-event-content ita-event-detail" aria-label="Event details">
      <div className="ita-event-facts">
        <p><time dateTime={event.start_date}>{eventDate(event)}</time></p>
        {location && <p>{location}</p>}
      </div>
      {event.description && <p className="event-description">{event.description}</p>}
      <div className="event-actions">
        <a className="ita-event-cta" href={registrationHref(event)}>Register</a>
        {event.legacy_event_url && event.legacy_event_url !== event.external_registration_url &&
          <a href={event.legacy_event_url}>Legacy event details</a>}
      </div>
    </section>
  </>;
}
