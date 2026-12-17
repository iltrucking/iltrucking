import { localDemo } from "../../../../../src/demo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, Ticket, Handshake, Store, Users, ChevronRight } from "lucide-react";
import { staffEvent } from "../../../../../src/events/storage";
import { isUuid } from "../../../../../src/staff/fields";
import { permits } from "../../../../../src/staff/access";
import { requireStaff } from "../../../../../src/staff/guard";
import { eventRoster } from "../../../../../src/staff/registrations";
import { usd } from "../../../../../src/staff/orders";
import { EventEditor } from "../editor";
import { EventHeader } from "../event-header";
import { Panel, Notice, Empty } from "../../components";

export default async function EventDetails({
  params,
  searchParams,
}: {
  params: Promise<{ eventId: string }>;
  searchParams: Promise<{ notice?: string; edit?: string }>;
}) {
  const canPrice = permits((await requireStaff()).role, "pricing");
  const [{ eventId }, { notice, edit }] = await Promise.all([params, searchParams]);
  if (!isUuid(eventId)) notFound();
  const event = await staffEvent(eventId);
  if (!event) notFound();
  if (edit === "1" || (notice && !["saved", "created"].includes(notice)))
    return (
      <>
        <EventHeader event={event} section="details" />
        <EventEditor event={event} notice={notice} />
      </>
    );
  const { offers, registrations, attendees } = await eventRoster(eventId, false);
  const active = registrations.filter((r) => r.status === "confirmed");
  const seats = active.reduce((s, r) => s + r.seats_per_unit * r.units, 0);
  const units = (kind: string) => active.filter((r) => r.kind === kind).reduce((s, r) => s + r.units, 0);
  const bookedIds = new Set(active.map((r) => r.id));
  const checked = attendees.filter((a) => a.checked_in_at && bookedIds.has(a.registration_id)).length;
  const booked = active.reduce((s, r) => s + r.units * (r.unit_price_cents ?? 0), 0);
  const href = "/staff/events/" + eventId + "/registrations";
  const wait = registrations.filter((r) => r.status === "waitlisted").length;
  const types = offers.filter((o) => o.active);
  const summary = [
    ["Confirmed seats", seats + (event.seat_limit ? " / " + event.seat_limit : ""), "", Ticket],
    ["Sponsors", units("sponsorship"), "?area=sponsors", Handshake],
    ["Exhibit booths", units("exhibitor"), "?area=booths", Store],
    ["Checked in", checked + " / " + seats, "", Users],
  ] as const;
  return (
    <>
      <EventHeader event={event} section="overview" />
      <Notice
        code={notice}
        messages={{ created: "Draft created. Add registration types and pricing before publishing." }}
      />
      <section className="event-summary" aria-label="Bookings">
        {summary.map(([name, value, url, Icon]) => (
          <Link href={href + url} key={name}>
            <Icon size={19} />
            <span>{name}</span>
            <strong>{value}</strong>
            <ChevronRight size={16} />
          </Link>
        ))}
      </section>
      <div className="event-columns">
        <Panel title="Registration setup">
          {event.external_registration_url ? (
            <p className="workspace-notice">
              Online registrations go to an external site. Only ITA records appear here.
            </p>
          ) : !types.length ? (
            <p className="workspace-help">
              Start by adding a ticket, a sponsorship or an exhibit booth. Set the quantity, seats and price for
              each type.
            </p>
          ) : localDemo() ? (
            <p className="workspace-help">Practice checkout simulates payments. No money changes hands.</p>
          ) : (
            <p className="workspace-help">
              {types.some((o) => o.price_cents === 0)
                ? event.status === "draft"
                  ? "Free options open when you publish."
                  : "Free options are available online."
                : "Add a free option to accept registrations here."}{" "}
              Paid checkout requires an external link until QuickBooks is connected.
            </p>
          )}
          {types.map((o) => (
            <Link className="roster-row" key={o.id} href={href + "?area=types&type=" + o.id}>
              <span className="pair">
                <strong>{o.name}</strong>
                {o.description && <small>{o.description}</small>}
              </span>
              <small>
                {o.price_cents == null ? "Price needed" : usd(o.price_cents)} · {o.reserved_units}
                {o.unit_limit ? " / " + o.unit_limit : ""} booked
                {o.unit_limit !== null &&
                  " · " + Math.max(0, o.unit_limit - o.reserved_units - o.held_units) + " available"}
              </small>
            </Link>
          ))}
          <div className="workspace-actions workspace-subsection">
            <Link href={href + "?area=types"} className="workspace-button">
              {!canPrice ? "View pricing & types" : types.length ? "Manage pricing & types" : "Add registration types"}
            </Link>
            <Link href={"/staff/events/" + event.id + "?edit=1"}>
              Edit {event.status === "draft" ? "& publish" : "event"}
            </Link>
          </div>
        </Panel>
        <Panel title="Recent bookings">
          {!active.length ? (
            <Empty>No confirmed bookings yet.</Empty>
          ) : (
            <>
              <p className="workspace-note">Booked value {usd(booked)} · Excludes payments and refunds</p>
              {active
                .slice(-5)
                .reverse()
                .map((r) => (
                  <Link
                    className="roster-row"
                    key={r.id}
                    href={r.order_id ? "/staff/orders/" + r.order_id : href + "?booking=" + r.id + "#" + r.id}
                  >
                    <strong>{r.company_name || r.purchaser_name}</strong>
                    <small>
                      {r.offer_name} × {r.units}
                    </small>
                  </Link>
                ))}
            </>
          )}
          <div className="workspace-actions workspace-subsection">
            <Link href={href}>
              View roster <ArrowUpRight size={15} />
            </Link>
            {!!wait && <Link href={href + "?status=waitlisted"}>{wait} waitlisted</Link>}
          </div>
        </Panel>
      </div>
    </>
  );
}
