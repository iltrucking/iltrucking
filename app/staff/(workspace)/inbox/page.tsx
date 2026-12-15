import Link from "next/link";
import { requireStaff } from "../../../../src/staff/guard";
import { attention } from "../../../../src/staff/overview";
import { orders, opportunities, usd } from "../../../../src/staff/orders";
import { staffEventSummaries } from "../../../../src/events/storage";
import { AttentionPanel } from "../dashboard/attention";
import { Empty, PageHeader, Panel } from "../components";

export default async function Inbox() {
  await requireStaff();
  const [counts, queue, leads, events] = await Promise.all([
    attention(),
    orders(true),
    opportunities(),
    staffEventSummaries(),
  ]);
  const tasks = [
    ...queue.rows.map((o) => ({
      title: o.submitted_name,
      detail: "Verify company · " + o.title + " · " + usd(o.total_cents),
      href: "/staff/review?order=" + o.id,
    })),
    ...leads
      .filter((o) => o.due)
      .map((o) => ({
        title: o.name,
        detail: "Membership follow-up · " + o.follow_date,
        href: "/staff/opportunities?stage=Due&q=" + encodeURIComponent(o.name),
      })),
    ...events
      .filter((e) => e.waitlist_count > 0)
      .map((e) => ({
        title: e.title,
        detail: e.waitlist_count + " waitlisted",
        href: "/staff/events/" + e.id + "/registrations?status=waitlisted",
      })),
    ...events
      .filter((e) => e.upcoming && e.needs_setup)
      .map((e) => ({
        title: e.title,
        detail: "Check registration options and pricing",
        href: "/staff/events/" + e.id + "/registrations?area=types",
      })),
  ];
  return (
    <>
      <PageHeader
        title="Inbox"
        description="Select a task to open the record. Completed work drops off this list."
        actions={
          <Link className="workspace-button" href="/staff/review">
            Review companies
          </Link>
        }
      />
      <div className="overview-grid">
        <Panel title="Open tasks">
          {tasks.length ? (
            tasks.map((t) => (
              <Link key={t.href} href={t.href} className="roster-row">
                <strong>{t.title}</strong>
                <small>{t.detail} →</small>
              </Link>
            ))
          ) : (
            <Empty>All caught up.</Empty>
          )}
          {queue.next && <Link href="/staff/review">Review all guest companies</Link>}
        </Panel>
        <AttentionPanel counts={counts} inbox />
      </div>
    </>
  );
}
