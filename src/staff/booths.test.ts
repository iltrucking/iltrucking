import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { boothLabel } from "./booths.ts";
import { PGlite } from "@electric-sql/pglite";

test("Inventory labels stay consistent across pages, rows and exports", () => {
  assert.deepEqual([1, 10, 11, 40, 41, 260, 261, 270].map(boothLabel), [
    "A01",
    "A10",
    "B01",
    "D10",
    "E01",
    "Z10",
    "AA01",
    "AA10",
  ]);
});

test("Exhibitor holds protect checkout inventory and assignments belong to confirmed bookings", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const read = (path: string) => readFile(new URL("../../" + path + ".sql", import.meta.url), "utf8");
  for (const file of [
    "001-events",
    "002-staff-workspace",
    "003-banner-media",
    "004-event-registration-url",
    "005-company-orders",
    "008-offer-details",
  ]) {
    await db.exec(await read("db/" + file));
  }
  await db.exec(await read("scripts/fixtures/demo"));
  async function migrate() {
    for (const sql of (await read("db/006-booth-spaces")).split(/^-- statement\s*$/m)) await db.query(sql);
  }
  await migrate();
  const [{ event_id, offer_id, id: booking }] = (
    await db.query<{ event_id: string; offer_id: string; id: string }>(
      "select r.event_id,r.offer_id,r.id from ita_registrations r join ita_event_offers o on o.id=r.offer_id where o.kind='exhibitor' and r.units=2",
    )
  ).rows;
  const manage = (
    position: number,
    action: string,
    expected: string | null = null,
    assignment: string | null = null,
    event = event_id,
  ) =>
    db.query("select ita_manage_booth($1,$2,$3,$4,$5,$6,'staff')", [
      event,
      offer_id,
      position,
      expected,
      action,
      assignment,
    ]);
  const space = async (position: number) =>
    (
      await db.query<{ id: string; registration_id: string | null }>(
        "select id,registration_id from ita_booth_spaces where offer_id=$1 and position=$2",
        [offer_id, position],
      )
    ).rows[0];
  const limit = (units: number) =>
    db.query("update ita_event_offers set unit_limit=$2 where id=$1", [offer_id, units]);
  await limit(4);
  await assert.rejects(manage(5, "hold"), { code: "P0002" });
  await assert.rejects(manage(1, "assign", null, booking, randomUUID()), { code: "P0002" });
  await manage(1, "hold");
  const hold = await space(1);
  await migrate();
  assert.deepEqual(await space(1), hold);
  await assert.rejects(manage(2, "hold"), { code: "P0001" });
  await assert.rejects(manage(1, "release", randomUUID()), { code: "P0004" });
  await assert.rejects(limit(3), { code: "P0006" });
  const guest = {
    company_name: "Test carrier",
    city: "Joliet",
    region: "IL",
    phone: "",
    purchaser_name: "Test Buyer",
    purchaser_email: "buyer@example.org",
    billing_email: "buyer@example.org",
    attendees: [],
    lines: [{ id: offer_id, units: 1, revision: 1 }],
  };
  const key = randomUUID();
  const checkout = () =>
    db.query("select * from ita_checkout('practice',$1,$2,true)", [key, JSON.stringify(guest)]);
  await assert.rejects(checkout(), { code: "P0001" });
  await manage(1, "assign", hold.id, booking);
  assert.equal((await space(1)).registration_id, booking);
  await assert.rejects(manage(1, "release", hold.id), { code: "P0004" });
  await manage(4, "assign", null, booking);
  await assert.rejects(manage(2, "assign", null, booking), { code: "P0004" });
  await assert.rejects(limit(3), { code: "P0006" });
  await assert.rejects(db.query("update ita_registrations set units=1 where id=$1", [booking]), { code: "P0006" });
  await manage(4, "release", (await space(4)).id);
  assert.equal(await space(4), undefined);
  await manage(2, "hold");
  await manage(2, "release", (await space(2)).id);
  await checkout();
  await assert.rejects(manage(2, "hold"), { code: "P0001" });
  await db.query("update ita_registrations set status='cancelled' where id=$1", [booking]);
  assert.equal(await space(1), undefined);
  await assert.rejects(manage(1, "assign", null, booking), { code: "P0004" });
  await manage(1, "hold");
});
