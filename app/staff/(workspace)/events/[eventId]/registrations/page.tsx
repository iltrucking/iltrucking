import { ChevronRight, Users, Ticket, Clock3 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Booths, Sponsors, Types } from "./sections";
import { quickCheckIn } from "../../../mutations";
import { staffEvent } from "../../../../../../src/events/storage";
import { isUuid, registrationStatuses } from "../../../../../../src/staff/fields";
import { requireStaff } from "../../../../../../src/staff/guard";
import { type Attendee, eventRoster } from "../../../../../../src/staff/registrations";
import { Empty, Notice, Panel } from "../../../components";
import { EventHeader } from "../../event-header";
import { AttendeeForm, RegistrationForm } from "./forms";

export default async function Roster({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{
    notice?: string;
    q?: string;
    booking?: string;
    page?: string;
    add?: string;
    status?: string;
    area?: string;
    type?: string;
    kind?: string;
    slot?: string;
  }>;
}) {
  await requireStaff();
  const [{ eventId }, { notice, q, booking, page, add, status, area, type, kind, slot }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!isUuid(eventId)) notFound();
  const [event, { offers, registrations, attendees, affiliations }] = await Promise.all([
    staffEvent(eventId),
    eventRoster(eventId, add === "1" || Boolean(booking && isUuid(booking))),
  ]);
  if (!event) notFound();
  if (area === "types" || area === "sponsors" || area === "booths") {
    const data = { eventId, offers, registrations };
    return (
      <>
        <EventHeader event={event} section={area} />
        <Notice code={notice} />
        {area === "types" ? (
          <Types
            eventId={eventId}
            offers={offers}
            type={type}
            kind={kind}
            external={!!event.external_registration_url}
          />
        ) : area === "sponsors" ? (
          <Sponsors {...data} />
        ) : (
          <Booths {...data} type={type} slot={slot} />
        )}
      </>
    );
  }
  const href = "/staff/events/" + eventId + "/registrations";
  const seats = registrations.reduce(
    (total, row) => total + (row.status === "confirmed" ? row.units * row.seats_per_unit : 0),
    0,
  );
  const waitlist = registrations.filter((row) => row.status === "waitlisted").length;
  const byRegistration = new Map<string, Attendee[]>();
  for (const attendee of attendees) {
    const entries = byRegistration.get(attendee.registration_id);
    if (entries) entries.push(attendee);
    else byRegistration.set(attendee.registration_id, [attendee]);
  }
  const confirmed = new Set(registrations.filter((r) => r.status === "confirmed").map((r) => r.id));
  const checked = attendees.filter((a) => a.checked_in_at && confirmed.has(a.registration_id)).length;
  const search = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const needle = search.toLowerCase();
  const selected = registrationStatuses.find((s) => s === status) ?? "";
  const filtered = registrations.filter(
    (row) =>
      (!selected || row.status === selected) &&
      (!needle ||
        [
          row.purchaser_name,
          row.purchaser_email,
          row.company_name ?? "",
          row.offer_name,
          ...(byRegistration.get(row.id) ?? []).flatMap((a) => [a.name, a.email]),
        ].some((value) => value?.toLowerCase().includes(needle))),
  );
  const pageSize = 25;
  const position = filtered.findIndex((r) => r.id === booking);
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current =
    position >= 0
      ? Math.floor(position / pageSize) + 1
      : /^\d{1,6}$/.test(page ?? "")
        ? Math.min(lastPage, Math.max(1, Number(page)))
        : 1;
  const visible = filtered.slice((current - 1) * pageSize, current * pageSize);
  const pageUrl = (n: number) =>
    href + "?" + new URLSearchParams({ q: search, status: selected, page: String(n) });
  const link = pageUrl(current);
  return (
    <>
      <EventHeader event={event} section="registrations" />
      <Notice code={notice} />
      <div className="roster-stats">
        <span>
          <Ticket size={17} /> Confirmed seats{" "}
          <b>
            {seats}
            {event.seat_limit ? " / " + event.seat_limit : ""}
          </b>
        </span>
        <span>
          <Users size={17} /> Checked in{" "}
          <b>
            {checked} / {seats}
          </b>
        </span>
        <Link href={href + "?status=waitlisted#roster"}>
          <Clock3 size={17} /> Waitlisted <b>{waitlist}</b>
        </Link>
      </div>
      <span id="roster" />
      <Panel>
        <div className="section-heading-staff">
          <h2>Registrations and check-in</h2>
          <a href={href + "/export"} className="workspace-button workspace-secondary">
            Export roster CSV
          </a>
        </div>
        {offers.some((offer) => offer.active) ? (
          add === "1" ? (
            <details open>
              <summary>Add a registration</summary>
              {affiliations.length ? (
                <RegistrationForm event={eventId} offers={offers} affiliations={affiliations} />
              ) : (
                <p>
                  <Link href="/staff/crm?create=1">Add a company</Link> before creating a staff registration.
                </p>
              )}
            </details>
          ) : null
        ) : (
          <p className="workspace-help">
            <Link href={href + "?area=types"}>Add a registration type</Link> to take bookings.
          </p>
        )}
        {registrations.length > 0 && (
          <form key={selected + ":" + search} method="get" className="workspace-form workspace-filter">
            <label>
              Find a registrant or attendee
              <input
                name="q"
                placeholder="Company, name, email or registration type"
                defaultValue={search}
                maxLength={120}
              />
            </label>
            <label>
              Status
              <select name="status" defaultValue={selected}>
                <option value="">All statuses</option>
                {registrationStatuses.map((value) => (
                  <option key={value} value={value}>
                    {value[0].toUpperCase() + value.slice(1)}
                  </option>
                ))}
              </select>
            </label>
            <button className="workspace-button">Search roster</button>
            {(search || selected) && <Link href={href}>Clear filters</Link>}
          </form>
        )}
        {!visible.length && (
          <Empty>{search || selected ? "No registrations match these filters." : "No registrations yet."}</Empty>
        )}
        {lastPage > 1 && (
          <nav className="workspace-actions" aria-label="Roster pages">
            {current > 1 && <Link href={pageUrl(current - 1) + "#roster"}>Previous</Link>}
            <span>
              Page {current} of {lastPage} · {filtered.length} matches
            </span>
            {current < lastPage && <Link href={pageUrl(current + 1) + "#roster"}>Next</Link>}
          </nav>
        )}
        {!!visible.length && (
          <div className="roster-labels" aria-hidden="true">
            <span>Company / buyer</span>
            <span>Registration</span>
            <span>Status</span>
            <span>Check-in</span>
          </div>
        )}
        {visible.map((registration) => {
          const people = byRegistration.get(registration.id) ?? [];
          const allottedSeats = registration.units * registration.seats_per_unit;
          const label = [
            registration.company_name,
            registration.purchaser_name,
            registration.offer_name,
            registration.status,
            registration.payment === "simulated" && "Practice",
          ]
            .filter(Boolean)
            .join(" · ");
          if (booking !== registration.id)
            return (
              <div key={registration.id} id={registration.id} className="quick-row">
                <Link
                  prefetch={false}
                  className="roster-row"
                  href={link + "&booking=" + registration.id + "#" + registration.id}
                >
                  <span className="pair">
                    <strong>{registration.company_name || registration.purchaser_name}</strong>
                    <small>
                      {registration.company_name ? registration.purchaser_name : registration.purchaser_email}
                    </small>
                  </span>
                  <span className="roster-type">
                    {registration.offer_name} × {registration.units}
                  </span>
                  <span
                    className={
                      "tag workspace-status " +
                      (registration.status === "confirmed"
                        ? "teal"
                        : registration.status === "waitlisted"
                          ? "amber"
                          : "")
                    }
                  >
                    {registration.status}
                  </span>
                  <span className="pair">
                    {registration.status === "confirmed" && allottedSeats ? (
                      <>
                        <strong>
                          {people.filter((p) => p.checked_in_at).length} / {allottedSeats} <span>checked in</span>
                        </strong>
                        <small>{people.length} named</small>
                      </>
                    ) : (
                      <small>{allottedSeats ? allottedSeats + " seats" : "No seats"}</small>
                    )}
                  </span>
                  <ChevronRight size={17} aria-hidden="true" />
                </Link>
                {registration.status === "confirmed" &&
                  people.map((a) => (
                    <form action={quickCheckIn} key={a.id}>
                      <input type="hidden" name="event_id" value={eventId} />
                      <input type="hidden" name="registration_id" value={registration.id} />
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="revision" value={a.revision} />
                      <input type="hidden" name="q" value={search} />
                      <input type="hidden" name="page" value={current} />
                      <input type="hidden" name="status" value={selected} />
                      <span>{a.name}</span>
                      <button
                        className={"workspace-button" + (a.checked_in_at ? " workspace-secondary" : "")}
                        name="intent"
                        value={a.checked_in_at ? "undo" : "check"}
                      >
                        {a.checked_in_at ? "Undo check-in" : "Check in"}
                      </button>
                    </form>
                  ))}
              </div>
            );
          return (
            <details key={registration.id} id={registration.id} open>
              <summary>{label}</summary>
              <p className="workspace-subsection">
                <Link href={link + "#" + registration.id}>Back to roster</Link>
              </p>
              {registration.order_id ? (
                <p>
                  <Link href={"/staff/orders/" + registration.order_id}>View complete order</Link> ·{" "}
                  {registration.purchaser_email}
                  {!registration.company_id && registration.status !== "cancelled" && (
                    <>
                      {" "}
                      · <Link href={"/staff/review?order=" + registration.order_id}>Review company</Link>
                    </>
                  )}
                </p>
              ) : (
                <RegistrationForm
                  event={eventId}
                  registration={registration}
                  offers={offers}
                  affiliations={affiliations}
                />
              )}
              <section className="workspace-subsection" aria-label="Attendees">
                <h3>
                  Attendees ({people.length} / {allottedSeats})
                </h3>
                {people.map((attendee) => (
                  <details key={attendee.id}>
                    <summary>
                      {attendee.name}
                      {attendee.checked_in_at ? " · Checked in" : ""}
                    </summary>
                    {registration.status === "cancelled" ? (
                      <p>{attendee.email}</p>
                    ) : (
                      <AttendeeForm event={eventId} registration={registration} attendee={attendee} />
                    )}
                  </details>
                ))}
                {people.length < allottedSeats && registration.status !== "cancelled" && (
                  <details>
                    <summary>Add an attendee</summary>
                    <AttendeeForm event={eventId} registration={registration} />
                  </details>
                )}
              </section>
            </details>
          );
        })}
      </Panel>
    </>
  );
}
