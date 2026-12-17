import { Editor, EditorActions } from "../editor";
import { Comparison } from "./comparison";
import Link from "next/link";
import { permits } from "../../../../src/staff/access";
import { requireStaff } from "../../../../src/staff/guard";
import { isUuid } from "../../../../src/staff/fields";
import { candidates, orderById, orders, usd } from "../../../../src/staff/orders";
import { Empty, Notice, PageHeader, Panel } from "../components";
import { reviewOrderAction } from "../mutations";

export default async function CompanyReview({
  searchParams,
}: {
  searchParams: Promise<{
    order?: string;
    q?: string;
    page?: string;
    notice?: string;
  }>;
}) {
  const user = await requireStaff();
  const finance = permits(user.role, "accounting");
  const params = await searchParams;
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const { rows, next } = await orders(true, "", page, finance);
  const requested = params.order && isUuid(params.order) ? await orderById(params.order, finance) : null;
  const order = requested && !requested.company_id && !requested.cancelled_at ? requested : rows[0];
  const matches = order ? await candidates(order, query, finance) : [];
  const current = rows.findIndex((r) => r.id === order?.id);
  const skip = rows.length > 1 || current === -1 ? (rows[current + 1] ?? rows[0]) : undefined;
  const route = "/staff/review?page=" + page;
  return (
    <>
      <PageHeader
        title="Company review"
        description="Verify the billing company once for every item in an order. Registration stays open to guests."
        actions={
          <Link className="workspace-button workspace-secondary" href="/staff/orders">
            All orders
          </Link>
        }
      />
      <Notice
        code={params.notice}
        messages={{
          duplicate:
            "A company name, alias or USDOT number is already in use. Review the existing records before linking.",
        }}
      />
      {order ? (
        <div className="review-columns">
          <Panel title="Awaiting review">
            <nav className="review-queue" aria-label="Unreviewed orders">
              {rows.map((row) => (
                <Link
                  key={row.id}
                  href={route + "&order=" + row.id}
                  aria-current={order.id === row.id ? "page" : undefined}
                >
                  <strong>{row.submitted_name}</strong>
                  <span>
                    {row.city}, {row.region}
                  </span>
                  <span>
                    {row.title} · {usd(row.total_cents)}
                  </span>
                </Link>
              ))}
            </nav>
            <div className="workspace-actions workspace-subsection">
              {page > 1 && <Link href={"/staff/review?page=" + (page - 1)}>Previous</Link>}
              {next && <Link href={"/staff/review?page=" + (page + 1)}>Next</Link>}
            </div>
          </Panel>
          <div key={order.id}>
            <Panel>
              <header className="review-header">
                <div>
                  <span className="staff-overline">Guest order · {usd(order.total_cents)}</span>
                  <h2>{order.submitted_name}</h2>
                  <p>
                    {order.city}, {order.region}
                    {order.usdot && " · USDOT " + order.usdot}
                  </p>
                </div>
                <div className="workspace-actions">
                  <Link href={"/staff/orders/" + order.id}>View order #{order.id.slice(0, 8).toUpperCase()}</Link>
                  {skip && (
                    <Link className="workspace-button workspace-secondary" href={route + "&order=" + skip.id}>
                      Skip for now
                    </Link>
                  )}
                </div>
              </header>
              <div className="review-details">
                <div>
                  <small>Purchaser</small>
                  <strong>{order.purchaser_name}</strong>
                  <p>{order.purchaser_email}</p>
                  {order.phone}
                </div>
                <div>
                  {finance && (
                    <>
                      <small>Billing email</small>
                      {order.billing_email}
                    </>
                  )}
                  <small>
                    {order.created} · {order.title}
                  </small>
                </div>
              </div>
            </Panel>
            <Panel title={query ? "Company search" : "Suggested matches"}>
              <form key={order.id + ":" + query} method="get" className="workspace-form workspace-filter">
                <input type="hidden" name="order" value={order.id} />
                <label className="review-search">
                  Search all companies
                  <input
                    name="q"
                    placeholder={finance ? "Name, alias, city, USDOT or QBO ID" : "Name, alias, city or USDOT"}
                    maxLength={160}
                    defaultValue={query}
                  />
                </label>
                <button className="workspace-button workspace-secondary">Search</button>
                {query && <Link href={route + "&order=" + order.id}>Reset</Link>}
              </form>
              {!matches.length && (
                <Empty>No matches found. Check other spellings before creating a company.</Empty>
              )}
              {matches.map(({ row, signals, conflict }) => (
                <article key={row.id} className="review-candidate">
                  <Comparison finance={finance} order={order} company={row} signals={signals} />
                  <div className="signal-list">
                    {signals.map((reason) => (
                      <span key={reason} className={reason === "Different USDOT" ? "attention" : ""}>
                        {reason}
                      </span>
                    ))}
                  </div>
                  <form action={reviewOrderAction} className="workspace-form">
                    <input type="hidden" name="order_id" value={order.id} />
                    <input type="hidden" name="company_id" value={row.id} />
                    {conflict && (
                      <label className="workspace-check">
                        <input type="checkbox" name="verified_usdot" required />I verified the different USDOT
                        numbers
                      </label>
                    )}
                    <label className="workspace-check">
                      <input type="checkbox" name="contact" />
                      Save or reuse the purchaser as a contact
                    </label>
                    <div className="workspace-actions">
                      <button name="decision" value="link" className="workspace-button">
                        Link company
                      </button>
                      {!conflict && (
                        <button name="decision" value="alias" className="workspace-button workspace-secondary">
                          Link &amp; save alias
                        </button>
                      )}
                      <small className="workspace-note">Updates ITA only. QuickBooks stays unchanged.</small>
                    </div>
                  </form>
                </article>
              ))}
            </Panel>
            <Editor title="Create a new prospect" action="add" subtitle={order.submitted_name}>
              <form action={reviewOrderAction} className="workspace-form">
                <input type="hidden" name="order_id" value={order.id} />
                <p className="workspace-help">
                  Adds {order.submitted_name} to the private CRM only. No QuickBooks customer will be created.
                </p>
                <label className="workspace-check">
                  <input type="checkbox" name="verified" required />I checked for existing companies and aliases
                </label>
                <label className="workspace-check">
                  <input type="checkbox" name="contact" defaultChecked />
                  Save purchaser as a contact
                </label>
                <EditorActions name="decision" value="create">
                  Approve new company
                </EditorActions>
              </form>
            </Editor>
          </div>
        </div>
      ) : (
        <Panel>
          <Empty>
            {page > 1 ? (
              <Link href="/staff/review">Back to the first page</Link>
            ) : (
              "All caught up. New guest orders will appear here."
            )}
          </Empty>
        </Panel>
      )}
    </>
  );
}
