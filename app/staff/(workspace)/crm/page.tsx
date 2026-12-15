import Link from "next/link";
import { findCompanies } from "../../../../src/staff/crm";
import { memberStatuses } from "../../../../src/staff/fields";
import { requireStaff } from "../../../../src/staff/guard";
import { Empty, Notice, PageHeader, Panel } from "../components";
import { Editor } from "../editor";
import { CompanyForm } from "./forms";

export default async function CRM({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; page?: string; notice?: string; create?: string }> }) {
  await requireStaff();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 160) : "";
  const status = memberStatuses.find((value) => value === params.status) ?? "";
  const page = /^\d{1,4}$/.test(params.page ?? "") ? Math.max(1, Number(params.page)) : 1;
  const { rows, next } = await findCompanies(q, status, page);
  const pageHref = (number: number) => "/staff/crm?" + new URLSearchParams({ q, status, page: String(number) });
  return <>
    <PageHeader title="Companies" description="Manage contacts, membership and event history." actions={<>
      <Link className="workspace-button workspace-secondary" href="/staff/review">Review guest companies</Link>
      <Editor action="add" title="Add company" initial={params.create==="1"}><CompanyForm/></Editor>
    </>} />
    <Notice code={params.notice} />
    <Panel>
      <form className="workspace-form workspace-filter" method="get" action="/staff/crm">
        <label>Find company or contact<input name="q" defaultValue={q} placeholder="Name, alias, email, USDOT or member number" maxLength={160} /></label>
        <label>Membership status<select name="status" defaultValue={status}>
          <option value="">All statuses</option>
          {memberStatuses.map((value) => <option value={value} key={value}>{value[0].toUpperCase() + value.slice(1)}</option>)}
        </select></label>
        <button className="workspace-button">Search</button>
        {(q || status) && <Link href="/staff/crm">Clear filters</Link>}
      </form>
      {rows.length ? <div className="workspace-table-wrap"><table className="workspace-table staff-records">
        <thead><tr><th>Company</th><th>Member number</th><th>Status</th><th>Type</th><th>Contacts</th></tr></thead>
        <tbody>{rows.map((company) => <tr key={company.id}>
          <th scope="row"><Link href={"/staff/crm/" + company.id}>{company.name}</Link>
            {(company.city || company.region) && <div className="workspace-note">{[company.city, company.region].filter(Boolean).join(", ")}</div>}
          </th>
          <td data-label="Member number">{company.member_number || "—"}</td><td data-label="Status" className="workspace-status">{company.member_status}</td>
          <td data-label="Type">{company.member_type || "—"}</td><td data-label="Contacts">{company.contact_count}</td>
        </tr>)}</tbody>
      </table></div> : <Empty>{q || status ? "No companies match these filters." : "No companies have been added yet."}</Empty>}
      {(page > 1 || next) && <nav className="workspace-actions workspace-subsection" aria-label="Company results">
        {page > 1 && <Link href={pageHref(page - 1)}>Previous page</Link>}
        {next && <Link href={pageHref(page + 1)}>Next page</Link>}
      </nav>}
    </Panel>
  </>;
}
