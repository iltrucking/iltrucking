"use client";
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, Ticket, UserRound } from "lucide-react";
import { stages, activityKinds, type Opportunity } from "../../../../src/staff/opportunities";
import { followUpAction } from "../mutations";
import { SidePanel, EditorActions } from "../editor";

export function CompanyStamp({ company: c }: { company: Opportunity }) {
  return (
    <span aria-hidden="true" className={"stamp col" + (parseInt(c.id[0], 16) % 6)}>
      {c.name
        .split(/\s+/)
        .slice(0, 2)
        .map((x) => x[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}

function dateIn(days: number) {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Chicago" }).format(new Date());
  const result = new Date(today + "T12:00Z");
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

export function FollowUp({
  company: c,
  board,
  amount,
  returnQuery,
  children,
}: {
  company: Opportunity;
  board: boolean;
  amount: string;
  returnQuery: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const due = c.follow_date
    ? new Date(c.follow_date + "T12:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Set follow-up";
  const when = c.follow_up === "Closed" ? "Edit follow-up" : (c.due ? "Due · " : "") + due;
  return (
    <>
      <button
        className={board ? "prospect panel" : "hub-follow" + (c.due ? " due" : "")}
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={"Follow up with " + c.name}
      >
        {board ? (
          <>
            <span className="prospect-name">
              <CompanyStamp company={c} />
              <span className="pair">
                <strong>{c.name}</strong>
                <small>{[c.city, c.region].filter(Boolean).join(", ") || c.member_status}</small>
              </span>
            </span>
            <span className="prospect-contact">
              <UserRound size={15} />
              {c.contact || c.email || c.phone || "No contact yet"}
              {c.member_status === "lapsed" && <span className="tag amber">Lapsed</span>}
            </span>
            <span className="prospect-contact">
              <Ticket size={15} />
              {c.events} {c.events === 1 ? "event" : "events"} <i /> <strong>{amount}</strong>
            </span>
            <span className={"prospect-time" + (c.due ? " today" : "")}>
              <CalendarClock size={14} />
              {when}
              <ArrowUpRight size={15} />
            </span>
          </>
        ) : (
          <>
            <CalendarClock size={15} />
            {when}
          </>
        )}
      </button>
      {open && (
        <SidePanel title="Membership follow-up" subtitle={c.name} onDismiss={() => setOpen(false)}>
          <ActivityForm company={c} amount={amount} returnQuery={returnQuery}>
            {children}
          </ActivityForm>
        </SidePanel>
      )}
    </>
  );
}

function ActivityForm({
  company: c,
  amount,
  returnQuery,
  children,
}: {
  company: Opportunity;
  amount: string;
  returnQuery: string;
  children: ReactNode;
}) {
  const [stage, setStage] = useState(c.follow_up);
  const [date, setDate] = useState(c.follow_date ?? "");
  const [kind, setKind] = useState("Note");
  const [edited, setEdited] = useState(false);
  return (
    <form className="workspace-form hub-activity" action={followUpAction}>
      <input type="hidden" name="id" value={c.id} />
      <input type="hidden" name="revision" value={c.revision} />
      <input type="hidden" name="return_query" value={returnQuery} />
      <div className="hub-contact">
        <Link href={"/staff/crm/" + c.id}>
          View company <ArrowUpRight size={14} />
        </Link>
        <div>{c.contact || (!c.email && !c.phone ? "No contact yet" : "")}</div>
        {c.email && <a href={"mailto:" + c.email}>{c.email}</a>}
        {c.phone && <a href={"tel:" + c.phone}>{c.phone}</a>}
        <div className="workspace-note">
          {c.events ? (
            <>
              {c.last_event} · {c.events} booked · {c.attended} attended · {amount}
            </>
          ) : (
            "No confirmed event bookings yet."
          )}
        </div>
      </div>
      <fieldset className="hub-kind">
        <legend>Log activity</legend>
        {activityKinds.map((k) => (
          <label key={k}>
            <input
              type="radio"
              name="kind"
              value={k}
              checked={kind === k}
              onChange={() => {
                setKind(k);
                if (!edited && c.follow_up === "New") setStage(k === "Note" ? "New" : "Contacted");
              }}
            />
            {k}
          </label>
        ))}
      </fieldset>
      <label>
        Staff note
        <textarea name="note" rows={3} maxLength={2000} placeholder="What did you discuss?" />
      </label>
      <div className="workspace-grid">
        <label>
          Stage
          <select
            name="stage"
            value={stage}
            onChange={(e) => {
              setEdited(true);
              setStage(e.target.value);
            }}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Next follow-up
          <input
            name="follow_date"
            type="date"
            value={stage === "Closed" ? "" : date}
            disabled={stage === "Closed"}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      {stage !== "Closed" && (
        <div className="hub-dates">
          {[0, 7, 30].map((d) => (
            <button type="button" key={d} onClick={() => setDate(dateIn(d))}>
              {d === 0 ? "Today" : "In " + d + " days"}
            </button>
          ))}
          {date && (
            <button type="button" onClick={() => setDate("")}>
              Clear date
            </button>
          )}
        </div>
      )}
      {c.member_status === "non-member" && (
        <label className="workspace-check">
          <input type="checkbox" name="promote" /> Change this company’s CRM status to Prospect
        </label>
      )}
      <div className="workspace-note">Staff only. Saving an activity sends no messages.</div>
      {children && (
        <section>
          <h3>Recent activity</h3>
          {children}
        </section>
      )}
      <EditorActions>Save follow-up</EditorActions>
    </form>
  );
}
