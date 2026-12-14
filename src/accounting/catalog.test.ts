import assert from "node:assert/strict";
import test from "node:test";
import { readCatalog } from "./catalog.ts";
import { previewInvoice } from "./preview.ts";

test("sandbox catalog is read-only, paginates companies and excludes individuals, jobs and unmapped products", async () => {
  const requests:string[] = [];
  const catalog = await readCatalog("123","fixture",async (input,options)=>{
    const url = new URL(String(input));
    assert.equal(url.origin,"https://sandbox-quickbooks.api.intuit.com");
    assert.equal(url.pathname,"/v3/company/123/query");
    assert.equal(options?.method,"GET");
    assert.equal(options?.redirect,"error");
    const query = url.searchParams.get("query")!;
    requests.push(query);
    const first = Array.from({length:500},(_,index)=>({Id:String(index+1),Active:true,DisplayName:"Person"}));
    if (query.includes("Customer")) return Response.json({QueryResponse:{Customer:query.includes("501")?[
      {Id:"501",Active:true,DisplayName:"Triple G",CompanyName:"Triple G",BillAddr:{City:"Joliet"}},
      {Id:"502",Active:true,DisplayName:"Job A",CompanyName:"Triple G",Job:true},
    ]:first}});
    if (query.includes("Account")) return Response.json({QueryResponse:{Account:[
      {Id:"5",Active:true,Name:"Revenue",AccountType:"Income"},{Id:"6",Active:true,Name:"Bank",AccountType:"Bank"},
    ]}});
    return Response.json({QueryResponse:{Item:[
      {Id:"10",Active:true,Name:"Seat",IncomeAccountRef:{value:"5"}},
      {Id:"11",Active:true,Name:"Wrong",IncomeAccountRef:{value:"6"}},
    ]}});
  });
  assert.equal(requests.length,4);
  assert.deepEqual(catalog.companies,[{id:"501",name:"Triple G",city:"Joliet",region:""}]);
  assert.equal(catalog.items.length,1);
  assert.equal(catalog.items[0].income_name,"Revenue");
  await assert.rejects(readCatalog("abc","fixture"),/realm/);
  await assert.rejects(readCatalog("123","fixture",async()=>Response.json({}, {status:401})),/401/);
});

test("preview preserves two registration prices and blocks customer, item or total mismatches",()=>{
  const order = {id:"00112233-4455-4677-8899-aabbccddeeff",billing_email:"buyer@example.org",total_cents:"35000",
    customer_id:"55",customer_name:"Sample",cancelled_at:null};
  const line = {booked_kind:"attendee",units:2,unit_price_cents:10000,item_id:"1",income_id:"41",item:"Admission",income:"Registration"};
  const lines=[line,{...line,units:1,unit_price_cents:15000,item_id:"2"},{...line,unit_price_cents:0}];
  const result = previewInvoice(order,lines,"practice");
  const payload = JSON.parse(result.prepared!.body);
  assert.equal(result.prepared!.subtotalCents,35000);
  assert.deepEqual(payload.Line.map((l:{Amount:number})=>l.Amount),[200,150]);
  assert.equal(payload.Line[1].SalesItemLineDetail.ItemRef.value,"2");
  assert.ok(previewInvoice({...order,customer_id:null},lines,"practice").reason);
  assert.ok(previewInvoice({...order,total_cents:"999"},lines,"practice").reason);
  assert.ok(previewInvoice(order,[{...line,income:null}],"practice").reason);
  assert.ok(previewInvoice({...order,cancelled_at:"today"},lines,"practice").reason);
});
