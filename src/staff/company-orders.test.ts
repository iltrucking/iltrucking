import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { checkoutFields } from "../events/checkout.ts";
import { companyKey, matchCompany } from "./matching.ts";

test("private evidence suggests Triple G variants without choosing a billing customer", () => {
  const company = { id: "1",name:"Triple G Enterprises, Inc.",city:"Joliet",region:"IL",aliases:["Triple G"],
    known_contact:false,usdot:"123",phone:"",email:"owner@gmail.com",customer_id:"42",member_status:"active" };
  const order = { submitted_name:"Triple G",city:"Joliet",region:"IL",phone:"",purchaser_email:"user@gmail.com",
    usdot:"124",selected_company:null };
  assert.equal(companyKey(company.name),companyKey("  TRIPLE   G Enterprises "));
  assert.equal(companyKey("Triple G Enterprises L.L.C."),companyKey(company.name));
  const hit = matchCompany(order,company);
  assert.deepEqual(hit.signals,["Approved alias","Same location","Different USDOT"]);
  assert.equal(hit.conflict,true);
  assert.equal(matchCompany({...order,submitted_name:"Tripple G Enterprises"},company).signals[0],"Similar spelling");
  assert.equal(matchCompany({...order,submitted_name:"Other Carrier"},company).include,false);
});

test("checkout requires company and location, ignores client amounts and rejects repeated items", () => {
  const form = new FormData();
  const id = randomUUID();
  for (const [name,value] of Object.entries({city:"Springfield",region:"IL",purchaser_name:"Guest",purchaser_email:"test@example.org",
    ["qty-"+id]:"2",["rev-"+id]:"3",price_cents:"1",company_id:randomUUID()})) form.set(name,value);
  assert.throws(()=>checkoutFields(form));
  form.set("company_name","   ");
  assert.throws(()=>checkoutFields(form));
  form.set("company_name","New carrier");
  const fields = checkoutFields(form);
  assert.deepEqual(fields.lines,[{id,revision:3,units:2}]);
  assert.ok(!("company_id" in fields));
  assert.equal(fields.billing_email,fields.purchaser_email);
  form.set("city","");
  assert.throws(()=>checkoutFields(form));
  form.set("city","Springfield");
  form.append("qty-"+id,"2");
  assert.throws(()=>checkoutFields(form));
});

