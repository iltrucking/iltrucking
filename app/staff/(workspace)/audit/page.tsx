import Link from "next/link";
import { notFound } from "next/navigation";
import { database } from "../../../../src/database";
import { permits } from "../../../../src/staff/access";
import { requireStaff } from "../../../../src/staff/guard";
import { staffAddress, mailboxKey } from "../../../../src/staff/email-access";
import { usd } from "../../../../src/staff/orders";
import { Empty, PageHeader, Panel } from "../components";

const actions: Record<string, string> = {
  pricing: "Pricing & items",
  customer: "Customer mapping",
  checkout: "Checkout link",
  order: "Orders",
  registration: "Registrations",
  export: "Financial exports",
  catalog: "Catalog sync",
};
const fields: Record<string, string> = {
  price_cents: "Price",
  unit_price_cents: "Unit price",
  total_cents: "Total",
  item_id: "Item",
  income_id: "Income account",
  unit_limit: "Quantity",
  seats_per_unit: "Seats per unit",
  customer_id: "Customer",
  order_id: "Order",
  offer_id: "Product",
  company_id: "Company",
  cancelled_at: "Cancelled",
  refreshed_at: "Refreshed",
  rows: "Rows exported",
  kind: "Category",
};
type Values = Record<string, string | number | boolean | null>;
type Log = {
  id: string;
  time: string;
  actor: string;
  mailbox_hash: string | null;
  action: string;
  label: string;
  record_id: string | null;
  event_id: string | null;
  before_values: Values;
  after_values: Values;
};

function display(key: string, value: Values[string]) {
  if (value === null) return key === "unit_limit" ? "Unlimited" : "None";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number" && key.endsWith("_cents")) return usd(value);
  if (key.endsWith("_at")) return new Date(String(value)).toLocaleString("en-US", { timeZone: "America/Chicago" });
  if (key.endsWith("_id") && String(value).length === 36) return "#" + String(value).slice(0, 8).toUpperCase();
  return String(value);
}

function changes({ before_values: before, after_values: after }: Log) {
  const entries = Object.entries(after).filter(
    ([key, value]) => value !== before[key] && (key in before || value !== null),
  );
  if (!entries.length) return "Link changed on the same site";
  return entries.map(([key, value]) => (
    <div key={key}>
      <span className="workspace-note">{fields[key] ?? key[0].toUpperCase() + key.slice(1)} </span>
      {key in before && <>{display(key, before[key])} → </>}
      {display(key, value)}
    </div>
  ));
}

function record(row: Log) {
  if (row.action === "order") return "/staff/orders/" + row.record_id;
  if (row.action === "customer") return "/staff/crm/" + row.record_id;
  if (row.action === "registration" && row.after_values.order_id)
    return "/staff/orders/" + row.after_values.order_id;
  if (row.event_id)
    return "/staff/events/" + row.event_id + (row.action === "pricing" ? "/registrations?area=types" : "");
}

function actors() {
  const names = new Map([
    ["public-registration", "Guest checkout"],
    ["checkout", "Guest checkout"],
    ["catalog-sync", "Sandbox import"],
    ["practice-only", "Practice user"],
  ]);
  const secret = process.env.NEON_AUTH_COOKIE_SECRET;
  if (secret)
    for (const value of (process.env.ITA_STAFF_EMAILS ?? "").split(",")) {
      const email = staffAddress(value);
      if (email) names.set(mailboxKey(email, secret), email);
    }
  return names;
}

export default async function FinancialAudit({
  searchParams,
}: {
  searchParams: Promise<{ action?: string; page?: string }>;
}) {
  const user = await requireStaff();
  if (!permits(user.role, "audit")) notFound();
  const params = await searchParams;
  const filter = typeof params.action === "string" && Object.hasOwn(actions, params.action) ? params.action : "";
  const page = /^[1-9]\d{0,4}$/.test(params.page ?? "") ? Number(params.page) : 1;
  const log = (await database().query(
    `select id,actor,mailbox_hash,action,label,record_id,event_id,before_values,after_values,
      to_char(occurred_at at time zone 'America/Chicago','Mon DD, YYYY · HH24:MI:SS') as time
      from public.ita_financial_audit where ($1='' or action=$1) order by id desc limit 26 offset $2`,
    [filter, (page - 1) * 25],
  )) as Log[];
  const names = actors();
  const url = "/staff/audit?action=" + filter + "&page=";
  return (
    <>
      <PageHeader
        title="Financial audit"
        description="Changes made in ITA and financial exports. Times are Central."
      />
      <Panel>
        <form className="workspace-form workspace-filter" method="get">
          <label>
            Activity
            <select name="action" defaultValue={filter}>
              <option value="">All activity</option>
              {Object.entries(actions).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="workspace-button">Filter</button>
          {filter && <Link href="/staff/audit">Clear</Link>}
        </form>
        {log.length ? (
          <div className="workspace-table-wrap">
            <table className="workspace-table staff-records">
              <thead>
                <tr>
                  <th>Activity</th>
                  <th>Who</th>
                  <th>Record</th>
                  <th>Changes</th>
                </tr>
              </thead>
              <tbody>
                {log.slice(0, 25).map((row) => {
                  const href = record(row);
                  return (
                    <tr key={row.id}>
                      <th scope="row">
                        {actions[row.action] ?? row.action}
                        <div className="workspace-note">{row.time}</div>
                      </th>
                      <td data-label="Who">{names.get(row.mailbox_hash ?? row.actor) ?? row.actor}</td>
                      <td data-label="Record">{href ? <Link href={href}>{row.label}</Link> : row.label}</td>
                      <td data-label="Changes">{changes(row)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No activity in this view.</Empty>
        )}
        <nav className="workspace-actions">
          {page > 1 && <Link href={url + (page - 1)}>Previous</Link>}
          {log.length > 25 && <Link href={url + (page + 1)}>Next</Link>}
        </nav>
      </Panel>
    </>
  );
}
