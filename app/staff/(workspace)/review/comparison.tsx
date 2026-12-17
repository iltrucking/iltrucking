import Link from "next/link";
import { ArrowRight, ArrowUpRight, Building2, CircleCheck, Database, Minus, TriangleAlert } from "lucide-react";
import type { Candidate } from "../../../../src/staff/matching";
import type { Order } from "../../../../src/staff/orders";

export function Comparison({
  order,
  company,
  signals,
  finance,
}: {
  finance: boolean;
  order: Order;
  company: Candidate;
  signals: string[];
}) {
  const fields = [
    ["USDOT", order.usdot, company.usdot, "Same USDOT"],
    [
      "Location",
      [order.city, order.region].filter(Boolean).join(", "),
      [company.city, company.region].filter(Boolean).join(", "),
      "Same location",
    ],
    ["Email domain", order.purchaser_email.split("@")[1], company.email.split("@")[1], "Same email domain"],
    ["Phone", order.phone, company.phone, "Same phone"],
  ].filter(([, a, b]) => a || b);
  return (
    <section className="compare">
      <div className="compare-top">
        <div className="compare-card">
          <div className="type-line">
            <Building2 size={16} />
            Guest registration
          </div>
          <div className="entity">
            <div className="pair">
              <strong>{order.submitted_name}</strong>
              <small>From {order.purchaser_name}</small>
            </div>
          </div>
        </div>
        <div className="compare-card crm-side">
          <div className="type-line">
            <Database size={16} />
            Company on file
          </div>
          <div className="entity">
            <div className="pair">
              <strong>
                <Link href={"/staff/crm/" + company.id}>
                  {company.name} <ArrowUpRight size={15} />
                </Link>
              </strong>
              <small>
                {company.member_status}
                {finance && (
                  <> · {company.customer_id ? "Sandbox customer " + company.customer_id : "No QuickBooks link"}</>
                )}
              </small>
            </div>
          </div>
        </div>
        <span className="bridge">
          <ArrowRight size={15} />
        </span>
      </div>
      <div className="compare-data">
        {fields.map(([title, left, right, reason]) => {
          const diff = title === "USDOT" && signals.includes("Different USDOT");
          return (
            <div className={"compare-row" + (diff ? " diff" : "")} key={title}>
              <div>
                <small>{title}</small>
                <strong>{left || "—"}</strong>
              </div>
              <span>
                {diff ? (
                  <TriangleAlert aria-label="Numbers differ" size={17} />
                ) : reason && signals.includes(reason) ? (
                  <CircleCheck aria-label="Matches" size={17} />
                ) : (
                  <Minus size={15} color="var(--faint)" />
                )}
              </span>
              <div>
                <small>{title}</small>
                <strong>{right || "—"}</strong>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
