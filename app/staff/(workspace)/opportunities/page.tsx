import Link from "next/link";
import {
  Building2,
  CalendarClock,
  CircleDashed,
  CircleDot,
  CircleFadingArrowUp,
  Clock4,
  CircleCheck,
  Columns3,
  List,
  MessageCirclePlus,
  Ticket,
  Upload,
} from "lucide-react";
import { requireStaff } from "../../../../src/staff/guard";
import { companyActivity } from "../../../../src/staff/crm";
import { opportunities, usd } from "../../../../src/staff/orders";
import {
  stages,
  opportunityFilters,
  filterOpportunities,
  type OpportunityFilter,
} from "../../../../src/staff/opportunities";
import { ActivityHistory } from "../crm/activity";
import { Empty, Notice, PageHeader } from "../components";
import { Editor, EditorActions } from "../editor";
import { createProspectAction } from "../mutations";
import { OpportunityFilters } from "./filters";
import { FollowUp, CompanyStamp } from "./follow-up";
import "./opportunities.css";

const metrics = [
  ["", "Prospects", Building2, "blue"],
  ["New", "New prospects", MessageCirclePlus, "purple"],
  ["Due", "Follow-ups due", CalendarClock, "amber"],
  ["Guests", "Event guests", Ticket, "teal"],
] as const;

