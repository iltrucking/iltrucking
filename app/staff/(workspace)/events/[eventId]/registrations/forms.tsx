import { randomUUID } from "node:crypto";
import { offerKinds, registrationStatuses } from "../../../../../../src/staff/fields";
import type { Affiliation, Attendee, Offer, Registration } from "../../../../../../src/staff/registrations";
import { RecordKey } from "../../../components";
import { saveAttendeeAction, saveOfferAction, saveRegistrationAction } from "../../../mutations";

function EventKey({ event }: { event: string }) {
  return <input type="hidden" name="event_id" value={event} />;
}

function RequestKey() {
  return <input type="hidden" name="request_id" value={randomUUID()} />;
}

export function OfferForm({
  event,
  offer,
  items,
  kind,
}: {
  event: string;
  kind?: string;
  offer?: Offer;
  items: { id: string; name: string; income_name: string }[];
}) {
  return (
    <form className="workspace-form" action={saveOfferAction}>
      <EventKey event={event} />
      <RecordKey record={offer} />
      <div className="workspace-grid">
        <label>
          Registration type name
          <input name="name" defaultValue={offer?.name} maxLength={150} required />
        </label>
        <label>
          Category
          <select name="kind" defaultValue={offer?.kind ?? kind ?? "attendee"}>
            {offerKinds.map((kind) => (
              <option key={kind} value={kind}>
                {kind[0].toUpperCase() + kind.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Seats included per unit
          <input
            name="seats_per_unit"
            type="number"
            min={0}
            max={100}
            defaultValue={offer?.seats_per_unit ?? (kind === "exhibitor" ? 0 : 1)}
            required
          />
        </label>
        <label>
          Units available
          <input
            name="unit_limit"
            type="number"
            min={1}
            max={100000}
            defaultValue={offer?.unit_limit ?? undefined}
            placeholder="Unlimited"
          />
        </label>
        <label>
          Price per unit (USD)
          <input
            name="price"
            inputMode="decimal"
            maxLength={12}
            defaultValue={offer?.price_cents == null ? "" : (offer.price_cents / 100).toFixed(2)}
          />
        </label>
      </div>
      <label>
        QuickBooks product / service and income account
        <select name="item_id" defaultValue={offer?.item_id ?? ""}>
          <option value="">Unmapped</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} → {item.income_name}
            </option>
          ))}
        </select>
        <span className="workspace-help">
          Use an existing sandbox item. Enter 0 for a free option. A blank price keeps the option off the public
          form. Live payment is disconnected.
        </span>
      </label>
      <label className="workspace-check">
        <input name="active" type="checkbox" defaultChecked={offer?.active ?? true} /> Available for new bookings
      </label>
      <div className="workspace-actions">
        <button className="workspace-button">{offer ? "Save registration type" : "Add registration type"}</button>
      </div>
    </form>
  );
}

export function RegistrationForm({
  event,
  registration,
  offers,
  affiliations,
}: {
  event: string;
  registration?: Registration;
  offers: Offer[];
  affiliations: Affiliation[];
}) {
  const selected = registration?.company_id
    ? registration.company_id + (registration.contact_id ? ":" + registration.contact_id : "")
    : "";
  const affiliateKey = (item: Affiliation) => item.company_id + (item.contact_id ? ":" + item.contact_id : "");
  const availableOffers = offers.filter((offer) => offer.active || offer.id === registration?.offer_id);
  return (
    <form className="workspace-form" action={saveRegistrationAction}>
      <EventKey event={event} />
      <RecordKey record={registration} />
      <RequestKey />
      <div className="workspace-grid">
        <label>
          Registration type
          <select name="offer_id" required defaultValue={registration?.offer_id ?? ""}>
            <option value="" disabled>
              Select a type
            </option>
            {availableOffers.map((offer) => (
              <option key={offer.id} value={offer.id}>
                {offer.name}
                {offer.active ? "" : " (retired)"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input name="units" type="number" min={1} max={100} defaultValue={registration?.units ?? 1} required />
        </label>
        <label>
          Status
          <select name="status" defaultValue={registration?.status ?? "confirmed"}>
            {registrationStatuses.map((status) => (
              <option key={status} value={status}>
                {status[0].toUpperCase() + status.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Company or contact
          <select name="affiliation" required defaultValue={selected}>
            <option value="">Choose a company or contact</option>
            {selected && !affiliations.some((item) => affiliateKey(item) === selected) && (
              <option value={selected}>
                {registration?.company_name || "Previous association"} · Inactive contact
              </option>
            )}
            {affiliations.map((item) => (
              <option key={affiliateKey(item)} value={affiliateKey(item)}>
                {item.company_name}
                {item.contact_name ? " · " + item.contact_name : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Registrant name
          <input name="purchaser_name" defaultValue={registration?.purchaser_name} maxLength={180} required />
        </label>
        <label>
          Registrant email
          <input
            name="purchaser_email"
            type="email"
            defaultValue={registration?.purchaser_email}
            maxLength={254}
          />
        </label>
      </div>
      <label>
        Internal notes
        <textarea name="notes" defaultValue={registration?.notes} maxLength={4000} rows={3} />
      </label>
      <div className="workspace-actions">
        <button className="workspace-button">{registration ? "Save registration" : "Add registration"}</button>
      </div>
    </form>
  );
}

export function AttendeeForm({
  event,
  registration,
  attendee,
}: {
  event: string;
  registration: Registration;
  attendee?: Attendee;
}) {
  const alreadyChecked = Boolean(attendee?.checked_in_at);
  return (
    <form className="workspace-form" action={saveAttendeeAction}>
      <EventKey event={event} />
      <input type="hidden" name="registration_id" value={registration.id} />
      <RecordKey record={attendee} />
      <RequestKey />
      <div className="workspace-grid">
        <label>
          Attendee name
          <input name="name" defaultValue={attendee?.name} maxLength={180} required />
        </label>
        <label>
          Attendee email
          <input name="email" type="email" defaultValue={attendee?.email} maxLength={254} />
        </label>
      </div>
      {registration.status === "confirmed" && (
        <label className="workspace-check">
          <input type="checkbox" name="checked_in" defaultChecked={alreadyChecked} /> Checked in
        </label>
      )}
      <div className="workspace-actions">
        <button className="workspace-button workspace-secondary">
          {attendee ? "Save attendee" : "Add attendee"}
        </button>
      </div>
    </form>
  );
}
