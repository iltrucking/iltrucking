import Link from "next/link";
import { redirect } from "next/navigation";
import { eventDate } from "../../../../src/events/model";
import { staffEventSummaries } from "../../../../src/events/storage";
import { isUuid } from "../../../../src/staff/fields";
import { requireStaff } from "../../../../src/staff/guard";
import { Empty, Notice, PageHeader } from "../components";
import { EventStatus } from "./event-header";
import "./events.css";

const views = {
  all: "All events",
  upcoming: "Upcoming",
  draft: "Drafts",
  published: "Published",
  past: "Past",
  waitlist: "With waitlist",
  setup: "Needs setup",
};

type EventSearch = {
  q?: string;
  view?: string;
  notice?: string;
  event?: string;
  create?: string;
  register?: string;
};

function dashboardHref(view: keyof typeof views, register?: string) {
  const params = new URLSearchParams();
  if (view !== "all") params.set("view", view);
  if (register === "1") params.set("register", "1");
  return "/staff/events" + (params.size ? "?" + params : "");
}

export default async function StaffEvents({ searchParams }: { searchParams: Promise<EventSearch> }) {
  await requireStaff();
  const { q, view: requested, notice, event, create, register } = await searchParams;
  if (event && isUuid(event)) redirect("/staff/events/" + event);
  if (create === "1") redirect("/staff/events/new");
  const view =
    typeof requested === "string" && Object.hasOwn(views, requested) ? (requested as keyof typeof views) : "all";
  const query = typeof q === "string" ? q.trim().slice(0, 120) : "";
  const needle = query.toLowerCase();
  const events = await staffEventSummaries();
  const upcoming = events.filter((entry) => entry.upcoming);
  const past = events.filter((entry) => !entry.upcoming).reverse();
  const ordered = [...upcoming, ...past];
  const drafts = ordered.filter((entry) => entry.status === "draft");
  const filters = {
    all: ordered,
    upcoming,
    draft: drafts,
    published: ordered.filter((entry) => entry.status === "published"),
    past,
    setup: upcoming.filter((entry) => entry.needs_setup),
    waitlist: ordered.filter((entry) => entry.waitlist_count > 0),
  };
  const matches = filters[view].filter((entry) =>
    [entry.title, entry.venue, entry.city].some((value) => value.toLowerCase().includes(needle)),
  );
  const upcomingRegistrations = upcoming.reduce((total, entry) => total + entry.registration_count, 0);

  return (
    <>
      <PageHeader
        title="Events"
        description="Manage your event calendar and registrations."
        actions={
          <>
            <Link className="workspace-button workspace-secondary" href="/events">
              Public calendar
            </Link>
            <Link className="workspace-button event-add" href="/staff/events/new">
              <span aria-hidden="true">+</span> Add Event
            </Link>
          </>
        }
      />
      <Notice code={notice} />
      {register === "1" && <p className="workspace-notice">Choose the event below to add a registration.</p>}
      <section className="workspace-metrics events-overview" aria-label="Events summary">
        <Link className="workspace-metric" href={dashboardHref("upcoming", register)}>
          <span>Upcoming events</span>
          <strong>{upcoming.length}</strong>
        </Link>
        <Link className="workspace-metric" href={dashboardHref("draft", register)}>
          <span>Draft events</span>
          <strong>{drafts.length}</strong>
        </Link>
        <div className="events-overview-metric">
          <span>Confirmed bookings</span>
          <strong>{upcomingRegistrations}</strong>
        </div>
      </section>
      <section className="events-list" aria-labelledby="events-list-title">
        <header className="events-list-header">
          <div className="events-list-heading">
            <h2 id="events-list-title">Event list</h2>
            <span>
              {matches.length} {matches.length === 1 ? "event" : "events"}
            </span>
          </div>
          <form
            method="get"
            action="/staff/events"
            className="workspace-form events-filter"
            key={view + ":" + query}
          >
            {register === "1" && <input type="hidden" name="register" value="1" />}
            <label>
              <span className="workspace-sr">Search events</span>
              <input name="q" type="search" defaultValue={query} maxLength={120} placeholder="Search events" />
            </label>
            <label>
              <span className="workspace-sr">Filter events</span>
              <select name="view" defaultValue={view}>
                {Object.entries(views).map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <button className="workspace-button workspace-secondary">Apply filters</button>
            {(view !== "all" || query) && <Link href={dashboardHref("all", register)}>Clear</Link>}
          </form>
        </header>
        {matches.length ? (
          <table className="workspace-table events-table" role="table">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">
                  Event
                </th>
                <th scope="col" role="columnheader">
                  Date
                </th>
                <th scope="col" role="columnheader">
                  Status
                </th>
                <th scope="col" role="columnheader">
                  Registrations
                </th>
                <th scope="col" role="columnheader">
                  <span className="workspace-sr">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {matches.map((entry) => {
                const href = "/staff/events/" + entry.id;
                const location = [entry.venue, entry.city].filter(Boolean).join(" · ");
                const registrations =
                  entry.registration_count + (entry.registration_count === 1 ? " booking" : " bookings");
                return (
                  <tr key={entry.id} role="row">
                    <th scope="row" role="rowheader" className="events-table-name">
                      <Link href={register === "1" ? href + "/registrations?add=1#roster" : href}>
                        {entry.title}
                      </Link>
                      {location && <span className="event-row-note">{location}</span>}
                    </th>
                    <td role="cell" className="events-table-date">
                      {eventDate(entry)}
                    </td>
                    <td role="cell" className="events-table-status">
                      <EventStatus status={entry.status} />
                    </td>
                    <td role="cell" className="events-table-roster">
                      <Link href={href + "/registrations"} aria-label={registrations + " for " + entry.title}>
                        {registrations}
                      </Link>
                      {entry.waitlist_count > 0 && (
                        <span className="event-row-note">{entry.waitlist_count} waitlisted</span>
                      )}
                      {entry.external_registration_url && (
                        <span className="event-row-note">External registration</span>
                      )}
                    </td>
                    <td role="cell" className="events-table-edit">
                      <Link
                        className="workspace-button workspace-secondary"
                        href={
                          href +
                          (register === "1"
                            ? "/registrations?add=1#roster"
                            : view === "setup"
                              ? "/registrations?area=types"
                              : view === "waitlist"
                                ? "/registrations?status=waitlisted"
                                : "")
                        }
                      >
                        {register === "1"
                          ? "Add registration"
                          : view === "setup"
                            ? "Set up"
                            : view === "waitlist"
                              ? "View waitlist"
                              : "Manage"}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="events-empty">
            <Empty>{events.length ? "No events match these filters." : "No events yet."}</Empty>
            {!events.length && <Link href="/staff/events/new">Add your first event</Link>}
          </div>
        )}
      </section>
    </>
  );
}
