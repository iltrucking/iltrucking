import Link from "next/link";
import { notFound } from "next/navigation";
import { localDemo } from "../../../../../../src/demo";
import { database } from "../../../../../../src/database";
import { staffEvent } from "../../../../../../src/events/storage";
import { isUuid } from "../../../../../../src/staff/fields";
import { requireStaff } from "../../../../../../src/staff/guard";
import { type Attendee, eventRoster } from "../../../../../../src/staff/registrations";
import { Empty, Notice, Panel } from "../../../components";
import { EventHeader } from "../../event-header";
import { AttendeeForm, OfferForm, RegistrationForm } from "./forms";

export default async function Roster({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ notice?: string; q?: string; booking?: string; page?: string; add?: string }> }) {
  await requireStaff();
  const [{ eventId }, { notice, q, booking, page, add }] = await Promise.all([params, searchParams]);
  if (!isUuid(eventId)) notFound();
  const [event, { offers, registrations, attendees, affiliations }] = await Promise.all([staffEvent(eventId), eventRoster(eventId, add === "1" || Boolean(booking && isUuid(booking)))]);
  if (!event) notFound();
  const items = await database().query("select id,name,income_name from public.ita_qbo_items where active order by name", []) as {id:string;name:string;income_name:string}[];
  const href = "/staff/events/" + eventId + "/registrations";
  const seats = registrations.reduce((total, row) => total + (row.status === "confirmed" ? row.units * row.seats_per_unit : 0), 0);
  const waitlist = registrations.filter((row) => row.status === "waitlisted").length;
  const byRegistration = new Map<string, Attendee[]>();
  for (const attendee of attendees) {
    const entries = byRegistration.get(attendee.registration_id);
    if (entries) entries.push(attendee);
    else byRegistration.set(attendee.registration_id, [attendee]);
  }
  const confirmedNames = registrations.reduce((total,r)=>total + (r.status === "confirmed" ? byRegistration.get(r.id)?.length ?? 0 : 0),0);
  const search = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const needle = search.toLowerCase();
  const filtered = needle ? registrations.filter((row) =>
    [row.purchaser_name, row.purchaser_email, row.company_name ?? "", row.status, ...(byRegistration.get(row.id) ?? []).map((attendee) => attendee.name)]
      .some((value) => value.toLowerCase().includes(needle)),
  ) : registrations;
  const pageSize = 25;
  const position = filtered.findIndex(r => r.id===booking);
  const lastPage = Math.max(1, Math.ceil(filtered.length/pageSize));
  const current = position >= 0 ? Math.floor(position/pageSize)+1 :
    /^\d{1,6}$/.test(page ?? "") ? Math.min(lastPage, Math.max(1,Number(page))) : 1;
  const visible = filtered.slice((current-1)*pageSize,current*pageSize);
  const link = href+"?q="+encodeURIComponent(search)+"&page="+current;
  return <>
    <EventHeader event={event} section="registrations" />
    <Notice code={notice} />
    <div className="workspace-metrics">
      <div className="workspace-panel"><span>Confirmed seats</span><div><strong>{seats}{event.seat_limit === null ? "" : " / " + event.seat_limit}</strong></div></div>
      <div className="workspace-panel"><span>Waitlisted bookings</span><div><strong>{waitlist}</strong></div></div>
      <div className="workspace-panel"><span>Named attendees</span><div><strong>{confirmedNames}</strong></div></div>
    </div>
    <Panel title="Registration types">
      {!localDemo() && !event.external_registration_url && <p className="workspace-notice">Only free options are available online. Use the event’s external registration link for paid sales until QuickBooks is connected.</p>}
      <details><summary>Add a registration type</summary><OfferForm items={items} event={eventId} /></details>
      {offers.map((offer) => <details key={offer.id}>
        <summary>{offer.name} · {offer.reserved_units}{offer.unit_limit === null ? "" : " / " + offer.unit_limit} booked{offer.active ? "" : " · Retired"}{offer.price_cents === null ? " · Price needed" : offer.price_cents>0 && !items.some(i=>i.id===offer.item_id) ? " · Item needed" : ""}</summary>
        <OfferForm items={items} event={eventId} offer={offer} />
      </details>)}
    </Panel>
    <span id="roster" />
    <Panel title="Registrations and check-in">
      {offers.some((offer) => offer.active) ? (
        add === "1" ? <details open><summary>Add a registration</summary><RegistrationForm event={eventId} offers={offers} affiliations={affiliations} /></details> :
          <p style={{marginBottom:"1rem"}}><Link className="workspace-button" href={link+"&add=1#roster"}>Add a registration</Link></p>
      ) : <p className="workspace-help">Add an active registration type to take bookings.</p>}
      {registrations.length > 0 && <form method="get" className="workspace-form workspace-filter">
        <label>Find a registrant or attendee<input name="q" defaultValue={search} maxLength={120} /></label>
        <button className="workspace-button workspace-secondary">Search roster</button>
        {search && <Link href={href}>Clear search</Link>}
      </form>}
      {!visible.length && <Empty>{search ? "No registration matches that search." : "No registrations yet."}</Empty>}
      {lastPage>1 && <nav className="workspace-actions" aria-label="Roster pages">
        {current>1 && <Link href={href+"?q="+encodeURIComponent(search)+"&page="+(current-1)+"#roster"}>Previous</Link>}
        <span>Page {current} of {lastPage} · {filtered.length} matches</span>
        {current<lastPage && <Link href={href+"?q="+encodeURIComponent(search)+"&page="+(current+1)+"#roster"}>Next</Link>}
      </nav>}
      {visible.map((registration) => {
        const people = byRegistration.get(registration.id) ?? [];
        const allottedSeats = registration.units * registration.seats_per_unit;
        const label = [registration.company_name,registration.purchaser_name,registration.offer_name,
          registration.status,registration.payment==="simulated" && "Practice"].filter(Boolean).join(" · ");
        if (booking !== registration.id) return <Link prefetch={false} className="roster-row" key={registration.id}
          href={link+"&booking="+registration.id+"#"+registration.id}>
          <strong>{label}</strong><small>{people.length} / {allottedSeats} named · {people.filter(p=>p.checked_in_at).length} checked in</small>
        </Link>;
        return <details key={registration.id} id={registration.id} open>
          <summary>{label}</summary>
          {registration.order_id ? <p><Link href={"/staff/orders/"+registration.order_id}>View complete order</Link> · {registration.purchaser_email}
            {!registration.company_id && registration.status!=="cancelled" && <> · <Link href={"/staff/review?order="+registration.order_id}>Review company</Link></>}
          </p> : <RegistrationForm event={eventId} registration={registration} offers={offers} affiliations={affiliations} />}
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
