import Link from "next/link";
import { requireStaff } from "../../../../src/staff/guard";
import { opportunities, stages, usd } from "../../../../src/staff/orders";
import { Empty, Notice, PageHeader, Panel, RecordKey } from "../components";
import { followUpAction } from "../mutations";

export default async function Opportunities({ searchParams }: { searchParams: Promise<{
  q?: string; stage?: string; page?: string; notice?: string;
}> }) {
  await requireStaff();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0,120) : "";
  const stage = [...stages,"Due","Returning","Lapsed"].find(s => s === params.stage) ?? "";
  const page = /^\d{1,5}$/.test(params.page ?? "") ? Math.max(1,Number(params.page)) : 1;
  const all = await opportunities();
  const rows = all.filter(c => (!stage || (stage === "Due" ? c.due : stage==="Returning" ? c.events>1 :
    stage==="Lapsed" ? c.member_status==="lapsed" : c.follow_up===stage)) &&
    [c.name,c.city,c.email,c.buyer,c.last_event].join(" ").toLowerCase().includes(q.toLowerCase()));
  const pageHref = (p:number) => "/staff/opportunities?"+new URLSearchParams({q,stage,page:String(p)});
  return <>
    <PageHeader title="Membership opportunities" description="Non-members with confirmed event bookings. Follow up with new prospects and former members."
      actions={<Link className="workspace-button workspace-secondary" href="/staff/review">Review guest companies</Link>} />
    <Notice code={params.notice} />
    <div className="workspace-metrics">
      {[["Companies",all.length,""],["Multiple events",all.filter(c=>c.events>1).length,"Returning"],
        ["Lapsed members",all.filter(c=>c.member_status==="lapsed").length,"Lapsed"],
        ["Follow-ups due",all.filter(c=>c.due).length,"Due"]].map(([label,count,filter]) =>
        <Link className="workspace-metric" key={label} href={"/staff/opportunities?stage="+filter} aria-current={stage===filter?"page":undefined}>
          <span>{label}</span><strong>{count}</strong>
        </Link>)}
    </div>
    <Panel>
      <form method="get" className="workspace-form workspace-filter">
        <label>Find prospects<input name="q" defaultValue={q} placeholder="Company, city, buyer or last event" maxLength={120} /></label>
        <label>Filter<select name="stage" defaultValue={stage}>
          <option value="">All prospects</option>
          {[...stages,"Returning","Lapsed","Due"].map(s=><option key={s}>{s}</option>)}
        </select></label>
        <button className="workspace-button">Apply</button>
        {(stage || q) && <Link href="/staff/opportunities">Clear</Link>}
      </form>
      <div className="workspace-counts"><strong>{rows.length} companies</strong>
        <span>{usd(rows.reduce((sum,r)=>sum+Number(r.value_cents),0))} in bookings</span>
        <span>Booked value excludes cancellations and waitlists. It does not measure collections.</span>
      </div>
      {!!rows.length && <div className="workspace-table-wrap"><table className="workspace-table opportunity-table">
        <thead><tr><th>Company</th><th>Latest buyer</th><th>Events booked</th><th>Attended</th><th>Booked value</th><th>Follow-up</th></tr></thead>
        <tbody>{rows.slice((page-1)*25,page*25).map(r=><tr key={r.id}>
          <th scope="row"><Link href={"/staff/crm/"+r.id}>{r.name}</Link><div className="workspace-status workspace-note">{r.member_status} · {r.city}</div></th>
          <td>{r.buyer}<div className="workspace-note">{r.email}</div></td>
          <td><strong>{r.events}</strong><div className="workspace-note">{r.last_event}</div></td>
          <td>{r.attended}<div className="workspace-note">by check-in</div></td>
          <td><strong>{usd(r.value_cents)}</strong><div className="workspace-note">{r.seats} seats</div></td>
          <td><details className="follow-editor"><summary><span className={r.due ? "staff-pill attention":"staff-pill"}>{r.follow_up}</span>
            {r.follow_date && <div className="workspace-note">{r.follow_date}</div>}</summary>
            <form className="workspace-form" action={followUpAction}>
              <RecordKey record={r} />
              <label>Stage<select name="stage" defaultValue={r.follow_up}>{stages.map(s=><option key={s}>{s}</option>)}</select></label>
              <label>Next follow-up<input type="date" name="follow_date" defaultValue={r.follow_date ?? ""} /></label>
              <label>Internal note<textarea name="note" maxLength={2000} rows={3} defaultValue={r.follow_note} /></label>
              <button className="workspace-button">Save follow-up</button>
            </form>
          </details></td>
        </tr>)}</tbody>
      </table></div>}
      {!rows.length && <Empty>There are no matching non-member bookings. Link guest orders in Company review to include them here.</Empty>}
      <div className="workspace-actions">
        {page>1 && <Link href={pageHref(page-1)}>Previous</Link>}
        {page*25<rows.length && <Link href={pageHref(page+1)}>Next</Link>}
      </div>
    </Panel>
  </>;
}
