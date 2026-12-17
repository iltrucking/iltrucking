import Link from "next/link";
import { permits } from "../../../../src/staff/access";
import { requireStaff } from "../../../../src/staff/guard";
import { database } from "../../../../src/database";
import { orders, usd } from "../../../../src/staff/orders";
import { Editor } from "../editor";
import { Empty, PageHeader, Panel } from "../components";

export default async function Orders({ searchParams }: { searchParams: Promise<{q?:string;page?:string}> }) {
  const user = await requireStaff();
  const finance = permits(user.role, "accounting");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,120) : "";
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Math.max(1,Number(params.page)) : 1;
  const url = "/staff/orders?q="+encodeURIComponent(q);
  const [{rows,next},[summary],duplicates] = await Promise.all([
    orders(false,q,page),
    finance ? database().query(`select (select count(*) from public.ita_qbo_customers where active) as customers,
       (select count(*) from public.ita_qbo_items where active) as items,
       (select to_char(refreshed_at at time zone 'America/Chicago','Mon DD, YYYY HH24:MI') from public.ita_qbo_catalog) as synced`,[]) : [],
    finance ? database().query(`select public.ita_company_key(name) as label,
      string_agg(name||' · '||city||' '||region||' (#'||id||')',' / ' order by id) as matches
      from public.ita_qbo_customers where active group by public.ita_company_key(name) having count(*)>1 order by label`,[]) : [],
  ]);
  return <>
    <PageHeader title="Orders" description="Review registrations by company. Live payments and QuickBooks posting are off."
      actions={permits(user.role, "financialExport") && <a className="workspace-button" href={"/staff/orders/export?q="+encodeURIComponent(q)}>Export review CSV</a>} />
    {finance && <Panel>
      <div className="record-heading">
        <div><h2>QuickBooks sandbox</h2><p>{summary.customers} customers · {summary.items} items · {duplicates.length} duplicate name groups</p></div>
        <Editor title="Sandbox catalog" trigger="View catalog details" action="view">
      <p className="workspace-help">{summary.synced ? "Snapshot from "+summary.synced+" CT." : "No sandbox catalog loaded."} Review potential duplicate customers before linking companies in the CRM. No records are merged automatically.</p>
      {duplicates.map(row=><p key={row.label} className="workspace-subsection">{row.matches}</p>)}
        </Editor>
      </div>
    </Panel>}
    <Panel>
      <form method="get" className="workspace-form workspace-filter">
        <label>Find an order<input name="q" defaultValue={q} maxLength={120} placeholder="Company, buyer, event or order number" /></label>
        <button className="workspace-button">Search</button>{q && <Link href="/staff/orders">Clear</Link>}
      </form>
      {rows.length ? <div className="workspace-table-wrap"><table className="workspace-table staff-records">
        <thead><tr><th>Order</th><th>Company</th><th>Event</th><th>Registration value</th><th>Status</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id}>
          <th scope="row"><Link href={"/staff/orders/"+row.id}>#{row.id.slice(0,8).toUpperCase()}</Link><div className="workspace-note">{row.created}</div></th>
          <td data-label="Company">{row.name ?? row.submitted_name}<div className="workspace-note">{row.purchaser_name}</div>
            {!row.name && !row.cancelled_at && <Link href={"/staff/review?order="+row.id}>Review company</Link>}</td>
          <td data-label="Event">{row.title}</td><td data-label="Registration value">{usd(row.total_cents)}</td>
          <td data-label="Status"><span className="staff-pill">{row.cancelled_at ? "Cancelled" : row.payment==="free" ? "Free" : "Simulated"}</span></td>
        </tr>)}</tbody>
      </table></div> : <Empty>No guest orders match this view.</Empty>}
      <nav className="workspace-actions">
        {page>1 && <Link href={url+"&page="+(page-1)}>Previous</Link>}
        {next && <Link href={url+"&page="+(page+1)}>Next</Link>}
      </nav>
    </Panel>
  </>;
}
