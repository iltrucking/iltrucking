import { invoiceBody, type prepareEventInvoice } from "./invoice.ts";

export type Entity = "Customer" | "Account" | "Item";
type Prepared = ReturnType<typeof prepareEventInvoice>;
type Operation =
  { type: "catalog"; realm: string; entity: Entity; start: number } | { type: "invoice"; saved: Prepared };

// QuickBooks transport is available to the offline sandbox adapter only.
// Never accept a URL, generic query, arbitrary invoice JSON or verb from a page.
export function sandboxRequest(operation: Operation, token: string, request: typeof fetch) {
  if (typeof window !== "undefined" || typeof process === "undefined" || !process.versions?.node)
    throw new Error("Server-only accounting operation.");
  if (!token.trim() || /[\r\n]/.test(token)) throw new Error("Invalid sandbox token.");
  const headers: Record<string, string> = { Accept: "application/json", Authorization: "Bearer " + token };
  const realm = operation.type === "invoice" ? operation.saved.realmId : operation.realm;
  if (typeof realm !== "string" || !/^\d+$/.test(realm)) throw new Error("Invalid sandbox realm.");
  const base = "https://sandbox-quickbooks.api.intuit.com/v3/company/" + realm;
  const options = { redirect: "error" as const, headers, signal: AbortSignal.timeout(20000) };
  if (operation.type === "catalog") {
    const { entity, start } = operation;
    if (!["Customer", "Account", "Item"].includes(entity) || !Number.isSafeInteger(start) || start < 1)
      throw new Error("Unsupported catalog request.");
    const url = new URL(base + "/query");
    url.searchParams.set(
      "query",
      "SELECT * FROM " + entity + " WHERE Active = true STARTPOSITION " + start + " MAXRESULTS 500",
    );
    return request(url, { ...options, method: "GET" });
  }
  if (operation.type !== "invoice") throw new Error("Unsupported accounting operation.");
  const { requestId, customerId, body, lines, subtotalCents } = operation.saved;
  const email = JSON.parse(body)?.BillEmail?.Address;
  // Check persisted retry data against the event invoice schema. Only a new
  // invoice can be submitted. Update, void and deletion fields cannot pass.
  if (
    !/^ita-invoice-[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/.test(requestId) ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\d+$/.test(customerId) ||
    !lines.length ||
    !Number.isSafeInteger(subtotalCents) ||
    lines.some(
      (line) =>
        !["registration", "sponsorship", "exhibitor"].includes(line.category) ||
        !/^\d+$/.test(line.itemId) ||
        !/^\d+$/.test(line.incomeAccountId) ||
        !Number.isSafeInteger(line.quantity) ||
        line.quantity <= 0 ||
        line.amountCents !== line.quantity * line.unitPriceCents,
    ) ||
    lines.reduce((sum, line) => sum + line.amountCents, 0) !== subtotalCents ||
    body !== invoiceBody(customerId, email, lines)
  )
    throw new Error("Unsupported sandbox invoice.");
  const url = new URL(base + "/invoice");
  url.searchParams.set("requestid", requestId);
  headers["Content-Type"] = "application/json";
  return request(url, { ...options, method: "POST", body });
}
