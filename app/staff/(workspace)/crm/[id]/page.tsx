import Link from "next/link";
import { notFound } from "next/navigation";
import { companyDetails } from "../../../../../src/staff/crm";
import { isUuid } from "../../../../../src/staff/fields";
import { requireStaff } from "../../../../../src/staff/guard";
import { Back, Empty, Notice, PageHeader, Panel } from "../../components";
import { CompanyLinks } from "./links";
import { CompanyForm, ContactForm } from "../forms";

export default async function CompanyPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; customer?: string }> }) {
  await requireStaff();
  const [{ id }, { notice,customer }] = await Promise.all([params, searchParams]);
  if (!isUuid(id)) notFound();
  const { company, contacts, registrations } = await companyDetails(id);
  if (!company) notFound();
  return <>
    <Back href="/staff/crm">Companies</Back>
    <PageHeader title={company.name} description={[company.member_type, company.member_status, company.member_number].filter(Boolean).join(" · ")} />
    <Notice code={notice} />
    <details><summary>Company and membership details</summary><CompanyForm company={company} /></details>
    <CompanyLinks company={company} query={customer} />
    <Panel title="Contacts">
      <details><summary>Add a contact</summary><ContactForm company={id} /></details>
      {contacts.length ? contacts.map((contact) => <details key={contact.id}>
        <summary>{contact.first_name} {contact.last_name}{contact.is_primary && contact.active ? " · Primary" : ""}{contact.active ? "" : " · Inactive"}</summary>
        <ContactForm company={id} contact={contact} />
      </details>) : <Empty>No contacts yet.</Empty>}
    </Panel>
    <Panel title="Event registrations">
      {registrations.length ? <div className="workspace-table-wrap"><table className="workspace-table staff-records">
        <thead><tr><th>Event</th><th>Registrant</th><th>Quantity</th><th>Status</th></tr></thead>
        <tbody>{registrations.map((registration, index) => <tr key={registration.event_id + ":" + index}>
          <th scope="row"><Link href={"/staff/events/" + registration.event_id + "/registrations"}>{registration.title}</Link></th>
          <td data-label="Registrant">{registration.purchaser_name}</td><td data-label="Quantity">{registration.units}</td><td data-label="Status" className="workspace-status">{registration.status}</td>
        </tr>)}</tbody>
      </table></div> : <Empty>No registrations linked to this company.</Empty>}
    </Panel>
  </>;
}
