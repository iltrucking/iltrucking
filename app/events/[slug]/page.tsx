import Link from "next/link";
import { notFound } from "next/navigation";
import { eventDate, registrationHref } from "../../../src/events/model";
import { publishedEvent } from "../../../src/events/storage";

export const dynamic = "force-dynamic";

export default async function EventPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await publishedEvent(slug);
  if (!event) notFound();
  return (
    <main className="event-shell">
      <Link href="/events">Events</Link>
      <h1>{event.title}</h1>
      <p>{eventDate(event)}</p>
      <p>{[event.venue, event.city].filter(Boolean).join(" · ")}</p>
      {event.description && <p className="event-description">{event.description}</p>}
      <div className="event-actions">
        <a className="event-button" href={registrationHref(event)}>Register</a>
        {event.legacy_event_url && event.legacy_event_url !== event.external_registration_url &&
          <a href={event.legacy_event_url}>Legacy event details</a>}
      </div>
    </main>
  );
}