test("practice checkout, staff decisions and catalog updates enforce order and identity boundaries", async (t) => {
  const db = new PGlite();
  t.after(()=>db.close());
  const sql = (file:string) => readFile(new URL("../../db/"+file+".sql",import.meta.url),"utf8");
  for (const file of ["001-events","002-staff-workspace","003-banner-media","004-event-registration-url","005-company-orders","008-offer-details"]) {
    await db.exec(await sql(file));
  }
  const snapshot = {realm:"555",companies:[{id:"101",name:"Test customer",city:"City",region:"IL"}],
    items:[{id:"101",name:"Registration",income_id:"42",income_name:"Revenue"}]};
  const refresh = (data:typeof snapshot) => db.query("select public.ita_refresh_catalog($1)",[JSON.stringify(data)]);
  await refresh(snapshot);
  await assert.rejects(refresh({...snapshot,realm:"888"}),{code:"23514"});
  await refresh({...snapshot,companies:[{...snapshot.companies[0],id:"202"}]});
  assert.deepEqual((await db.query("select id from ita_qbo_customers where active")).rows,[{id:"202"}]);
  await db.exec("truncate ita_qbo_catalog,ita_qbo_customers,ita_qbo_items cascade");
  await db.exec(await readFile(new URL("../../scripts/fixtures/demo.sql",import.meta.url),"utf8"));
  for (const statement of (await sql("005-company-orders")).split(/^-- statement\s*$/m)) await db.query(statement);
  const [{id:company,directory_id}] = (await db.query<{id:string;directory_id:string}>("select id,directory_id from ita_companies where customer_id='701'")).rows;
  const offers = (await db.query<{id:string;item_id:string}>("select id,item_id from ita_event_offers where price_cents>0 order by item_id")).rows;
  const lines = offers.slice(0,3).map((item,i)=>({id:item.id,units:i===0?2:1,revision:1}));
  const order = {company_name:"Triple G Enterprises Inc.",directory_id,city:"Joliet",region:"IL",phone:"",
    purchaser_name:"Taylor Guest",purchaser_email:"g@example.org",billing_email:"b@example.org",company_id:company,
    attendees:["A","B","C","D"],lines};
  const checkout = async (data:typeof order, request = randomUUID(),demo=true) =>
    (await db.query<{reference:string;total:number;payment_mode:string}>("select * from ita_checkout('practice',$1,$2,$3)",[request,JSON.stringify(data),demo])).rows[0];
  const count = async (table:string) => (await db.query<{n:number}>("select count(*)::int as n from "+table)).rows[0].n;
  const before = await count("ita_orders");
  const companiesBefore = await count("ita_companies");
  const bookingsBefore = await count("ita_registrations");
  await assert.rejects(checkout(order,randomUUID(),false),{code:"P0005"});
  await assert.rejects(checkout({...order,attendees:[...order.attendees,"overflow"]}),{code:"P0003"});
  await assert.rejects(checkout({...order,lines:[lines[0],{...lines[1],units:10}]}),{code:"P0001"});
  await assert.rejects(checkout({...order,lines:[{...lines[0],revision:99}]}),{code:"P0002"});
  assert.equal(await count("ita_orders"),before);
  assert.equal(await count("ita_registrations"),bookingsBefore);
  const request = randomUUID();
  const result = await checkout(order,request);
  assert.deepEqual(await checkout(order,request),result);
  await assert.rejects(checkout({...order,company_name:"Changed company"},request),{code:"P0004"});
  assert.equal(Number(result.total),170000);
  assert.equal(result.payment_mode,"simulated");
  assert.equal(await count("ita_orders"),before+1);
  assert.equal(await count("ita_registrations"),bookingsBefore+3);
  assert.equal(await count("ita_companies"),companiesBefore);
  assert.deepEqual((await db.query("select company_id,selected_company from ita_orders where id=$1",[result.reference])).rows,
    [{company_id:null,selected_company:company}]);
  const decide = (id:string, decision:string, target:string|null) =>
    db.query("select ita_review_order($1,$2,$3,'staff',true)",[id,decision,target]);
  await assert.rejects(decide(result.reference,"create",null),{code:"23505"});
  await decide(result.reference,"link",company);
  await assert.rejects(decide(result.reference,"link",company),{code:"P0004"});
  assert.equal((await db.query("select id from ita_registrations where company_id=$1 and order_id=$2 and contact_id is not null",[company,result.reference])).rows.length,3);
  const typo = await checkout({...order,company_name:"Tripple G"});
  await decide(typo.reference,"alias",company);
  assert.equal((await db.query("select id from ita_company_aliases where key='tripple g'")).rows.length,1);
  await assert.rejects(db.query("insert into ita_companies(name,updated_by) values('Tripple G INC.','test')"),{code:"23505"});
  const guest = await checkout({...order,company_name:"Fresh Prospect"});
  await decide(guest.reference,"create",null);
  assert.deepEqual((await db.query("select listed,customer_id,member_status from ita_companies where name='Fresh Prospect'")).rows,
    [{listed:false,customer_id:null,member_status:"prospect"}]);
  await db.query("select public.ita_cancel_order($1,'staff')",[result.reference]);
  assert.equal((await db.query("select id from ita_registrations where order_id=$1 and status='cancelled'",[result.reference])).rows.length,3);
  await assert.rejects(checkout(order,request),{code:"P0004"});
  await db.exec("update ita_events set external_registration_url='https://example.org' where slug='practice'");
  await assert.rejects(checkout(order),{code:"P0002"});
});
