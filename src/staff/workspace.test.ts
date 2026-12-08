import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { editableBlocks, readPageEdits, renderSnapshot } from "./snapshot.ts";
import { bannerFromSnapshot, readBanner } from "./banner.ts";
import { snapshotHtml } from "./snapshot.ts";
import { siteChrome } from "../legacy/chrome.ts";

test("migrations preserve events and enforce roster capacity, retry identity, and attendee seats", async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile(new URL("../../db/001-events.sql", import.meta.url), "utf8"));
    const event = randomUUID();
    const company = randomUUID();
    const anotherCompany = randomUUID();
    const contact = randomUUID();
    const offer = randomUUID();
    await db.query("insert into public.ita_events (id,slug,title,start_date,end_date) values ($1,'first','Sample event',current_date,current_date)", [event]);
    const migration = await readFile(new URL("../../db/002-staff-workspace.sql", import.meta.url), "utf8");
    await db.exec(migration);
    await db.exec(migration);
    const registrationMigration = await readFile(new URL("../../db/004-event-registration-url.sql", import.meta.url), "utf8");
    await db.exec(registrationMigration);
    await db.exec(registrationMigration);
    const previous = await db.query<{ status: string; external_registration_url: string | null }>(
      "select status,external_registration_url from public.ita_events where id=$1", [event],
    );
    assert.deepEqual(previous.rows[0], { status: "draft", external_registration_url: null });
    await db.query("update public.ita_events set seat_limit=2 where id=$1", [event]);
    await db.query("insert into public.ita_companies (id,name,updated_by) values ($1,'Fixture Carrier','staff'),($2,'Other Carrier','staff')", [company, anotherCompany]);
    await db.query("insert into public.ita_contacts (id,company_id,first_name,last_name,updated_by) values ($1,$2,'Alex','Example','staff')", [contact, company]);
    await db.query(
      "insert into public.ita_event_offers (id,event_id,name,kind,seats_per_unit,unit_limit,price_cents,updated_by) " +
      "values ($1,$2,'Table','table or team',2,1,12500,'staff')", [offer, event],
    );
    const booking = {
      offer_id: offer, company_id: company, contact_id: contact, purchaser_name: "Alex Example",
      purchaser_email: "", units: 1, status: "confirmed", notes: "",
    };
    const save = async (input: typeof booking, request = randomUUID(), id: string | null = null, revision: number | null = null) =>
      (await db.query<{ id: string }>("select public.ita_save_registration($1,$2,$3,$4,$5,$6) as id",
        [event, id, revision, request, JSON.stringify(input), "staff"])).rows[0].id;
    const request = randomUUID();
    const id = await save(booking, request);
    assert.equal(await save(booking, request), id);
    await assert.rejects(save(booking), { code: "P0001" });
    await assert.rejects(save({ ...booking, company_id: anotherCompany, status: "waitlisted" }), { code: "23503" });
    const waitlist = await save({ ...booking, status: "waitlisted" });

    const attendee = async (name: string, checked: boolean) =>
      db.query("select public.ita_save_attendee($1,$2,null,null,$3,$4,'',$5,'staff')", [event, id, randomUUID(), name, checked]);
    await attendee("First seat", true);
    await attendee("Second seat", false);
    await assert.rejects(attendee("Third seat", false), { code: "P0003" });
    assert.equal((await db.query("select id from public.ita_attendees where checked_in_at is not null")).rows.length, 1);

    await db.query("update public.ita_event_offers set price_cents=25000 where id=$1", [offer]);
    await save({ ...booking, status: "cancelled" }, randomUUID(), id, 1);
    await save(booking, randomUUID(), waitlist, 1);
    await assert.rejects(save(booking, randomUUID(), waitlist, 1), { code: "P0004" });
    const rows = await db.query<{ id: string; unit_price_cents: number; status: string }>(
      "select id,unit_price_cents,status from public.ita_registrations",
    );
    assert.equal(rows.rows.length, 2);
    assert.equal(rows.rows.find((row) => row.id === waitlist)?.unit_price_cents, 12500);
    assert.equal(rows.rows.find((row) => row.id === waitlist)?.status, "confirmed");
  } finally {
    await db.close();
  }
});

