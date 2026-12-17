import Link from "next/link";
import { Pencil, Upload, UserRoundMinus } from "lucide-react";
import { companyById, findCompanies } from "../../../../src/staff/crm";
import { memberStatuses } from "../../../../src/staff/fields";
import { requireStaff } from "../../../../src/staff/guard";
import { canDropMember, companyFilters, companyListUrl } from "../../../../src/staff/membership";
import { Empty, Notice, PageHeader, Panel, RecordKey } from "../components";
import { Editor, EditorActions } from "../editor";
import { updateCompanyFromList } from "../mutations";
import { RowActions, CompanyDialog } from "./row-actions";
import "./companies.css";
import { CompanyForm } from "./forms";

export default async function CRM({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    page?: string;
    notice?: string;
    create?: string;
    edit?: string;
    drop?: string;
  }>;
}) {
  await requireStaff();
  const params = await searchParams;
  const filters = companyFilters(params);
  const { q, status, page } = filters;
  const { rows, next } = await findCompanies(q, status, page);
  const pageHref = (number: number) => companyListUrl({ ...filters, page: number });
  const edit = params.edit && rows.some((row) => row.id === params.edit) ? await companyById(params.edit) : null;
  const drop = rows.find((row) => row.id === params.drop && canDropMember(row.member_status));
  return (
    <>
      <PageHeader
        title="Companies"
        description="Manage contacts, membership and event history."
        actions={
          <>
            <Link className="workspace-button workspace-secondary" href="/staff/review">
              Review guest companies
            </Link>
            <Link className="workspace-button workspace-secondary" href="/staff/crm/import">
              <Upload size={15} /> Import companies
            </Link>
            <Editor action="add" title="Add company" initial={params.create === "1" && !edit && !drop}>
              <CompanyForm />
            </Editor>
          </>
        }
      />
      <Notice
        code={params.notice}
        messages={{ dropped: "Membership set to Inactive. Company records and event history have been kept." }}
      />
      {edit ? (
        <CompanyDialog
          title={["prospect", "non-member"].includes(edit.member_status) ? "Edit company" : "Edit member"}
          name={edit.name}
          returnTo={pageHref(page)}
        >
          <CompanyForm company={edit} action={updateCompanyFromList.bind(null, filters, "edit")} />
        </CompanyDialog>
      ) : drop ? (
        <CompanyDialog title="Drop member?" name={drop.name} returnTo={pageHref(page)} confirm>
          <form className="workspace-form" action={updateCompanyFromList.bind(null, filters, "drop")}>
            <RecordKey record={drop} />
            <p>
              This sets membership to <strong>Inactive</strong>. Contacts, registrations and QuickBooks links stay
              in place.
            </p>
            <p>You can reactivate this membership later using Edit member.</p>
            <EditorActions name="confirm" value="drop" danger>
              Drop member
            </EditorActions>
          </form>
        </CompanyDialog>
      ) : null}
      <Panel>
        <form className="workspace-form workspace-filter" method="get" action="/staff/crm">
          <label>
            Find company or contact
            <input
              name="q"
              defaultValue={q}
              placeholder="Name, alias, email, USDOT or member number"
              maxLength={160}
            />
          </label>
          <label>
            Membership status
            <select name="status" defaultValue={status}>
              <option value="">All statuses</option>
              {memberStatuses.map((value) => (
                <option value={value} key={value}>
                  {value[0].toUpperCase() + value.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <button className="workspace-button">Search</button>
          {(q || status) && <Link href="/staff/crm">Clear filters</Link>}
        </form>
        {rows.length ? (
          <div className="workspace-table-wrap">
            <table className="workspace-table staff-records company-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Member number</th>
                  <th>Status</th>
                  <th>Type</th>
                  <th>Contacts</th>
                  <th className="company-actions">
                    <span className="workspace-sr">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((company) => (
                  <tr key={company.id}>
                    <th scope="row">
                      <Link href={"/staff/crm/" + company.id}>{company.name}</Link>
                      {(company.city || company.region) && (
                        <div className="workspace-note">
                          {[company.city, company.region].filter(Boolean).join(", ")}
                        </div>
                      )}
                    </th>
                    <td data-label="Member number">{company.member_number || "—"}</td>
                    <td data-label="Status" className="workspace-status">
                      {company.member_status}
                    </td>
                    <td data-label="Type">{company.member_type || "—"}</td>
                    <td data-label="Contacts">{company.contact_count}</td>
                    <td className="company-actions">
                      <RowActions
                        name={company.name}
                        actions={[
                          {
                            label: ["prospect", "non-member"].includes(company.member_status)
                              ? "Edit company"
                              : "Edit member",
                            icon: <Pencil size={16} />,
                            href: companyListUrl(filters, { edit: company.id }),
                          },
                          ...(canDropMember(company.member_status)
                            ? [
                                {
                                  label: "Drop member",
                                  icon: <UserRoundMinus size={16} />,
                                  href: companyListUrl(filters, { drop: company.id }),
                                  danger: true,
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>{q || status ? "No companies match these filters." : "No companies have been added yet."}</Empty>
        )}
        {(page > 1 || next) && (
          <nav className="workspace-actions workspace-subsection" aria-label="Company results">
            {page > 1 && <Link href={pageHref(page - 1)}>Previous page</Link>}
            {next && <Link href={pageHref(page + 1)}>Next page</Link>}
          </nav>
        )}
      </Panel>
    </>
  );
}
