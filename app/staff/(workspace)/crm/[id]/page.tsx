import Link from "next/link";
import { notFound } from "next/navigation";
import { companyDetails } from "../../../../../src/staff/crm";
import { isUuid } from "../../../../../src/staff/fields";
import { requireStaff } from "../../../../../src/staff/guard";
import { Back, Empty, Notice, PageHeader, Panel } from "../../components";
import { Editor } from "../../editor";
import { ActivityHistory } from "../activity";
import { CompanyLinks } from "./links";
import { CompanyForm, ContactForm } from "../forms";

export default async function CompanyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string; customer?: string }>;
}) {
  await requireStaff();
  const [{ id }, { notice, customer }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const { company, contacts, registrations, activity } = await companyDetails(id);
  if (!company) notFound();
  return (
    <>
      <Back href="/staff/crm">Companies</Back>
      <PageHeader
        title={company.name}
        description={[company.member_type, company.member_status, company.member_number]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <Editor title="Company and membership" subtitle={company.name} trigger="Edit company">
            <CompanyForm company={company} />
          </Editor>
        }
      />
      <Notice code={notice} />
      <Panel title="Company and membership">
        <dl className="company-info">
          <div>
            <dt>Company email</dt>
            <dd>{company.email || "—"}</dd>
          </div>
          <div>
            <dt>Phone</dt>
            <dd>{company.phone || "—"}</dd>
          </div>
          <div>
            <dt>USDOT number</dt>
            <dd>{company.usdot || "—"}</dd>
          </div>
          <div>
            <dt>Renews</dt>
            <dd>{company.renewal_date || "—"}</dd>
          </div>
          <div>
            <dt>Address</dt>
            <dd>
              {[company.street, company.city, company.region, company.postal_code].filter(Boolean).join(", ") ||
                "—"}
            </dd>
          </div>
          {company.website && (
            <div>
              <dt>Website</dt>
              <dd>{company.website}</dd>
            </div>
          )}
          <div>
            <dt>Registration search</dt>
            <dd>{company.listed ? "Listed" : "Private"}</dd>
          </div>
          {company.notes && (
            <div className="full">
              <dt>Internal notes</dt>
              <dd>{company.notes}</dd>
            </div>
          )}
        </dl>
      </Panel>
      {activity && (
        <Panel title="Membership activity">
          <ActivityHistory rows={activity} />
        </Panel>
      )}
      <CompanyLinks company={company} query={customer} />
      <Panel>
        <div className="record-heading">
          <h2>Contacts</h2>
          <Editor title="Add contact" subtitle={company.name} action="add">
            <ContactForm company={id} />
          </Editor>
        </div>
        {contacts.length ? (
          contacts.map((contact) => {
            const name = contact.first_name + " " + contact.last_name;
            return (
              <div className="record-line" key={contact.id}>
                <div>
                  <strong>{name}</strong>
                  {!contact.active ? (
                    <span className="tag">Inactive</span>
                  ) : (
                    contact.is_primary && <span className="tag teal">Primary</span>
                  )}
                  <p>{[contact.job_title, contact.email, contact.phone].filter(Boolean).join(" · ")}</p>
                </div>
                <Editor title="Edit contact" trigger="Edit" subtitle={name}>
                  <ContactForm company={id} contact={contact} />
                </Editor>
              </div>
            );
          })
        ) : (
          <Empty>No contacts yet.</Empty>
        )}
      </Panel>
      <Panel title="Event registrations">
        {registrations.length ? (
          <div className="workspace-table-wrap">
            <table className="workspace-table staff-records">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Registrant</th>
                  <th>Quantity</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {registrations.map((registration, index) => (
                  <tr key={registration.event_id + ":" + index}>
                    <th scope="row">
                      <Link
                        href={
                          "/staff/events/" + registration.event_id + "/registrations?booking=" + registration.id
                        }
                      >
                        {registration.title}
                      </Link>
                    </th>
                    <td data-label="Registrant">{registration.purchaser_name}</td>
                    <td data-label="Quantity">{registration.units}</td>
                    <td data-label="Status" className="workspace-status">
                      {registration.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No registrations linked to this company.</Empty>
        )}
      </Panel>
    </>
  );
}