test("the shared announcement updates the existing slots and keeps member utilities and page content", async () => {
  const [home, membership] = await Promise.all([snapshotHtml("/"), snapshotHtml("/membership")]);
  const original = bannerFromSnapshot(home);
  assert.ok(original);
  assert.deepEqual(bannerFromSnapshot(membership), original);
  const form = new FormData();
  for (const [name, value] of Object.entries({
    ...original, message: "June 11 | Springfield, IL", buttonText: "See details", buttonHref: "/events",
  })) form.set(name, value);
  const banner = readBanner(form, (image) => image === original.imageSrc);
  for (const html of [home, membership]) {
    const result = renderSnapshot(html, {}, banner);
    assert.match(result, /June 11 \| Springfield, IL/);
    assert.match(result, /See details/);
    assert.match(result, /growthzoneapp\.com\/MIC\/Login/);
    assert.doesNotMatch(result, /data-ita-banner-field/);
  }
  assert.equal(renderSnapshot(home, {}), home);
  const preview = renderSnapshot(home, {}, banner, true);
  assert.ok(preview.includes('data-ita-banner-field="message"'));
  assert.ok(preview.includes('<span data-ita-edit="'));
  form.set("buttonHref", "javascript:alert(1)");
  assert.throws(() => readBanner(form, () => true));
});

test("event pages use the captured public navigation, footer, and published announcement", async () => {
  const home = await snapshotHtml("/");
  const original = bannerFromSnapshot(home);
  assert.ok(original);
  const chrome = siteChrome(home, { ...original, message: "June 11 | Springfield, IL", buttonHref: "/events" });
  assert.match(chrome.header.html, /June 11 \| Springfield, IL/);
  assert.match(chrome.header.html, /href="\/events" aria-current="location">Events/);
  assert.match(chrome.header.html, /aria-controls="ita-main-menu"/);
  assert.match(chrome.header.html, /growthzoneapp\.com\/MIC\/Login/);
  assert.match(chrome.footer.html, /2250 S\. Chicago St\./);
  assert.doesNotMatch(chrome.header.html + chrome.footer.html, /<script|Your Trusted Partner in Trucking/);
  assert.match(chrome.styles, /\.fl-node-3snc9vxpmhye/);
});

test("site edits preserve the original page, retain inline formatting, and reject unsafe link or image changes", () => {
  const source = '<!doctype html><html><body><header>Site brand</header><main><h1>Welcome <strong>Members</strong></h1>' +
    '<p>Visit <a href="/membership">Membership</a>.</p><img src="https://example.com/photo.jpg" alt="Hall">' +
    '<script>window.original=true</script></main></body></html>';
  assert.equal(renderSnapshot(source, {}), source);
  const blocks = editableBlocks(source);
  const welcome = blocks.find((block) => block.original === "Welcome")!;
  const link = blocks.find((block) => block.kind === "link")!;
  const image = blocks.find((block) => block.kind === "image")!;
  assert.ok(welcome && link && image);
  const form = new FormData();
  form.set("block." + welcome.id, '<script>alert("test")</script>');
  form.set("block." + link.id, "/events");
  const output = renderSnapshot(source, readPageEdits(source, form));
  assert.match(output, /&lt;script&gt;alert/);
  assert.match(output, /<strong>Members<\/strong>/);
  assert.match(output, /href="\/events"/);
  assert.match(output, /<header>Site brand<\/header>/);
  form.set("block." + link.id, "//untrusted.example/");
  assert.throws(() => readPageEdits(source, form));
  form.set("block." + link.id, "/events");
  form.set("block." + image.id, "https://untrusted.example/image.svg");
  assert.throws(() => readPageEdits(source, form));
  assert.equal(renderSnapshot(source, { not_a_block: "Ignore the stale field" }), source);
});
