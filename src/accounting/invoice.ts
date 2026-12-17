export type SaleCategory = "registration" | "sponsorship" | "exhibitor";

type Customer = {
  id: string;
  kind: "company" | "individual";
  active: boolean;
  confirmedAliases: readonly string[];
};

type Item = {
  id: string;
  incomeAccountId: string;
  active: boolean;
  defaultRateCents: number;
};

type Account = { id: string; active: boolean };

export type Catalog = {
  realmId: string;
  customers: readonly Customer[];
  items: readonly Item[];
  accounts: readonly Account[];
};

type Billing = {
  kind: Customer["kind"];
  email: string;
} & ({ customerId: string; alias?: never } | { alias: string; customerId?: never });

export type EventOrder = {
  id: string;
  billing: Billing;
  lines: readonly { category: SaleCategory; quantity: number; itemId?: string; unitPriceCents?: number; incomeAccountId?: string }[];
};
export type EventItemMappings = Partial<Record<SaleCategory, string>>;

function normalizeAlias(alias: string): string {
  return alias.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

function resolveBillingCustomer(billing: Billing, customers: readonly Customer[]): Customer {
  const alias = normalizeAlias(billing.alias ?? "");
  const matches = customers.filter((customer) =>
    billing.customerId !== undefined
      ? customer.id === billing.customerId
      : alias !== "" && customer.confirmedAliases.some((value) => normalizeAlias(value) === alias),
  );

  const customer = matches[0];
  if (matches.length !== 1 || !customer.active || customer.kind !== billing.kind) {
    throw new Error("Billing customer needs a confirmed, active QuickBooks mapping.");
  }
  return customer;
}

function dollars(cents: number): number {
  const amount = cents / 100;
  if (!Number.isSafeInteger(cents) || cents <= 0 || Math.round(amount * 100) !== cents) {
    throw new Error("Invoice amounts must be positive and representable in cents.");
  }
  return amount;
}

export function invoiceBody(customerId:string,email:string,lines:readonly {itemId:string;amountCents:number;unitPriceCents:number;quantity:number}[]){
  return JSON.stringify({
    CustomerRef: { value: customerId },
    BillEmail: { Address: email },
    AllowOnlineCreditCardPayment: true,
    AllowOnlineACHPayment: true,
    Line: lines.map((line) => ({
      DetailType: "SalesItemLineDetail",
      Amount: dollars(line.amountCents),
      SalesItemLineDetail: {
        ItemRef: { value: line.itemId },
        Qty: line.quantity,
        UnitPrice: dollars(line.unitPriceCents),
      },
    })),
  });
}

export function prepareEventInvoice(order: EventOrder, mappings: EventItemMappings, catalog: Catalog) {
  if (!/^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(order.id)) {
    throw new Error("Invoice preparation requires a stable order UUID.");
  }
  if (!catalog.realmId.trim() || order.lines.length === 0) {
    throw new Error("An invoice needs a QuickBooks company and at least one selected line.");
  }

  const email = order.billing.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("An online invoice needs a valid billing email.");
  }
  const customer = resolveBillingCustomer(order.billing, catalog.customers);

  const lines = order.lines.map(({ category, quantity, itemId, incomeAccountId, unitPriceCents }) => {
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new Error("Line quantities must be positive whole numbers.");
    }
    const item = catalog.items.find((entry) => entry.id === (itemId ?? mappings[category]));
    if (!item?.active || (incomeAccountId !== undefined && item.incomeAccountId !== incomeAccountId) || !catalog.accounts.some((account) => account.id === item.incomeAccountId && account.active)) {
      throw new Error(`The ${category} mapping needs an active QuickBooks item and income account.`);
    }

    const rate = unitPriceCents ?? item.defaultRateCents;
    dollars(rate);
    return {
      category,
      itemId: item.id,
      incomeAccountId: item.incomeAccountId,
      quantity,
      unitPriceCents: rate,
      amountCents: quantity * rate,
    };
  });

  const subtotalCents = lines.reduce((sum, line) => sum + line.amountCents, 0);
  dollars(subtotalCents);
  return {
    realmId: catalog.realmId,
    requestId: `ita-invoice-${order.id.toLowerCase()}`,
    customerId: customer.id,
    subtotalCents,
    lines,
    // Persist this exact body with the operation before sending it to QuickBooks.
    body: invoiceBody(customer.id,email,lines),
  };
}
