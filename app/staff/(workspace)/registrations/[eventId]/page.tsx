import Link from "next/link";
import { notFound } from "next/navigation";
import { isUuid } from "../../../../../src/staff/fields";
import { requireStaff } from "../../../../../src/staff/guard";
import { type Attendee, eventRoster } from "../../../../../src/staff/registrations";
import { Back, Empty, Notice, PageHeader, Panel } from "../../components";
import { AttendeeForm, OfferForm, RegistrationForm } from "./forms";

export default async function Roster({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ notice?: string; q?: string; booking?: string }> }) {
  await requireStaff();
  const [{ eventId }, { notice, q, booking }] = await Promise.all([params, searchParams]);
  if (!isUuid(eventId)) notFound();
  const { event, offers, registrations, attendees, affiliations } = await eventRoster(eventId);
  if (!event) notFound();
  const seats = registrations.reduce((total, row) => total + (row.status === "confirmed" ? row.units * row.seats_per_unit : 0), 0);
  const waitlist = registrations.filter((row) => row.status === "waitlisted").length;
  const byRegistration = new Map<string, Attendee[]>();
  for (const attendee of attendees) {
    const entries = byRegistration.get(attendee.registration_id);
    if (entries) entries.push(attendee);
    else byRegistration.set(attendee.registration_id, [attendee]);
  }
  const search = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const needle = search.toLowerCase();
  const visible = needle ? registrations.filter((row) =>
    [row.purchaser_name, row.purchaser_email, row.company_name ?? "", row.status, ...(byRegistration.get(row.id) ?? []).map((attendee) => attendee.name)]
      .some((value) => value.toLowerCase().includes(needle)),
  ) : registrations;
  return <>
    <Back href="/staff/registrations">All events</Back>
    <PageHeader title={event.title} description={event.start_date + " · " + event.status}
      actions={<>
        <Link href={"/staff/events?event=" + eventId} className="workspace-button workspace-secondary">Edit event</Link>
        <a href={"/staff/registrations/" + eventId + "/export"} className="workspace-button">Export roster CSV</a>
      </>} />
    <Notice code={notice} />
    <div className="workspace-metrics">
      <div className="workspace-panel"><span>Confirmed seats</span><div><strong>{seats}{event.seat_limit === null ? "" : " / " + event.seat_limit}</strong></div></div>
      <div className="workspace-panel"><span>Waitlisted bookings</span><div><strong>{waitlist}</strong></div></div>
      <div className="workspace-panel"><span>Named attendees</span><div><strong>{attendees.length}</strong></div></div>
    </div>
    <Panel title="Registration types">
      <details><summary>Add a registration type</summary><OfferForm event={eventId} /></details>
      {offers.map((offer) => <details key={offer.id}>
        <summary>{offer.name} · {offer.reserved_units}{offer.unit_limit === null ? "" : " / " + offer.unit_limit} booked{offer.active ? "" : " · Retired"}</summary>
        <OfferForm event={eventId} offer={offer} />
      </details>)}
    </Panel>
    <Panel title="Registrations and check-in">
      {offers.some((offer) => offer.active) ? (
        <details><summary>Add a registration</summary><RegistrationForm event={eventId} offers={offers} affiliations={affiliations} /></details>
      ) : <p className="workspace-help">Add an active registration type to take bookings.</p>}
      {registrations.length > 0 && <form method="get" className="workspace-form workspace-filter">
        <label>Find a registrant or attendee<input name="q" defaultValue={search} maxLength={120} /></label>
        <button className="workspace-button workspace-secondary">Search roster</button>
        {search && <Link href={"/staff/registrations/" + eventId}>Clear search</Link>}
      </form>}
      {!visible.length && <Empty>{search ? "No registration matches that search." : "No registrations yet."}</Empty>}
      {visible.map((registration) => {
        const people = byRegistration.get(registration.id) ?? [];
        const allottedSeats = registration.units * registration.seats_per_unit;
        return <details key={registration.id} id={registration.id} open={booking === registration.id}>
          <summary>{registration.purchaser_name} · {registration.offer_name} · {registration.status}</summary>
          <RegistrationForm event={eventId} registration={registration} offers={offers} affiliations={affiliations} />
          <section className="workspace-subsection" aria-label="Attendees">
            <h3>Attendees ({people.length} / {allottedSeats})</h3>
            {people.map((attendee) => <details key={attendee.id}>
              <summary>{attendee.name}{attendee.checked_in_at ? " · Checked in" : ""}</summary>
              {registration.status === "cancelled" ? <p>{attendee.email}</p> :
                <AttendeeForm event={eventId} registration={registration} attendee={attendee} />}
            </details>)}
            {people.length < allottedSeats && registration.status !== "cancelled" &&
              <details><summary>Add an attendee</summary><AttendeeForm event={eventId} registration={registration} /></details>}
          </section>
        </details>;
      })}
    </Panel>
  </>;
}
