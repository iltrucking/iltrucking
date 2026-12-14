import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventDate } from "../../../../src/events/model";
import { publicRegistrationOffers } from "../../../../src/events/registration";
import { publishedEvent } from "../../../../src/events/storage";
import { localDemo } from "../../../../src/demo";
import { submitRegistration } from "./actions";
import { RegistrationForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Register({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await publishedEvent(slug);
  if (!event) notFound();
  if (event.external_registration_url) redirect(event.external_registration_url);
  const offers = await publicRegistrationOffers(slug);
  return <>
    <section className="booking-page" aria-label="Registration"><div className="ita-event-container">
      <Link href={"/events/" + event.slug}>← Event details</Link>
      {localDemo() && <span className="guest-practice">Practice event · Fictional data only</span>}
      <h1>{event.title}</h1>
      <p className="ita-event-facts"><time dateTime={event.start_date}>{eventDate(event)}</time>{event.city && " · " + event.city}</p>
      {offers.length ?
        <RegistrationForm practice={localDemo()} offers={offers} action={submitRegistration.bind(null, slug, randomUUID())} /> :
        <p>Online registration is currently unavailable for this event.</p>}
    </div></section>
  </>;
}
