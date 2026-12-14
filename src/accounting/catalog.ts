type CompanyRow = { id: string; name: string; city: string; region: string };
type ItemRow = { id: string; name: string; income_id: string; income_name: string };
export type SandboxCatalog = { realm: string; companies: CompanyRow[]; items: ItemRow[] };

type Entity = "Customer" | "Item" | "Account";
type RecordRow = {
  Id: string; Active: boolean; Name: string; DisplayName: string; CompanyName?: string;
  BillAddr?: { City?: string; CountrySubDivisionCode?: string }; Job?: boolean;
  IncomeAccountRef?: { value: string }; AccountType?: string; FullyQualifiedName?: string;
};

// Use only the sandbox query endpoint. The access token is supplied to this
// one-shot process by the operator, never accepted from an HTTP request.
export async function readCatalog(realm: string, token: string, request: typeof fetch = fetch): Promise<SandboxCatalog> {
  if (!/^\d+$/.test(realm) || !token.trim()) throw new Error("Missing sandbox realm or access token.");
  async function getRows(entity: Entity) {
    const rows: RecordRow[] = [];
    const pageSize = 500;
    const seen = new Set<string>();
    for (;;) {
      const url = new URL("https://sandbox-quickbooks.api.intuit.com/v3/company/"+realm+"/query");
      url.searchParams.set("query","SELECT * FROM "+entity+" WHERE Active = true STARTPOSITION "+(rows.length+1)+" MAXRESULTS "+pageSize);
      const res = await request(url,{method:"GET",redirect:"error",headers:{Accept:"application/json",Authorization:"Bearer "+token},
        signal:AbortSignal.timeout(20000)});
      if (!res.ok) throw new Error("Sandbox catalog request failed (HTTP "+res.status+").");
      const result = (await res.json()).QueryResponse;
      if (!result || typeof result !== "object") throw new Error("Incomplete sandbox response.");
      const page: RecordRow[] = result[entity] ?? [];
      if (!Array.isArray(page) || page.length>pageSize || (result.maxResults != null && page.length!==result.maxResults)) {
        throw new Error("Unexpected catalog page.");
      }
      for (const row of page) {
        if (!row.Id || seen.has(row.Id) || row.Active !== true) throw new Error("Inactive or repeated sandbox entry.");
        rows.push(row);
        seen.add(row.Id);
      }
      if (page.length<pageSize) return rows;
    }
  }
  const customers = await getRows("Customer");
  const accounts = await getRows("Account");
  const products = await getRows("Item");
  const income = new Map(accounts.filter(a=>a.AccountType==="Income" || a.AccountType==="Other Income")
    .map(a=>[a.Id,a.FullyQualifiedName || a.Name]));
  const companies = customers.filter(c=>!c.Job && c.CompanyName?.trim() && c.DisplayName?.trim())
    .map(c=>({id:c.Id,name:c.DisplayName,city:c.BillAddr?.City ?? "",region:c.BillAddr?.CountrySubDivisionCode ?? ""}));
  const items: ItemRow[] = [];
  for (const item of products) {
    const account = item.IncomeAccountRef?.value;
    const name = item.FullyQualifiedName || item.Name;
    if (account && income.get(account) && name) items.push({
      id:item.Id,name,income_id:account,income_name:income.get(account)!,
    });
  }
  if (!companies.length || !items.length) throw new Error("No company customers or mapped income items. Preserving previous snapshot.");
  return {realm,companies,items};
}
