type InvoiceReference = {
  realmId: string;
  invoiceId: string;
  customerId: string;
};

type ObservedInvoice = InvoiceReference & {
  currency: string;
  totalCents: number;
  balanceCents: number;
};

type PaymentAllocation = {
  paymentId: string;
  realmId: string;
  invoiceId: string;
  customerId: string;
  currency: string;
  appliedCents: number;
};

// These inputs must come from a server-side read. Each allocation is the sum of
// the current payment's lines linked to the specific invoice being checked.
export function reconcileInvoice(
  expected: InvoiceReference & { totalCents: number },
  invoice: ObservedInvoice,
  allocations: readonly PaymentAllocation[],
): "unpaid" | "partially_paid" | "paid" | "needs_review" {
  const { totalCents, balanceCents, currency } = invoice;
  if (
    invoice.realmId !== expected.realmId ||
    invoice.invoiceId !== expected.invoiceId ||
    invoice.customerId !== expected.customerId ||
    currency !== "USD" ||
    !Number.isSafeInteger(totalCents) ||
    !Number.isSafeInteger(balanceCents) ||
    totalCents <= 0 ||
    totalCents !== expected.totalCents ||
    balanceCents < 0 ||
    balanceCents > totalCents
  ) {
    return "needs_review";
  }

  let appliedCents = 0;
  const seenPaymentIds = new Set<string>();
  for (const allocation of allocations) {
    if (
      allocation.realmId !== expected.realmId ||
      allocation.invoiceId !== expected.invoiceId ||
      allocation.customerId !== expected.customerId ||
      allocation.currency !== currency ||
      !allocation.paymentId ||
      seenPaymentIds.has(allocation.paymentId) ||
      !Number.isSafeInteger(allocation.appliedCents) ||
      allocation.appliedCents <= 0
    ) {
      return "needs_review";
    }
    seenPaymentIds.add(allocation.paymentId);
    appliedCents += allocation.appliedCents;
  }

  if (appliedCents !== totalCents - balanceCents) return "needs_review";
  if (balanceCents === 0) return "paid";
  return appliedCents > 0 ? "partially_paid" : "unpaid";
}
