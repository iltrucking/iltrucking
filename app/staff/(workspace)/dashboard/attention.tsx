import Link from "next/link";
import { Building2, UserRoundPlus, ListChecks, Clock3, ChevronRight, ArrowRight } from "lucide-react";
import type { Attention } from "../../../../src/staff/overview";
const links = [
  ["matches", "Company matches", "Verify guest billing names", "/staff/review", Building2, "blue"],
  [
    "due",
    "Membership follow-ups",
    "Contact non-member guests",
    "/staff/opportunities?stage=Due",
    UserRoundPlus,
    "purple",
  ],
  ["waiting", "Waitlisted bookings", "Check available seats", "/staff/events?view=waitlist", Clock3, "amber"],
  [
    "setup",
    "Registration setup",
    "Check prices and registration links",
    "/staff/events?view=setup",
    ListChecks,
    "teal",
  ],
] as const;
export function AttentionPanel({ counts, inbox = false }: { counts: Attention; inbox?: boolean }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return (
    <section className="panel actions">
      <header className="row">
        <h2>Needs attention</h2>
        <span className="tag blue">{total} open</span>
      </header>
      <div className="tasks">
        {links.map(([id, title, description, href, Icon, color]) => (
          <Link key={id} className="task" href={href}>
            <span className={"bullet " + color}>
              <Icon size={18} />
            </span>
            <div className="pair">
              <strong>{title}</strong>
              <small>{counts[id] ? description : "All caught up"}</small>
            </div>
            <b>{counts[id]}</b>
            <ChevronRight size={16} />
          </Link>
        ))}
      </div>
      {!inbox && (
        <Link className="inbox-btn" href="/staff/inbox">
          Open inbox <ArrowRight size={16} />
        </Link>
      )}
    </section>
  );
}
