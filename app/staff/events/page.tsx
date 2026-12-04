import Link from "next/link";
import { redirect } from "next/navigation";
import { staffUser } from "../../../src/events/auth";
import { eventDate, type StaffEvent } from "../../../src/events/model";
import { databaseConfigured, staffEvents } from "../../../src/events/storage";
import { saveEvent, signOut } from "../actions";

export const dynamic = "force-dynamic";

const notices: Record<string, string> = {
  saved: "Event saved.",
  invalid: "Check the event dates, URL, and required fields.",
  duplicate: "That URL slug is already in use.",
  conflict: "This event changed while you were editing. Review the latest version and try again.",
  unavailable: "The event could not be saved. Try again shortly.",
};

function EventForm({ event }: { event?: StaffEvent }) {
  return (
    <form className="event-form" action={saveEvent}>
      {event && <>
        <input type="hidden" name="id" value={event.id} />
        <input type="hidden" name="revision" value={event.revision} />
      </>}
      <label>Title<input name="title" defaultValue={event?.title} maxLength={180} required /></label>
      <label>URL slug<input name="slug" defaultValue={event?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} placeholder="boxing-night-2027" required /></label>
      <label>Description<textarea name="description" defaultValue={event?.description} maxLength={12000} rows={4} /></label>
      <div className="event-grid-form">
        <label>Start date<input name="start_date" type="date" defaultValue={event?.start_date} required /></label>
        <label>End date<input name="end_date" type="date" defaultValue={event?.end_date} /></label>
        <label>Start time (Central)<input name="start_time" type="time" defaultValue={event?.start_time ?? undefined} /></label>
        <label>End time (Central)<input name="end_time" type="time" defaultValue={event?.end_time ?? undefined} /></label>
        <label>Venue<input name="venue" defaultValue={event?.venue} maxLength={180} /></label>
        <label>City<input name="city" defaultValue={event?.city} maxLength={120} /></label>
      </div>
      <label>Event or registration link<input name="legacy_event_url" type="url" defaultValue={event?.legacy_event_url ?? undefined} maxLength={2000} /></label>
      <div className="event-actions">
        {event?.status === "published" ? (
          <>
            <button className="event-button" name="intent" value="publish">Save published event</button>
            <button className="event-button" name="intent" value="draft">Return to draft</button>
          </>
        ) : (
          <>
            <button className="event-button" name="intent" value="draft">Save draft</button>
            {event && <button className="event-button" name="intent" value="publish">Publish event</button>}
          </>
        )}
      </div>
    </form>
  );
}

export default async function StaffEvents({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!await staffUser()) redirect("/staff?notice=verify");
  const { notice } = await searchParams;
  const events = await staffEvents().catch(() => null);
  return (
    <main className="event-shell">
      <div className="event-actions">
        <Link href="/events">Public calendar</Link>
        <form action={signOut}><button className="event-button">Sign out</button></form>
      </div>
      <h1>Manage events</h1>
      {notice && notices[notice] && <p role="status">{notices[notice]}</p>}
      {databaseConfigured() && events ? <>
        <details><summary>Create an event</summary><EventForm /></details>
        {events.map((event) => (
          <details key={event.id}>
            <summary>{event.title} · {event.status === "draft" ? "Draft" : "Published"}</summary>
            <p>{eventDate(event)}</p>
            <EventForm event={event} />
          </details>
        ))}
      </> : <p>The event database is temporarily unavailable.</p>}
    </main>
  );
}
