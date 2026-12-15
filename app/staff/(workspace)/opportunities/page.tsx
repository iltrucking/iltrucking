import Link from "next/link";
import { requireStaff } from "../../../../src/staff/guard";
import { opportunities, stages, usd } from "../../../../src/staff/orders";
import { Empty, Notice, PageHeader } from "../components";
import { FollowUp } from "./follow-up";
import {
  CircleDashed,
  CircleDot,
  CircleFadingArrowUp,
  Clock4,
  CircleCheck,
  CalendarClock,
  Columns3,
  List,
} from "lucide-react";

export default async function Opportunities({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    stage?: string;
    page?: string;
    view?: string;
    notice?: string;
  }>;
}) {
  await requireStaff();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 120) : "";
  const stage = [...stages, "Due", "Returning", "Lapsed"].find((s) => s === params.stage) ?? "";
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const all = await opportunities();
  const rows = all.filter(
    (c) =>
      (!stage ||
        (stage === "Due"
          ? c.due
          : stage === "Returning"
            ? c.events > 1
            : stage === "Lapsed"
              ? c.member_status === "lapsed"
              : c.follow_up === stage)) &&
      [c.name, c.city, c.email, c.buyer, c.last_event].join(" ").toLowerCase().includes(q.toLowerCase()),
  );
  const view = params.view === "list" ? "list" : "board";
  const href = (v: string, p = 1, filter = stage) =>
    "/staff/opportunities?" + new URLSearchParams({ q, stage: filter, view: v, page: String(p) });
  const pageHref = (p: number) => href(view, p);
  const visible = rows.slice((page - 1) * 25, page * 25);
  const returnQuery = new URLSearchParams({ q, stage, view, page: String(page) }).toString();
  const editor = (c: (typeof rows)[number]) => (
    <FollowUp
      key={c.id}
      board={view === "board"}
      company={c}
      amount={usd(c.value_cents)}
      stages={stages}
      returnQuery={returnQuery}
    />
  );
  return (
    <>
      <PageHeader
        title="Membership opportunities"
        description="Non-members with confirmed bookings. Select a company to plan your next conversation."
        actions={
          <div className="seg">
            {(["board", "list"] as const).map((v) => (
              <Link
                key={v}
                href={href(v)}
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
        }
      />
      <Notice code={params.notice} />
      <section className="lead-overview panel">
        <Link className="pair" href={href(view, 1, "")}>
          <strong>Companies</strong>
          <small>{all.length}</small>
        </Link>
        <Link className="pair" href={href(view, 1, "Returning")}>
          <strong>Repeat guests</strong>
          <small>{all.filter((c) => c.events > 1).length}</small>
        </Link>
        <Link className="pair" href={href(view, 1, "Lapsed")}>
          <strong>Lapsed members</strong>
          <small>{all.filter((c) => c.member_status === "lapsed").length}</small>
        </Link>
        <div className="pair">
          <strong>Booked value</strong>
          <small>{usd(all.reduce((sum, c) => sum + Number(c.value_cents), 0))}</small>
        </div>
        <Link className="due-link" href={href(view, 1, "Due")}>
          <CalendarClock size={16} />
          {all.filter((c) => c.due).length} due
        </Link>
      </section>
      <form key={stage + ":" + q} method="get" className="workspace-form workspace-filter">
        <input type="hidden" name="view" value={view} />
        <label>
          Find prospects
          <input name="q" defaultValue={q} placeholder="Company, city, buyer or last event" maxLength={120} />
        </label>
        <label>
          Filter
          <select name="stage" defaultValue={stage}>
            <option value="">All prospects</option>
            {[...stages, "Returning", "Lapsed", "Due"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="workspace-button">Apply</button>
        {(stage || q) && <Link href={"/staff/opportunities?view=" + view}>Clear</Link>}
      </form>
      <div className="workspace-counts">
        <strong>{rows.length} companies</strong>
        <span>{usd(rows.reduce((sum, r) => sum + Number(r.value_cents), 0))} in bookings</span>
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
        <div className="workspace-panel workspace-table-wrap">
          <table className="workspace-table opportunity-table">
            <thead>
              <tr>
                <th>Company</th>
                <th>Latest buyer</th>
                <th>Events booked</th>
                <th>Attended</th>
                <th>Booked value</th>
                <th>Follow-up</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <th scope="row">
                    <Link href={"/staff/crm/" + r.id}>{r.name}</Link>
                    <div className="workspace-status workspace-note">
                      {r.member_status} · {r.city}
                    </div>
                  </th>
                  <td>
                    {r.buyer}
                    <div className="workspace-note">{r.email}</div>
                  </td>
                  <td>
                    <strong>{r.events}</strong>
                    <div className="workspace-note">{r.last_event}</div>
                  </td>
                  <td>
                    {r.attended}
                    <div className="workspace-note">by check-in</div>
                  </td>
                  <td>
                    <strong>{usd(r.value_cents)}</strong>
                    <div className="workspace-note">{r.seats} seats</div>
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
          There are no matching non-member bookings. Link guest orders in Company review to include them here.
        </Empty>
      )}
      <div className="workspace-actions">
        {page > 1 && <Link href={pageHref(page - 1)}>Previous</Link>}
        {page * 25 < rows.length && <Link href={pageHref(page + 1)}>Next</Link>}
      </div>
      <p className="info-block">
        Booked value excludes cancellations and waitlists. It does not show collections.
      </p>
    </>
  );
}
