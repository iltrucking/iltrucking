import type { prepareEventInvoice } from "./invoice.ts";

type PreparedInvoice = ReturnType<typeof prepareEventInvoice>;

export async function submitSandboxInvoice(
  operation: PreparedInvoice,
  accessToken: string,
  request: typeof fetch = fetch,
): Promise<{ invoiceId: string }> {
  if (!/^[0-9]+$/.test(operation.realmId) || !accessToken.trim()) {
    throw new Error("A QuickBooks sandbox realm ID and access token are required.");
  }

  const url = new URL(`https://sandbox-quickbooks.api.intuit.com/v3/company/${operation.realmId}/invoice`);
  url.searchParams.set("requestid", operation.requestId);

  const response = await request(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: operation.body,
    signal: AbortSignal.timeout(15_000),
    redirect: "error",
  });

  if (!response.ok) throw new Error(`QuickBooks sandbox invoice request returned HTTP ${response.status}.`);
  const data: { Invoice?: { Id?: unknown; CustomerRef?: { value?: unknown } } } = await response.json();
  const invoice = data?.Invoice;
  if (typeof invoice?.Id !== "string" || !invoice.Id.trim() || invoice.CustomerRef?.value !== operation.customerId) {
    throw new Error("QuickBooks sandbox did not confirm an invoice for the expected billing customer.");
  }
  return { invoiceId: invoice.Id };
}
