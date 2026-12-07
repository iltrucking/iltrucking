import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { eventDate } from "../../../../src/events/model";
import { publicRegistrationOffers } from "../../../../src/events/registration";
import { publishedEvent } from "../../../../src/events/storage";
import { submitRegistration } from "./actions";
import { RegistrationForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Register({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await publishedEvent(slug);
  if (!event) notFound();
  if (event.external_registration_url) redirect(event.external_registration_url);
  const offers = await publicRegistrationOffers(slug);
  return <main className="event-shell">
    <Link href={"/events/" + event.slug}>Back to event details</Link>
    <h1>Register for {event.title}</h1>
    <p>{eventDate(event)}</p>
    {offers.length ?
      <RegistrationForm offers={offers} action={submitRegistration.bind(null, slug, randomUUID())} /> :
      <p>Online registration is currently unavailable for this event.</p>}
  </main>;
}
