"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, List, Map as MapIcon, Store } from "lucide-react";
import { boothLabel } from "../../../../../../src/staff/booths";
import { boothAction } from "../../../mutations";

export type Space = { id: string; position: number; registration_id: string | null };
type Booking = {
  id: string;
  units: number;
  company_name: string | null;
  order_id: string | null;
  company_id: string | null;
  purchaser_name: string;
  purchaser_email: string;
  unit_price_cents: number | null;
};
type Zone = { id: string; name: string; unit_limit: number; active: boolean };

export function BoothMap({
  offer,
  eventId,
  spaces,
  bookings,
  initial,
}: {
  offer: Zone;
  eventId: string;
  spaces: Space[];
  bookings: Booking[];
  initial: number;
}) {
  const [slot, pick] = useState(
    Number.isInteger(initial) && initial > 0 && initial <= offer.unit_limit ? initial : (spaces[0]?.position ?? 1),
  );
  const [list, setList] = useState(false);
  const first = 1 + Math.floor((slot - 1) / 40) * 40;
  const end = Math.min(offer.unit_limit, first + 39);
  const show = (n: number) => {
    pick(n);
    if (window.matchMedia("(max-width: 1170px)").matches)
      requestAnimationFrame(() => document.querySelector("#inspection")?.scrollIntoView({ block: "nearest" }));
  };
  const byPosition = new Map(spaces.map((s) => [s.position, s]));
  const byBooking = new Map(bookings.map((b) => [b.id, b]));
  const assigned = new Map<string, number>();
  for (const s of spaces)
    if (s.registration_id) assigned.set(s.registration_id, (assigned.get(s.registration_id) ?? 0) + 1);
  const held = spaces.filter((s) => !s.registration_id).length;
  const sold = bookings.reduce((total, b) => total + b.units, 0);
  const unassigned = bookings.filter((b) => b.units > (assigned.get(b.id) ?? 0));
  const available = offer.unit_limit - held - sold;
  const state = (position: number) =>
    !byPosition.has(position) ? "Available" : byPosition.get(position)?.registration_id ? "Booked" : "Held";
  const space = byPosition.get(slot),
    booking = byBooking.get(space?.registration_id ?? "");
  const href = "/staff/events/" + eventId + "/registrations";
  const keys = (
    <>
      <input type="hidden" name="event_id" value={eventId} />
      <input type="hidden" name="offer_id" value={offer.id} />
      <input type="hidden" name="position" value={slot} />
      <input type="hidden" name="expected" value={space?.id ?? ""} />
    </>
  );
  return (
    <div className="exhibits">
      <section className="panel map-card">
        <div className="map-head row">
          <div>
            <h2>{offer.name}</h2>
            <p>
              {sold} of {offer.unit_limit} booked · {Math.max(available, 0)} left to sell
            </p>
          </div>
          <div className="seg">
            <button className={list ? "" : "on"} aria-pressed={!list} onClick={() => setList(false)}>
              <MapIcon size={15} />
              Map
            </button>
            <button className={list ? "on" : ""} aria-pressed={list} onClick={() => setList(true)}>
              <List size={16} />
              List
            </button>
          </div>
        </div>
        {sold > spaces.length - held && (
          <div className="unassigned">
            <strong>{sold - spaces.length + held} booked, awaiting placement.</strong> Choose an open or held space
            and assign an exhibitor.
          </div>
        )}
        {offer.unit_limit > 40 && (
          <div className="row booth-pages">
            <button disabled={first <= 1} onClick={() => pick(first - 40)}>
              <ChevronLeft size={15} />
              Previous
            </button>
            <span>
              {boothLabel(first)} – {boothLabel(end)}
            </span>
            <button disabled={end >= offer.unit_limit} onClick={() => pick(end + 1)}>
              Next <ChevronRight size={15} />
            </button>
          </div>
        )}
        <div className={list ? "map-list" : "map-bg"}>
          <div className={list ? "" : "hall"}>
            {!list && <div className="stage">Front of hall</div>}
            <div className={list ? "" : "stands"}>
              {Array.from({ length: end - first + 1 }, (_, i) => {
                const n = i + first,
                  status = state(n),
                  entry = byBooking.get(byPosition.get(n)?.registration_id ?? "");
                const name =
                  entry?.company_name ||
                  entry?.purchaser_name ||
                  (status === "Held" ? "Staff hold" : "Open space");
                const label = boothLabel(n);
                return (
                  <button
                    key={n}
                    aria-label={label + " · " + status + " · " + name}
                    aria-pressed={n === slot}
                    className={(list ? "booth-list " : "stand ") + status + (n === slot ? " selected" : "")}
                    title={name}
                    style={
                      list
                        ? undefined
                        : {
                            gridColumn: (i % 10) + 1 + (i % 10 >= 5 ? 1 : 0),
                            gridRow: Math.floor(i / 10) + 1 + (i >= 20 ? 1 : 0),
                          }
                    }
                    onClick={() => show(n)}
                  >
                    {list ? (
                      <>
                        <b>{label}</b>
                        <span>{name}</span>
                        <span className={"tag " + (entry ? "teal" : status === "Held" ? "amber" : "blue")}>
                          {status === "Booked" ? "Assigned" : status === "Available" ? "Open" : "Held"}
                        </span>
                      </>
                    ) : (
                      label
                    )}
                  </button>
                );
              })}
              {!list && end - first >= 20 && (
                <div className="aisle" style={{ gridRow: 3 }}>
                  <i />
                  Main aisle
                  <i />
                </div>
              )}
            </div>
            {!list && <div className="door">Back of hall</div>}
          </div>
        </div>
        <div className="floor-key">
          <span className="Booked">
            <i />
            Assigned <b>{spaces.length - held}</b>
          </span>
          <span className="Held">
            <i />
            Held <b>{held}</b>
          </span>
          <span className="Available">
            <i />
            Open <b>{offer.unit_limit - spaces.length}</b>
          </span>
        </div>
        <p className="event-hint">
          Space numbers apply to this registration type. The grid shows assignments only.
        </p>
      </section>
      <section id="inspection" className="panel inspector" key={slot} aria-live="polite">
        <header className="row">
          <h2>Booth {boothLabel(slot)}</h2>
          <span className={"tag " + (booking ? "teal" : space ? "amber" : "blue")}>
            {booking ? "Assigned" : space ? "Held" : "Open"}
          </span>
        </header>
        <p className="stand-sub">{offer.name}</p>
        {booking ? (
          <>
            <Link
              className="exhibitor"
              href={
                booking.company_id
                  ? "/staff/crm/" + booking.company_id
                  : booking.order_id
                    ? "/staff/review?order=" + booking.order_id
                    : href + "?booking=" + booking.id
              }
            >
              <span className="stamp">
                <Store size={18} />
              </span>
              <span className="pair">
                <strong>{booking.company_name || booking.purchaser_name}</strong>
                <small>{booking.company_id ? "View company" : "Review company"}</small>
              </span>
              <ChevronRight size={16} />
            </Link>
            <div className="b-contact">
              <span>Purchaser</span>
              <strong>{booking.purchaser_name}</strong>
              <p>{booking.purchaser_email}</p>
            </div>
            <div className="order-lines">
              <div className="row">
                Booth fee{" "}
                <b>
                  {booking.unit_price_cents == null
                    ? "Not priced"
                    : (booking.unit_price_cents / 100).toLocaleString("en-US", {
                        style: "currency",
                        currency: "USD",
                      })}
                </b>
              </div>
              <div className="row">
                Assigned{" "}
                <b>
                  {assigned.get(booking.id)} / {booking.units}
                </b>
              </div>
            </div>
            <div className="inspect-actions">
              <Link
                className="workspace-button"
                href={
                  booking.order_id
                    ? "/staff/orders/" + booking.order_id
                    : href + "?booking=" + booking.id + "#" + booking.id
                }
              >
                View {booking.order_id ? "order" : "registration"} <ArrowUpRight size={15} />
              </Link>
            </div>
          </>
        ) : (
          <>
            {unassigned.length > 0 ? (
              <form className="workspace-form" action={boothAction}>
                {keys}
                <label>
                  Confirmed exhibitor
                  <select name="booking" required defaultValue="">
                    <option disabled value="">
                      Choose exhibitor
                    </option>
                    {unassigned.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.company_name || b.purchaser_name} · {b.units - (assigned.get(b.id) ?? 0)} left ·{" "}
                        {b.id.slice(0, 6)}
                      </option>
                    ))}
                  </select>
                </label>
                <button className="workspace-button" name="intent" value="assign">
                  {space ? "Replace hold & assign" : "Assign space"}
                </button>
              </form>
            ) : (
              <p className="info-block">No confirmed exhibitors are waiting for a space.</p>
            )}
            {!space && offer.active && available > 0 && (
              <form action={boothAction} className="workspace-form">
                {keys}
                <p className="workspace-help">A hold removes one booth from sale until staff release it.</p>
                <button className="workspace-button workspace-secondary" name="intent" value="hold">
                  Hold this space
                </button>
              </form>
            )}
          </>
        )}
        {space && (
          <form action={boothAction} className="workspace-form">
            {keys}
            <button className="workspace-button workspace-secondary" name="intent" value="release">
              {booking ? "Remove assignment" : "Release hold"}
            </button>
            {booking && <small className="workspace-help">Removing the assignment keeps the booking.</small>}
          </form>
        )}
      </section>
    </div>
  );
}
