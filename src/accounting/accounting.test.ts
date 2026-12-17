import assert from "node:assert/strict";
import test from "node:test";
import { prepareEventInvoice } from "./invoice.ts";
import type { Catalog, EventItemMappings, EventOrder } from "./invoice.ts";
import { reconcileInvoice } from "./reconcile.ts";
import { sandboxRequest } from "./transport.ts";
import { submitSandboxInvoice } from "./sandbox.ts";

const catalog: Catalog = {
  realmId: "10000000",
  customers: [{ id: "77", kind: "company", active: true, confirmedAliases: ["Prairie Freight LLC"] }],
  items: [
    { id: "9", incomeAccountId: "51", active: true, defaultRateCents: 15125 },
    { id: "10", incomeAccountId: "52", active: true, defaultRateCents: 72000 },
    { id: "11", incomeAccountId: "53", active: true, defaultRateCents: 26000 },
  ],
  accounts: ["51", "52", "53"].map((id) => ({ id, active: true })),
};

const mappings: EventItemMappings = { registration: "9", sponsorship: "10", exhibitor: "11" };
const order: EventOrder = {
  id: "00112233-4455-4677-8899-aabbccddeeff",
  billing: { kind: "company", alias: " Prairie   Freight LLC ", email: "billing@example.com" },
  lines: [
    { category: "registration", quantity: 2 },
    { category: "sponsorship", quantity: 1 },
    { category: "exhibitor", quantity: 1 },
  ],
};

test("prepares one invoice with the mapped customer, all three fee items, and card and ACH enabled", () => {
  const operation = prepareEventInvoice(order, mappings, catalog);
  assert.equal(operation.subtotalCents, 128250);
  assert.deepEqual(operation.lines.map((line) => line.incomeAccountId), ["51", "52", "53"]);
  const invoice = JSON.parse(operation.body);
  assert.deepEqual(invoice.CustomerRef, { value: "77" });
  assert.deepEqual(invoice.BillEmail, { Address: "billing@example.com" });
  assert.equal(invoice.AllowOnlineCreditCardPayment, true);
  assert.equal(invoice.AllowOnlineACHPayment, true);
  assert.deepEqual(invoice.Line, [
    { DetailType: "SalesItemLineDetail", Amount: 302.5, SalesItemLineDetail: { ItemRef: { value: "9" }, Qty: 2, UnitPrice: 151.25 } },
    { DetailType: "SalesItemLineDetail", Amount: 720, SalesItemLineDetail: { ItemRef: { value: "10" }, Qty: 1, UnitPrice: 720 } },
    { DetailType: "SalesItemLineDetail", Amount: 260, SalesItemLineDetail: { ItemRef: { value: "11" }, Qty: 1, UnitPrice: 260 } },
  ]);
});

test("requires a confirmed mapping when a billing alias is ambiguous", () => {
  const another = { ...catalog.customers[0], id: "78" };
  const withDuplicate = { ...catalog, customers: [...catalog.customers, another] };
  assert.throws(() => prepareEventInvoice(order, mappings, withDuplicate), /confirmed/);
  const mapped: EventOrder = { ...order, billing: { kind: "company", customerId: "77", email: "billing@example.com" } };
  assert.equal(prepareEventInvoice(mapped, mappings, withDuplicate).customerId, "77");
});

test("supports personal billing through an explicit individual mapping", () => {
  const billing: EventOrder["billing"] = { kind: "individual", customerId: "78", email: "payer@example.com" };
  const personalOrder = { ...order, billing };
  assert.throws(() => prepareEventInvoice(personalOrder, mappings, catalog), /confirmed/);
  const individual = { id: "78", kind: "individual" as const, active: true, confirmedAliases: [] };
  assert.equal(prepareEventInvoice(personalOrder, mappings, { ...catalog, customers: [...catalog.customers, individual] }).customerId, "78");
});

test("blocks inactive mappings and fractional quantities", () => {
  const inactive = { ...catalog, accounts: catalog.accounts.map((account) => ({ ...account, active: account.id !== "52" })) };
  assert.throws(() => prepareEventInvoice(order, mappings, inactive), /sponsorship mapping/);
  assert.throws(() => prepareEventInvoice(order, { ...mappings, sponsorship: "missing" }, catalog), /sponsorship mapping/);
  assert.throws(
    () => prepareEventInvoice({ ...order, lines: [{ category: "registration", quantity: 1.5 }] }, mappings, catalog),
    /whole numbers/,
  );
});

