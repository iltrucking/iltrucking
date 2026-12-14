import { prepareEventInvoice, type SaleCategory } from "./invoice.ts";

type PreviewLine = {
  booked_kind: string; units: number; unit_price_cents: number; item_id: string | null;
  income_id: string | null; item: string | null; income: string | null;
};

export function previewInvoice(order: {
  id: string; customer_id: string | null; customer_name: string | null; total_cents: string;
  billing_email: string; cancelled_at: string | null;
}, rows: PreviewLine[], realmId: string) {
  if (order.cancelled_at) return { reason: "Cancelled orders are excluded." };
  if (Number(order.total_cents) === 0) return { reason: "No payment is due on a free order." };
  if (!realmId || !order.customer_id || !order.customer_name) return { reason: "Link a verified, active sandbox customer to preview an invoice." };
  const billable = rows.filter(r => r.unit_price_cents > 0);
  if (billable.some(r => !r.item_id || !r.item || !r.income_id || !r.income)) {
    return { reason: "An item or income account is missing, inactive or changed. Review the mapping." };
  }
  const category = (kind:string): SaleCategory =>
    kind==="sponsorship" || kind==="exhibitor" ? kind : "registration";
  const prepared = prepareEventInvoice({
    id:order.id, billing:{ kind:"company",customerId:order.customer_id,email:order.billing_email },
    lines:billable.map(r => ({ category:category(r.booked_kind), quantity:r.units,
      itemId:r.item_id!, incomeAccountId:r.income_id!, unitPriceCents:r.unit_price_cents })),
  }, {}, {
    realmId,
    customers:[{id:order.customer_id,kind:"company",active:true,confirmedAliases:[]}],
    items:billable.map(r => ({id:r.item_id!,active:true,incomeAccountId:r.income_id!,defaultRateCents:r.unit_price_cents})),
    accounts:billable.map(r=>({id:r.income_id!,active:true})),
  });
  if (prepared.subtotalCents !== Number(order.total_cents)) return {reason:"The invoice and saved order totals differ."};
  return { prepared };
}
