import Link from "next/link";
import { CalendarDays, ArrowUpRight, ChevronRight } from "lucide-react";
import { requireStaff } from "../../../../src/staff/guard";
import { attention, dailyTotals } from "../../../../src/staff/overview";
import { staffEventSummaries } from "../../../../src/events/storage";
import { eventTimezone } from "../../../../src/events/model";
import { Performance } from "./chart";
import { AttentionPanel } from "./attention";
import { Empty } from "../components";
import "./overview.css";

export default async function StaffDashboard() {
  const user = await requireStaff();
  const [counts, days, events] = await Promise.all([attention(), dailyTotals(), staffEventSummaries()]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const now = new Date(),
    date = now.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: eventTimezone,
    });
  const hour = Number(
    now.toLocaleTimeString("en-US", { hourCycle: "h23", hour: "numeric", timeZone: eventTimezone }),
  );
  const name = "name" in user && typeof user.name === "string" ? user.name.trim().split(/\s+/)[0] : "";
  const upcoming = events.filter((e) => e.upcoming).slice(0, 6);
  return (
    <>
      <div className="welcome">
        <div>
          <h1>
            Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}
            {name ? ", " + name : ""}
            <span>.</span>
          </h1>
          <p>
            {total ? (
              <>
                You have{" "}
                <Link className="link" href="/staff/inbox">
                  {total} {total === 1 ? "item" : "items"} to review
                </Link>{" "}
                across events and membership.
              </>
            ) : (
              "Your inbox is clear."
            )}
          </p>
        </div>
        <div className="date">
          <CalendarDays size={16} />
          {date}
        </div>
      </div>
      <div className="overview-grid">
        <Performance days={days} needsSetup={counts.setup > 0} />
        <AttentionPanel counts={counts} />
      </div>
      <section className="panel event-table">
        <header className="row">
          <h2>Upcoming events</h2>
          <Link className="link" href="/staff/events">
            All events <ArrowUpRight size={15} />
          </Link>
        </header>
        {!upcoming.length ? (
          <Empty>
            <Link href="/staff/events/new">Create your first upcoming event</Link>
          </Empty>
        ) : (
          <>
            <div className="event-row labels">
              <span>Event</span>
              <span>Seats</span>
              <span>Sponsors</span>
              <span>Booths</span>
              <span>Booked value</span>
              <span />
            </div>
            {upcoming.map((e) => {
              const picture = e.slug.startsWith("boxing-night")
                ? "boxing"
                : /truck-driving-championship|fmcsr|workshop/.test(e.slug)
                  ? "fleet"
                  : "truck";
              return (
                <Link key={e.id} href={"/staff/events/" + e.id} className="event-row data-row">
                  <div className="evlabel">
                    <span className={"pic " + picture} />
                    <div className="pair">
                      <strong>{e.title}</strong>
                      <small>
                        {new Date(e.start_date).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                        {e.city && <> · {e.city}</>}
                        {e.status === "draft" && " · Draft"}
                        {e.external_registration_url && " · External"}
                      </small>
                    </div>
                  </div>
                  <div className="capacity">
                    {e.needs_setup && !e.registration_count ? (
                      <span className="tag amber">Set up</span>
                    ) : (
                      <>
                        <b>{e.seats}</b>
                        {e.seat_limit && (
                          <>
                            {" "}
                            / {e.seat_limit}
                            <div className="meter">
                              <span style={{ width: Math.min(100, (100 * e.seats) / e.seat_limit) + "%" }} />
                            </div>
                          </>
                        )}
                      </>
                    )}
                  </div>
                  <span>{e.sponsors || "—"}</span>
                  <span>{e.booths || "—"}</span>
                  <strong>
                    {e.registration_count
                      ? (Number(e.booked) / 100).toLocaleString("en-US", {
                          style: "currency",
                          currency: "USD",
                          minimumFractionDigits: 0,
                        })
                      : "—"}
                  </strong>
                  <ChevronRight size={16} />
                </Link>
              );
            })}
          </>
        )}
      </section>
    </>
  );
}
