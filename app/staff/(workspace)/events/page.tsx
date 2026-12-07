import Link from "next/link";
import { requireStaff } from "../../../../src/staff/guard";
import { eventDate, type StaffEvent } from "../../../../src/events/model";
import { staffEvents } from "../../../../src/events/storage";
import { saveEvent } from "../../actions";
import { Empty, Notice, PageHeader } from "../components";

export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  saved: "Event saved.",
  invalid: "Check the event dates, URL, and required fields.",
  duplicate: "That URL slug is already in use.",
  conflict: "This event changed while you were editing. Review the latest version and try again.",
  unavailable: "The event could not be saved. Try again shortly.",
};

function EventForm({ event }: { event?: StaffEvent }) {
  const registrationHelpId = "registration-url-help-" + (event?.id ?? "new");
  return (
    <form className="workspace-form" action={saveEvent}>
      {event && <>
        <input type="hidden" name="id" value={event.id} />
        <input type="hidden" name="revision" value={event.revision} />
      </>}
      <label>Title<input name="title" defaultValue={event?.title} maxLength={180} required /></label>
      <label>URL slug<input name="slug" defaultValue={event?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} placeholder="boxing-night-2027" required /></label>
      <label>Description<textarea name="description" defaultValue={event?.description} maxLength={12000} rows={4} /></label>
      <div className="workspace-grid">
        <label>Start date<input name="start_date" type="date" defaultValue={event?.start_date} required /></label>
        <label>End date<input name="end_date" type="date" defaultValue={event?.end_date} /></label>
        <label>Start time (Central)<input name="start_time" type="time" defaultValue={event?.start_time ?? undefined} /></label>
        <label>End time (Central)<input name="end_time" type="time" defaultValue={event?.end_time ?? undefined} /></label>
        <label>Venue<input name="venue" defaultValue={event?.venue} maxLength={180} /></label>
        <label>City<input name="city" defaultValue={event?.city} maxLength={120} /></label>
        <label>Seat limit<input name="seat_limit" type="number" min={1} max={100000} defaultValue={event?.seat_limit ?? undefined} placeholder="Unlimited" /></label>
      </div>
      <label>External registration URL
        <input name="external_registration_url" type="url" placeholder="https://"
          defaultValue={event?.external_registration_url ?? undefined} maxLength={2000} aria-describedby={registrationHelpId} />
      </label>
      <p className="workspace-help" id={registrationHelpId}>The public Register button opens this link. Leave it blank to use ITA registration.</p>
      <label>Legacy event details URL<input name="legacy_event_url" type="url" defaultValue={event?.legacy_event_url ?? undefined} maxLength={2000} /></label>
      <div className="workspace-actions">
        {event?.status === "published" ? (
          <>
            <button className="workspace-button" name="intent" value="publish">Save published event</button>
            <button className="workspace-button workspace-secondary" name="intent" value="draft">Return to draft</button>
          </>
        ) : (
          <>
            <button className="workspace-button" name="intent" value="draft">Save draft</button>
            {event && <button className="workspace-button workspace-secondary" name="intent" value="publish">Publish event</button>}
          </>
        )}
      </div>
    </form>
  );
}

export default async function StaffEvents({ searchParams }: { searchParams: Promise<{ notice?: string; event?: string; create?: string }> }) {
  await requireStaff();
  const [{ notice, event: selected, create }, events] = await Promise.all([searchParams, staffEvents()]);
  return <>
    <PageHeader title="Events" description="Schedule events, set the seat limit, and publish to the website."
      actions={<Link className="workspace-button workspace-secondary" href="/events">Public calendar</Link>} />
    <Notice code={notice} messages={notices} />
    <details open={create === "1"}><summary>Create an event</summary><EventForm /></details>
    {!events.length && <Empty>No events yet.</Empty>}
    {events.map((event) => <details key={event.id} open={selected === event.id}>
      <summary>{event.title} · {event.status === "draft" ? "Draft" : "Published"}</summary>
      <div className="workspace-counts">
        <span>{eventDate(event)}</span>
        <Link href={"/staff/registrations/" + event.id}>Registration types and roster</Link>
      </div>
      <EventForm event={event} />
    </details>)}
  </>;
}
