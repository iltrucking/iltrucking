import { Editor,EditorActions } from "../../editor";
import Link from "next/link";
import { notFound } from "next/navigation";
import { database } from "../../../../../src/database";
import { previewInvoice } from "../../../../../src/accounting/preview";
import { isUuid } from "../../../../../src/staff/fields";
import { permits } from "../../../../../src/staff/access";
import { requireStaff } from "../../../../../src/staff/guard";
import { orderById, orderLines, usd } from "../../../../../src/staff/orders";
import { Back, Notice, PageHeader, Panel } from "../../components";
import { cancelOrderAction } from "../../mutations";

export default async function OrderDetail({ params,searchParams }: {
  params: Promise<{id:string}>; searchParams:Promise<{notice?:string}>;
}) {
  const user = await requireStaff();
  const finance = permits(user.role, "accounting");
  const {id} = await params;
  if (!isUuid(id)) notFound();
  const [order,lines,[catalog]] = await Promise.all([orderById(id,finance),orderLines(id,finance),finance ? database().query("select realm from public.ita_qbo_catalog",[]) : []]);
  if (!order) notFound();
  const preview = finance ? previewInvoice(order,lines,catalog?.realm ?? "") : null;
  return <>
    <Back href="/staff/orders">Orders</Back>
    <PageHeader title={"Order #"+id.slice(0,8).toUpperCase()} description={order.title+" · "+order.created}
      actions={<Link className="workspace-button" href={"/staff/events/"+order.event_id+"/registrations"}>Event roster</Link>} />
    <Notice code={(await searchParams).notice} />
    <Panel>
      <div className="review-header"><div>
        <span className="staff-overline">{order.cancelled_at?"Cancelled":order.payment==="free"?"Free order":"Practice payment"}</span>
        <h2>{order.name || order.submitted_name}</h2>
        <p className="workspace-note">Entered as {order.submitted_name} · {order.city}, {order.region}</p>
      </div>
      {order.company_id ? <Link href={"/staff/crm/"+order.company_id}>Company details</Link> :
        !order.cancelled_at && <Link href={"/staff/review?order="+id}>Review company</Link>}</div>
      <div className="review-details"><div><small>Purchaser</small>{order.purchaser_name} · {order.purchaser_email}</div>
        {finance && <div><small>Billing email</small>{order.billing_email}</div>}
      </div>
    </Panel>
    <Panel title="Order items">
      <div className="workspace-table-wrap"><table className="workspace-table staff-records">
        <thead><tr><th>Registration</th>{finance && <><th>Product / service</th><th>Income account</th></>}<th>Seats</th><th>Units</th><th>Price</th><th>Amount</th></tr></thead>
        <tbody>{lines.map((line,i)=><tr key={i}>
          <th scope="row">{line.booked_name}</th>{finance && <><td data-label="Product / service">{line.item ?? "—"}</td><td data-label="Income account">{line.income ?? "—"}</td></>}
          <td data-label="Seats">{line.units*line.seats_per_unit}</td><td data-label="Units">{line.units}</td>
          <td data-label="Price">{usd(line.unit_price_cents)}</td><td data-label="Amount">{usd(line.units*line.unit_price_cents)}</td>
        </tr>)}</tbody>
        <tfoot><tr><th colSpan={finance?6:4}>Order total</th><th>{usd(order.total_cents)}</th></tr></tfoot>
      </table></div>
    </Panel>
    {preview && <Panel title="QuickBooks invoice preview">
      <p className="workspace-help">Local preview only. No invoice or payment has been sent to QuickBooks.</p>
      {preview.reason ? <p className="workspace-subsection">{preview.reason}</p> : <div className="record-line workspace-subsection">
        <strong>{order.customer_name} · {usd(preview.prepared!.subtotalCents)}</strong>
        <Editor title="Invoice data" subtitle={order.customer_name??undefined} trigger="View invoice data" action="view">
        <pre style={{overflow:"auto"}}>{JSON.stringify(JSON.parse(preview.prepared!.body),null,2)}</pre>
      </Editor></div>}
    </Panel>}
    {!order.cancelled_at&&<Panel><div className="record-heading">
      <div><h2>Cancel registration</h2><p>Releases every seat and item in this order.</p></div>
      <Editor title="Cancel registration" trigger="Cancel order" action="danger" subtitle={order.name??order.submitted_name}>
      <form className="workspace-form" action={cancelOrderAction}>
        <input type="hidden" name="order_id" value={id}/>
        <label className="workspace-check"><input type="checkbox" name="verified" required />Release all seats and items for this order</label>
        <EditorActions danger cancelLabel="Keep order">Confirm cancellation</EditorActions>
      </form>
    </Editor></div></Panel>}
  </>;
}
