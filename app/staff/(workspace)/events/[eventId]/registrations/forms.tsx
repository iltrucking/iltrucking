import { randomUUID } from "node:crypto";
import { registrationStatuses } from "../../../../../../src/staff/fields";
import type { Affiliation, Attendee, Offer, Registration } from "../../../../../../src/staff/registrations";
import { EditorActions } from "../../../editor";
import { RecordKey } from "../../../components";
import { saveAttendeeAction, saveRegistrationAction } from "../../../mutations";

function EventKey({ event }: { event: string }) {
  return <input type="hidden" name="event_id" value={event} />;
}

function RequestKey() {
  return <input type="hidden" name="request_id" value={randomUUID()} />;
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
                {!offer.active
                  ? " (retired)"
                  : offer.unit_limit === null
                    ? ""
                    : " · " +
                      Math.max(0, offer.unit_limit - offer.reserved_units - offer.held_units) +
                      " available"}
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
      <EditorActions>{attendee ? "Save attendee" : "Add attendee"}</EditorActions>
    </form>
  );
}
