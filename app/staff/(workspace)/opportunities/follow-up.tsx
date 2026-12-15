"use client";
import { useRef } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarClock, Ticket, UserRound, X } from "lucide-react";
import type { Opportunity } from "../../../../src/staff/orders";
import { followUpAction } from "../mutations";

export function FollowUp({
  company: c,
  board,
  stages,
  amount,
  returnQuery,
}: {
  company: Opportunity;
  board: boolean;
  stages: readonly string[];
  amount: string;
  returnQuery: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const due = c.follow_date
    ? new Date(c.follow_date + "T12:00Z").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      })
    : "Set follow-up";
  return (
    <>
      <button
        className={board ? "prospect panel" : "link"}
        onClick={() => dialog.current?.showModal()}
        aria-label={"Follow up with " + c.name}
      >
        {board ? (
          <>
            <span className="prospect-name">
              <span className={"stamp col" + (parseInt(c.id[0], 16) % 6)}>
                {c.name
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((x) => x[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <span className="pair">
                <strong>{c.name}</strong>
                <small>{[c.city, c.region].filter(Boolean).join(", ") || c.member_status}</small>
              </span>
            </span>
            <span className="prospect-contact">
              <UserRound size={15} />
              {c.buyer}
              {c.member_status === "lapsed" && <span className="tag amber">Lapsed</span>}
            </span>
            <span className="prospect-contact">
              <Ticket size={15} />
              {c.events} {c.events === 1 ? "event" : "events"} <i /> <strong>{amount}</strong>
            </span>
            <span className={"prospect-time" + (c.due ? " today" : "")}>
              <CalendarClock size={14} />
              {c.follow_up === "Closed" ? "Closed" : (c.due ? "Due · " : "") + due}
              <ArrowUpRight size={15} />
            </span>
          </>
        ) : (
          <span className={"staff-pill" + (c.due ? " attention" : "")}>
            {c.follow_up} · {c.follow_up === "Closed" ? "Edit" : due}
          </span>
        )}
      </button>
      <dialog ref={dialog} className="ita-dialog" aria-label={"Membership follow-up for " + c.name}>
        <div>
          <header>
            Membership follow-up
            <button className="ita-icon" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X size={18} />
            </button>
          </header>
          <div className="follow-content">
            <h2>
              <Link href={"/staff/crm/" + c.id}>
                {c.name} <ArrowUpRight size={17} />
              </Link>
            </h2>
            <p>
              {c.buyer}{" "}
              {c.email && (
                <>
                  {" "}
                  · <a href={"mailto:" + c.email}>{c.email}</a>
                </>
              )}
            </p>
            <p className="workspace-note">
              {c.last_event} · {c.events} events booked · {c.attended} attended · {amount} booked
            </p>
            <form className="workspace-form" action={followUpAction}>
              <input type="hidden" name="id" value={c.id} />
              <input type="hidden" name="revision" value={c.revision} />
              <input type="hidden" name="return_query" value={returnQuery} />
              <div className="workspace-grid">
                <label>
                  Stage
                  <select name="stage" defaultValue={c.follow_up}>
                    {stages.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Next follow-up
                  <input name="follow_date" type="date" defaultValue={c.follow_date ?? ""} />
                </label>
              </div>
              <label>
                Staff note
                <textarea name="note" maxLength={2000} rows={4} defaultValue={c.follow_note} />
              </label>
              <button className="workspace-button">Save follow-up</button>
            </form>
          </div>
        </div>
      </dialog>
    </>
  );
}
