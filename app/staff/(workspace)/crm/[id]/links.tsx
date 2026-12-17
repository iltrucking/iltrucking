import { requireStaff } from "../../../../../src/staff/guard";
import { permits } from "../../../../../src/staff/access";
import { database } from "../../../../../src/database";
import type { Company } from "../../../../../src/staff/crm";
import { Editor } from "../../editor";
import { Panel, RecordKey } from "../../components";
import { companyLinkAction } from "../../mutations";

export async function CompanyLinks({ company, query }: { company: Company; query?: string }) {
  const finance = permits((await requireStaff()).role, "accounting");
  const sql = database();
  const term = typeof query === "string" ? query.slice(0,120).trim() : company.name;
  const [aliases, customers] = await Promise.all([
    sql.query("select id,name from public.ita_company_aliases where company_id=$1 order by name",[company.id]),
    finance ? sql.query(`select q.*,c.name as linked from public.ita_qbo_customers q left join public.ita_companies c on c.customer_id=q.id
      where (q.id=$1 or ($1::text is null and q.active and (q.name ilike '%'||$2||'%' or q.id=$2
        or public.ita_company_key(q.name)=public.ita_company_key($2))))
      order by q.name,q.id limit 20`,[company.customer_id,term]) : [],
  ]);
  return <Panel>
    <div className="record-heading">
      <div><h2>Company matching</h2><p>{aliases.length?aliases.map(row=>row.name).join(", "):"No aliases"}{finance && <> · {company.customer_id?"QuickBooks sandbox #"+company.customer_id:"No QuickBooks link"}</>}</p></div>
      <Editor title="Company matching" subtitle={company.name} trigger="Manage matches" initial={query!==undefined}>
      <section>
        <h3>Approved aliases</h3>
        <p className="workspace-note">Alternate names help reviewers. They stay private.</p>
        {aliases.map(row=><form action={companyLinkAction} className="workspace-actions workspace-subsection" key={row.id}>
          <RecordKey record={company} /><input type="hidden" name="alias_id" value={row.id} />
          <strong>{row.name}</strong><button name="intent" value="remove" className="workspace-quiet">Remove</button>
        </form>)}
        <form className="workspace-form workspace-subsection" action={companyLinkAction}>
          <RecordKey record={company} /><label>Alternate name<input name="alias" required maxLength={180}/></label>
          <div><button name="intent" value="alias" className="workspace-button workspace-secondary">Add alias</button></div>
        </form>
      </section>
      {finance && <section>
        <h3>QuickBooks sandbox</h3>
        <p className="workspace-note">Link an existing customer for invoice previews. Changes are local to ITA.</p>
        {!company.customer_id && <form method="get" className="workspace-form workspace-subsection">
          <label>Find a customer<input name="customer" defaultValue={term} maxLength={120}/></label>
          <div><button className="workspace-button workspace-secondary">Search catalog</button></div>
        </form>}
        {customers.length ? <form action={companyLinkAction} className="workspace-form workspace-subsection">
          <RecordKey record={company} />
          {company.customer_id ? <strong>{customers[0].name} · #{company.customer_id}{!customers[0].active && " · Inactive"}</strong> :
            <label>Customer<select name="customer" defaultValue="" required>
              <option value="">Choose a verified match</option>
              {customers.map(row=><option key={row.id} value={row.id} disabled={!!row.linked}>
                {row.name} · {row.city} {row.region} · #{row.id} {row.linked && " · Linked to "+row.linked}
              </option>)}
            </select></label>}
          <label className="workspace-check"><input type="checkbox" name="verified" required />I verified this customer and company</label>
          <div><button name="intent" className="workspace-button" value={company.customer_id ? "unlink":"map"}>{company.customer_id?"Unlink locally":"Link customer"}</button></div>
        </form> : <p className="workspace-help">No match in the local sandbox catalog. Try a shorter name or refresh the catalog.</p>}
      </section>}
      </Editor>
    </div>
  </Panel>;
}
