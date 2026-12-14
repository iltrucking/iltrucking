import { memberStatuses } from "../../../../src/staff/fields";
import type { Company, Contact } from "../../../../src/staff/crm";
import { RecordKey } from "../components";
import { saveCompanyAction, saveContactAction } from "../mutations";

export function CompanyForm({ company }: { company?: Company }) {
  return <form className="workspace-form" action={saveCompanyAction}>
    <RecordKey record={company} />
    <label>Company name<input name="name" defaultValue={company?.name} maxLength={180} required /></label>
    <div className="workspace-grid">
      <label>USDOT number<input name="usdot" maxLength={10} inputMode="numeric" pattern="[1-9][0-9]{0,9}" defaultValue={company?.usdot ?? ""} /></label>
      <label>Member number<input name="member_number" defaultValue={company?.member_number ?? ""} maxLength={60} /></label>
      <label>Membership type<input name="member_type" defaultValue={company?.member_type} maxLength={80} /></label>
      <label>Status<select name="member_status" defaultValue={company?.member_status ?? "prospect"}>
        {memberStatuses.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}
      </select></label>
      <label>Renewal date<input type="date" name="renewal_date" defaultValue={company?.renewal_date ?? ""} /></label>
      <label>Company email<input type="email" name="email" defaultValue={company?.email} maxLength={254} /></label>
      <label>Phone<input type="tel" name="phone" defaultValue={company?.phone} maxLength={50} /></label>
      <label>Website<input type="url" name="website" defaultValue={company?.website} maxLength={2000} /></label>
      <label>Street address<input name="street" defaultValue={company?.street} maxLength={240} /></label>
      <label>City<input name="city" defaultValue={company?.city} maxLength={120} /></label>
      <label>State or region<input name="region" defaultValue={company?.region} maxLength={80} /></label>
      <label>Postal code<input name="postal_code" defaultValue={company?.postal_code} maxLength={30} /></label>
    </div>
    <label className="workspace-check"><input name="listed" type="checkbox" defaultChecked={company?.listed ?? false} />
      Show this company’s name, city and state in public registration search</label>
    <label>Internal notes<textarea name="notes" defaultValue={company?.notes} maxLength={6000} rows={4} /></label>
    <div className="workspace-actions"><button className="workspace-button">{company ? "Save company" : "Add company"}</button></div>
  </form>;
}

export function ContactForm({ company, contact }: { company: string; contact?: Contact }) {
  return <form className="workspace-form" action={saveContactAction}>
    <RecordKey record={contact} />
    <input type="hidden" name="company_id" value={company} />
    <div className="workspace-grid">
      <label>First name<input name="first_name" defaultValue={contact?.first_name} maxLength={100} required /></label>
      <label>Last name<input name="last_name" defaultValue={contact?.last_name} maxLength={100} required /></label>
      <label>Job title<input name="job_title" defaultValue={contact?.job_title} maxLength={100} /></label>
      <label>Email<input type="email" name="email" defaultValue={contact?.email} maxLength={254} /></label>
      <label>Phone<input name="phone" type="tel" defaultValue={contact?.phone} maxLength={50} /></label>
    </div>
    <label className="workspace-check"><input type="checkbox" name="is_primary" defaultChecked={contact?.is_primary} /> Primary contact</label>
    <label className="workspace-check"><input type="checkbox" name="active" defaultChecked={contact?.active ?? true} /> Active</label>
    <div className="workspace-actions"><button className="workspace-button">{contact ? "Save contact" : "Add contact"}</button></div>
  </form>;
}