test("resends the saved body and request ID after a simulated lost invoice response", async () => {
  const saved = JSON.parse(JSON.stringify(prepareEventInvoice(order, mappings, catalog)));
  const requests = new Map<string, string>();
  const sandbox: typeof fetch = async (input, options) => {
    const url = new URL(String(input));
    assert.equal(url.origin, "https://sandbox-quickbooks.api.intuit.com");
    assert.equal(url.pathname, "/v3/company/10000000/invoice");
    assert.equal(options?.method, "POST");
    assert.equal(options?.redirect, "error");
    const key = url.searchParams.get("requestid")!;
    assert.equal(key, `ita-invoice-${order.id}`);
    const body = String(options?.body);
    if (!requests.has(key)) {
      requests.set(key, body);
      throw new Error("Connection dropped after fixture accepted invoice.");
    }
    assert.equal(requests.get(key), body);
    return Response.json({ Invoice: { Id: "41", CustomerRef: { value: "77" } } });
  };
  await assert.rejects(submitSandboxInvoice(saved, "test-only", sandbox), /Connection dropped/);
  assert.deepEqual(await submitSandboxInvoice(saved, "test-only", sandbox), { invoiceId: "41" });
  assert.equal(requests.size, 1);
});

test("sandbox transport rejects unapproved actions, altered invoices and arbitrary catalog queries before sending",async()=>{
  let called=false;
  const offline:typeof fetch = async()=>{called=true;throw new Error("Unexpected network call");};
  const saved=prepareEventInvoice(order,mappings,catalog);
  for(const attempt of [
    {...saved, requestId:"unrelated"},
    {...saved, body:JSON.stringify({...JSON.parse(saved.body),Id:"42",SyncToken:"0"})},
    {...saved,subtotalCents:saved.subtotalCents+1},
    {...saved,realmId:"bad-realm"},
  ])await assert.rejects(submitSandboxInvoice(attempt,"test-only",offline));
  for(const request of [{type:"catalog",realm:"1",entity:"Payment",start:1},{type:"refund",realm:"1"}])
    assert.throws(()=>sandboxRequest(request as never,"test-only",offline),/Unsupported/);
  assert.equal(called,false);
});

test("rejects a successful sandbox response with the wrong billing customer", async () => {
  const sandbox: typeof fetch = async () => Response.json({ Invoice: { Id: "41", CustomerRef: { value: "78" } } });
  await assert.rejects(submitSandboxInvoice(prepareEventInvoice(order, mappings, catalog), "test-only", sandbox), /expected billing customer/);
});

const invoice = { realmId: "10000000", invoiceId: "41", customerId: "77", currency: "USD", totalCents: 128250, balanceCents: 0 };
const allocation = { realmId: invoice.realmId, invoiceId: invoice.invoiceId, customerId: invoice.customerId, currency: "USD", paymentId: "301", appliedCents: invoice.totalCents };

test("uses server-side invoice allocations to distinguish unpaid, partial, and paid balances", () => {
  assert.equal(reconcileInvoice(invoice, { ...invoice, balanceCents: invoice.totalCents }, []), "unpaid");
  assert.equal(reconcileInvoice(invoice, { ...invoice, balanceCents: 28250 }, [{ ...allocation, appliedCents: 100000 }]), "partially_paid");
  assert.equal(reconcileInvoice(invoice, invoice, [allocation]), "paid");
});

test("flags a closed balance without payments, wrong invoice links, changed totals, and duplicate evidence", () => {
  assert.equal(reconcileInvoice(invoice, invoice, []), "needs_review");
  assert.equal(reconcileInvoice(invoice, invoice, [{ ...allocation, invoiceId: "42" }]), "needs_review");
  assert.equal(reconcileInvoice(invoice, { ...invoice, totalCents: 28250 }, [{ ...allocation, appliedCents: 28250 }]), "needs_review");
  assert.equal(reconcileInvoice(invoice, invoice, [allocation, allocation]), "needs_review");
});
