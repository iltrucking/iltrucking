import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { offerFields } from "./fields.ts";

function packageForm(extra: Record<string, string> = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "  Presenting Sponsor ",
    description: "  Logo on stage.\nTwo tickets included. ",
    kind: "sponsorship",
    seats_per_unit: "2",
    unit_limit: "3",
    price: "5000.50",
    item_id: "102",
    active: "on",
    ...extra,
  }))
    form.set(key, value);
  return form;
}

test("An active sponsorship has a title, benefits, exact price and explicit quantity", () => {
  assert.deepEqual(offerFields(packageForm()), {
    name: "Presenting Sponsor",
    kind: "sponsorship",
    description: "Logo on stage.\nTwo tickets included.",
    seats_per_unit: 2,
    unit_limit: 3,
    price_cents: 500050,
    active: true,
    item_id: "102",
  });
  for (const [key, values] of Object.entries({
    name: [" ", "x".repeat(151)],
    description: ["  ", "x".repeat(2001)],
    price: ["", "-1", "2.005"],
    unit_limit: ["", "0", "1.5", "-1", "100001"],
  }))
    for (const value of values) assert.throws(() => offerFields(packageForm({ [key]: value })));
  assert.equal(offerFields(packageForm({ price: "0" })).price_cents, 0);
  assert.equal(offerFields(packageForm({ unlimited: "on", unit_limit: "" })).unit_limit, null);
  assert.equal(offerFields(packageForm({ active: "", price: "", description: "", unit_limit: "" })).active, false);
  assert.equal(
    offerFields(packageForm({ kind: "attendee", price: "", description: "", unit_limit: "" })).unit_limit,
    null,
  );
});

test("Upgrading and editing a sponsorship preserves bookings, prices and remaining inventory", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const migrate = async (file: string) => {
    const sql = await readFile(new URL("../../db/" + file + ".sql", import.meta.url), "utf8");
    for (const statement of sql.split(/^-- statement\s*$/m)) await db.query(statement);
  };
  for (const entry of [
    "001-events",
    "002-staff-workspace",
    "003-banner-media",
    "004-event-registration-url",
    "005-company-orders",
    "006-booth-spaces",
    "007-staff-email",
  ])
    await migrate(entry);
  const id = randomUUID();
  await db.exec(
    "insert into ita_events(slug,title,status,start_date,end_date) values('sponsor','Open event','published',current_date,current_date)",
  );
  await db.query(
    "insert into ita_event_offers(id,event_id,name,kind,price_cents,seats_per_unit,unit_limit,updated_by) select $1,id,'Presenting Sponsor','sponsorship',0,0,3,'test' from ita_events",
    [id],
  );
  const book = async (units: number, revision: number) => {
    const data = {
      company_name: "Test Fleet",
      city: "Quincy",
      region: "IL",
      phone: "",
      purchaser_name: "Guest",
      purchaser_email: "buyer@example.org",
      billing_email: "buyer@example.org",
      lines: [{ id, units, revision }],
      attendees: [],
    };
    const order = await db.query<{ reference: string }>("select * from ita_checkout('sponsor',$1,$2,false)", [
      randomUUID(),
      JSON.stringify(data),
    ]);
    return order.rows[0].reference;
  };
  const original = await book(2, 1);
  await migrate("008-offer-details");
  const inventory = async () =>
    (
      await db.query(
        "select o.description, o.unit_limit-coalesce(sum(r.units),0)::int as available from ita_event_offers o left join ita_registrations r on r.offer_id=o.id and r.status='confirmed' group by o.id",
      )
    ).rows;
  assert.deepEqual(await inventory(), [{ description: "", available: 1 }]);
  await db.exec("update ita_event_offers set description='Stage recognition',revision=revision+1");
  await migrate("008-offer-details");
  assert.deepEqual(await inventory(), [{ description: "Stage recognition", available: 1 }]);
  await assert.rejects(db.exec("update ita_event_offers set description=repeat('a',2001)"), { code: "23514" });
  await assert.rejects(db.exec("update ita_event_offers set unit_limit=1"), { code: "P0007" });
  await assert.rejects(db.exec("update ita_event_offers set kind='attendee'"), { code: "P0008" });
  await assert.rejects(book(1, 1), { code: "P0002" });
  await assert.rejects(book(2, 2), { code: "P0001" });
  await book(1, 2);
  assert.deepEqual(await inventory(), [{ description: "Stage recognition", available: 0 }]);
  await db.exec("update ita_event_offers set name='New title',price_cents=125000,revision=revision+1");
  assert.deepEqual(
    (await db.query("select booked_name,unit_price_cents from ita_registrations where order_id=$1", [original]))
      .rows,
    [{ booked_name: "Presenting Sponsor", unit_price_cents: 0 }],
  );
  await db.query("select ita_cancel_order($1,'test')", [original]);
  assert.deepEqual(await inventory(), [{ description: "Stage recognition", available: 2 }]);
  await assert.rejects(book(1, 3), { code: "P0005" });
});
