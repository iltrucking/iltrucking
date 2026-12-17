import { permits } from "../../../../src/staff/access";
import { requireStaff } from "../../../../src/staff/guard";
import { TitleFields } from "./title-fields";
import Link from "next/link";
import type { StaffEvent } from "../../../../src/events/model";
import { saveEvent } from "../../actions";
import { Notice, RecordKey } from "../components";
import "./events.css";

const notices: Record<string, string> = {
  created: "Event saved as a draft.",
  saved: "Event saved.",
  invalid: "Check the event dates, URL, and required fields.",
  duplicate: "That URL slug is already in use.",
  conflict: "This event changed while you were editing. Review the latest version and try again.",
  unavailable: "The event could not be saved. Try again shortly.",
};

export async function EventEditor({ event, notice }: { event?: StaffEvent; notice?: string }) {
  const user = await requireStaff();
  return <>
    <Notice code={notice} messages={notices} />
    <form className="workspace-form event-editor" action={saveEvent}>
      <RecordKey record={event} />
      <fieldset className="workspace-panel event-editor-section">
        <legend className="workspace-sr">Event details</legend>
        <h2 aria-hidden="true">Event details</h2>
        <TitleFields title={event?.title} slug={event?.slug}/>
        <label>Description<textarea name="description" defaultValue={event?.description} maxLength={12000} rows={4} /></label>
        <label>Legacy event details URL<input name="legacy_event_url" type="url" defaultValue={event?.legacy_event_url ?? undefined} maxLength={2000} /></label>
      </fieldset>
      <fieldset className="workspace-panel event-editor-section">
        <legend className="workspace-sr">Schedule and location</legend>
        <h2 aria-hidden="true">Schedule and location</h2>
        <div className="workspace-grid event-editor-grid">
          <label>Start date<input name="start_date" type="date" defaultValue={event?.start_date} required /></label>
          <label>End date<input name="end_date" type="date" defaultValue={event?.end_date} /></label>
          <label>Start time (Central)<input name="start_time" type="time" defaultValue={event?.start_time ?? undefined} /></label>
          <label>End time (Central)<input name="end_time" type="time" defaultValue={event?.end_time ?? undefined} /></label>
          <label>Venue<input name="venue" defaultValue={event?.venue} maxLength={180} /></label>
          <label>City<input name="city" defaultValue={event?.city} maxLength={120} /></label>
        </div>
      </fieldset>
      <fieldset className="workspace-panel event-editor-section">
        <legend className="workspace-sr">Registration settings</legend>
        <h2 aria-hidden="true">Registration settings</h2>
        <div className="workspace-grid event-editor-grid">
          <label>Seat limit<input name="seat_limit" type="number" min={1} max={100000} defaultValue={event?.seat_limit ?? undefined} placeholder="Unlimited" /></label>
          {permits(user.role, "checkoutLink") ? <label>External registration URL
            <input name="external_registration_url" type="url" placeholder="https://" defaultValue={event?.external_registration_url ?? undefined}
              maxLength={2000} aria-describedby="registration-url-help" />
            <span className="workspace-help" id="registration-url-help">Leave blank for free ITA registration. Use a secure external link for paid registrations.</span>
          </label> : <p className="workspace-help">{event?.external_registration_url ? "External registration is enabled." : "Registration uses ITA."} A Financial Admin can change the checkout link.</p>}
        </div>
      </fieldset>
      <div className="workspace-actions event-editor-actions">
        {event?.status === "published" ? <>
          <button className="workspace-button" name="intent" value="publish">Save published event</button>
          <button className="workspace-button workspace-secondary" name="intent" value="draft">Return to draft</button>
        </> : <>
          <button className="workspace-button" name="intent" value="draft">Save draft</button>
          {event && <button className="workspace-button workspace-secondary" name="intent" value="publish">Publish event</button>}
        </>}
        <Link href={event?"/staff/events/"+event.id:"/staff/events"}>Cancel</Link>
      </div>
    </form>
  </>;
}
