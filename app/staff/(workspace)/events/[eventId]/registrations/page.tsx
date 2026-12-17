import { ChevronRight, Users, Ticket, Clock3 } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Booths, Products } from "./sections";
import { quickCheckIn } from "../../../mutations";
import { staffEvent } from "../../../../../../src/events/storage";
import { isUuid, registrationStatuses } from "../../../../../../src/staff/fields";
import { permits } from "../../../../../../src/staff/access";
import { requireStaff } from "../../../../../../src/staff/guard";
import { type Attendee, eventRoster } from "../../../../../../src/staff/registrations";
import { Back, Empty, Notice, Panel } from "../../../components";
import { Editor } from "../../../editor";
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
  const user = await requireStaff();
  const [{ eventId }, { notice, q, booking, page, add, status, area, type, kind, slot }] = await Promise.all([
    params,
    searchParams,
  ]);
  if (!isUuid(eventId)) notFound();
  const [event, { offers, registrations, attendees, affiliations }] = await Promise.all([
    staffEvent(eventId),
    eventRoster(eventId, add === "1" || Boolean(booking && isUuid(booking)), permits(user.role, "accounting")),
  ]);
  if (!event) notFound();
  if (area === "types" || area === "sponsors" || area === "booths") {
    const data = { eventId, offers, registrations };
    return (
      <>
        <EventHeader event={event} section={area} />
        <Notice code={notice} />
        {area !== "booths" ? (
          <Products
            {...data}
            sponsors={area === "sponsors"}
            type={type}
            kind={kind}
            external={!!event.external_registration_url}
          />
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
  const record = registrations.find((r) => r.id === booking);
  if (record || add === "1") {
    const people = record ? (byRegistration.get(record.id) ?? []) : [];
    const seats = record ? record.units * record.seats_per_unit : 0;
    const canEdit = record?.status !== "cancelled";
    const sponsor = record?.kind === "sponsorship";
    return (
      <>
        <EventHeader event={event} section="registrations" />
        <Notice code={notice} />
        <Back href={link + (record ? "#" + record.id : "#roster")}>Back to roster</Back>
        <Panel>
          <div className="record-heading" id={record?.id ?? "roster"}>
            <div>
              <h2>{record ? record.company_name || record.purchaser_name : "Add a registration"}</h2>
              {record && (
                <p>
                  {record.purchaser_name} · {record.offer_name} × {record.units}
                  {record.payment === "simulated" ? " · Practice" : ""}
                </p>
              )}
            </div>
            {record && (
              <span className={"tag workspace-status " + (record.status === "confirmed" ? "teal" : "")}>
                {record.status}
              </span>
            )}
          </div>
          <div className="workspace-subsection">
            {record?.order_id ? (
              <div className="workspace-actions">
                <Link href={"/staff/orders/" + record.order_id}>View complete order</Link>
                {record.purchaser_email}
                {!record.company_id && canEdit && (
                  <Link href={"/staff/review?order=" + record.order_id}>Review company</Link>
                )}
              </div>
            ) : !record && !offers.some((o) => o.active) ? (
              <p className="workspace-help">
                <Link href={href + "?area=types"}>Add a registration type</Link> to take bookings.
              </p>
            ) : !record && !affiliations.length ? (
              <p>
                <Link href="/staff/crm?create=1">Add a company</Link> before creating a staff registration.
              </p>
            ) : (
              <RegistrationForm
                key={record?.id ?? "new"}
                event={eventId}
                registration={record}
                offers={offers}
                affiliations={affiliations}
              />
            )}
            {sponsor && (
              <p className="workspace-subsection">
                <Link href={href + "?area=sponsors"}>View sponsorships</Link>
              </p>
            )}
          </div>
        </Panel>
        {record && (
          <Panel>
            <div className="record-heading">
              <div>
                <h2>Attendees</h2>
                <p>
                  {people.length} of {seats} seats named
                </p>
              </div>
              {people.length < seats && canEdit && (
                <Editor title="Add attendee" action="add" subtitle={record.offer_name}>
                  <AttendeeForm event={eventId} registration={record} />
                </Editor>
              )}
            </div>
            {people.map((attendee) => (
              <div key={attendee.id} className="record-line">
                <div>
                  <strong>{attendee.name}</strong>
                  {attendee.checked_in_at && <span className="tag teal">Checked in</span>}
                  {attendee.email && <p>{attendee.email}</p>}
                </div>
                {canEdit && (
                  <Editor title="Edit attendee" trigger="Edit" subtitle={attendee.name}>
                    <AttendeeForm event={eventId} registration={record} attendee={attendee} />
                  </Editor>
                )}
              </div>
            ))}
          </Panel>
        )}
      </>
    );
  }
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
        {!offers.some((o) => o.active) && (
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
        })}
      </Panel>
    </>
  );
}