export default async function Opportunities({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; stage?: string; page?: string; view?: string; notice?: string }>;
}) {
  await requireStaff();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const stage = opportunityFilters.find((s) => s === params.stage) ?? "";
  const all = await opportunities();
  const rows = filterOpportunities(all, stage, q);
  const pageCount = Math.max(1, Math.ceil(rows.length / 25));
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Math.min(pageCount, Math.max(1, Number(params.page))) : 1;
  const view = params.view === "board" ? "board" : "list";
  const href = (v: string, p = 1, filter: OpportunityFilter = stage, term = q) =>
    "/staff/opportunities?" + new URLSearchParams({ q: term, stage: filter, view: v, page: String(p) });
  const visible = rows.slice((page - 1) * 25, page * 25);
  const activity = await companyActivity(
    visible.map((c) => c.id),
    5,
  );
  const returnQuery = new URLSearchParams({ q, stage, view, page: String(page) }).toString();
  const editor = (c: (typeof rows)[number]) => (
    <FollowUp
      key={c.id + ":" + c.revision}
      board={view === "board"}
      company={c}
      amount={usd(c.value_cents)}
      returnQuery={returnQuery}
    >
      {activity.has(c.id) && <ActivityHistory rows={activity.get(c.id)!} />}
    </FollowUp>
  );
  return (
    <>
      <PageHeader
        title="Prospect hub"
        description="Companies marked Prospect in the CRM appear here automatically."
        actions={
          <>
            <Link className="workspace-button workspace-secondary" href="/staff/crm/import">
              <Upload size={15} /> Import companies
            </Link>
            <Editor action="add" title="Add prospect" subtitle="Create a private company record in the CRM.">
              <form className="workspace-form" action={createProspectAction}>
                <label>
                  Company name
                  <input name="name" maxLength={180} required />
                </label>
                <div className="workspace-grid">
                  <label>
                    Company email
                    <input name="email" type="email" maxLength={254} />
                  </label>
                  <label>
                    Phone
                    <input name="phone" type="tel" maxLength={50} />
                  </label>
                  <label>
                    City
                    <input name="city" maxLength={120} />
                  </label>
                  <label>
                    State
                    <input name="region" maxLength={80} />
                  </label>
                </div>
                <label>
                  Internal notes
                  <textarea name="notes" maxLength={6000} rows={3} />
                </label>
                <p className="workspace-note">
                  Already in the CRM? <Link href="/staff/crm">Find the company</Link> and change its status to
                  Prospect.
                </p>
                <EditorActions>Add prospect</EditorActions>
              </form>
            </Editor>
          </>
        }
      />
      <Notice
        code={params.notice}
        messages={{
          created: "Prospect added to Companies.",
          duplicate: "A company already uses that name or alias. Find it in Companies to update its status.",
        }}
      />
      <nav className="hub-metrics" aria-label="Opportunity shortcuts">
        {metrics.map(([filter, label, Icon, color]) => (
          <Link key={filter} href={href(view, 1, filter, "")} aria-current={stage === filter ? "true" : undefined}>
            <span className={"tag " + color}>
              <Icon size={19} />
            </span>
            <span>
              {label}
              <strong>{filterOpportunities(all, filter, "").length.toLocaleString("en-US")}</strong>
            </span>
          </Link>
        ))}
      </nav>
      <div className="hub-toolbar">
        <OpportunityFilters view={view} q={q} stage={stage} stages={stages} />
        <div className="seg">
          {(["list", "board"] as const).map((v) => (
            <Link
              key={v}
              href={href(v, page)}
              className={view === v ? "on" : ""}
              aria-current={view === v ? "page" : undefined}
            >
              {v === "board" ? (
                <>
                  <Columns3 size={15} /> Board
                </>
              ) : (
                <>
                  <List size={15} /> List
                </>
              )}
            </Link>
          ))}
        </div>
      </div>
      <div className="workspace-counts" aria-live="polite">
        <strong>
          {rows.length} {rows.length === 1 ? "company" : "companies"}
        </strong>
        <span>{usd(rows.reduce((sum, r) => sum + Number(r.value_cents), 0))} in bookings</span>
        <Link href={href(view, 1, "Attended", "")}>Attended 2+ events</Link>
        <Link href="/staff/review">Review guest companies</Link>
      </div>
      {view === "board" && !!visible.length && (
        <div className="lead-board">
          {stages.map((name, i) => {
            const members = visible.filter((c) => c.follow_up === name);
            if (name === "Closed" && !members.length) return null;
            const Icon = [CircleDashed, CircleDot, CircleFadingArrowUp, Clock4, CircleCheck][i];
            return (
              <section className={"lane lane" + i} key={name}>
                <div className="lane-top">
                  <Icon size={16} />
                  <b>{name}</b>
                  <span>{members.length}</span>
                </div>
                {members.length ? members.map(editor) : <p className="empty-lane">No companies</p>}
              </section>
            );
          })}
        </div>
      )}
      {view === "list" && !!visible.length && (
        <div className="workspace-panel workspace-table-wrap hub-list">
          <table className="workspace-table opportunity-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Contact</th>
                <th>Event activity</th>
                <th>Stage</th>
                <th>Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <div className="prospect-name">
                      <CompanyStamp company={r} />
                      <div>
                        <Link href={"/staff/crm/" + r.id}>{r.name}</Link>
                        <div className="workspace-status workspace-note">
                          {[r.member_status, [r.city, r.region].filter(Boolean).join(", ")]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </div>
                    </div>
                  </th>
                  <td>
                    {r.contact ||
                      (!r.email && !r.phone ? <span className="workspace-note">No contact yet</span> : null)}
                    {r.email && (
                      <div className="workspace-note">
                        <a href={"mailto:" + r.email}>{r.email}</a>
                      </div>
                    )}
                    {r.phone && (
                      <div className="workspace-note">
                        <a href={"tel:" + r.phone}>{r.phone}</a>
                      </div>
                    )}
                  </td>
                  <td>
                    {r.events ? (
                      <>
                        <strong>
                          {r.events} booked · {r.attended} attended
                        </strong>
                        <div className="workspace-note">
                          {usd(r.value_cents)} · {r.last_event}
                        </div>
                      </>
                    ) : (
                      <span className="workspace-note">No bookings yet</span>
                    )}
                  </td>
                  <td>
                    <span
                      className={
                        "tag " +
                        ["blue", "purple", "teal", "amber", ""][stages.findIndex((s) => s === r.follow_up)]
                      }
                    >
                      {r.follow_up}
                    </span>
                  </td>
                  <td>{editor(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!visible.length && (
        <Empty>
          {q || stage ? (
            <>
              No companies match these filters. <Link href="/staff/opportunities">Show all prospects</Link>
            </>
          ) : (
            "No prospects yet. Add a prospect or change an existing company’s status to Prospect."
          )}
        </Empty>
      )}
      {pageCount > 1 && (
        <nav className="workspace-actions workspace-subsection" aria-label="Opportunity results">
          {page > 1 && <Link href={href(view, page - 1)}>Previous</Link>}
          Page {page} of {pageCount}
          {page < pageCount && <Link href={href(view, page + 1)}>Next</Link>}
        </nav>
      )}
      <p className="info-block">
        Event guests are non-member companies with confirmed bookings. Attendance counts events with a check-in.
      </p>
    </>
  );
}
