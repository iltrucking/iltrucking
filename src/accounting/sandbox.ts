import {sandboxRequest} from "./transport.ts";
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

  const response = await sandboxRequest({type:"invoice",saved:operation},accessToken,request);

  if (!response.ok) throw new Error(`QuickBooks sandbox invoice request returned HTTP ${response.status}.`);
  const data: { Invoice?: { Id?: unknown; CustomerRef?: { value?: unknown } } } = await response.json();
  const invoice = data?.Invoice;
  if (typeof invoice?.Id !== "string" || !invoice.Id.trim() || invoice.CustomerRef?.value !== operation.customerId) {
    throw new Error("QuickBooks sandbox did not confirm an invoice for the expected billing customer.");
  }
  return { invoiceId: invoice.Id };
}
