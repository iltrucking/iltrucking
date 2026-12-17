import test from "node:test";
import { readSheet } from "read-excel-file/node";
import { maxExcelBytes, maxCsvBytes, uploadProblem, worksheetCsv, worksheetFile } from "./sheet-rows.ts";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { canDropMember, companyFilters, companyListUrl, dropMemberUpdate } from "./membership.ts";
import {
  eligibleOpportunity,
  dueOpportunity,
  filterOpportunities,
  logActivitySql,
  opportunityQuery,
  type Opportunity,
} from "./opportunities.ts";
import {
  applyImportQuery,
  existingCompaniesQuery,
  existingContactsQuery,
  combinedHeader,
  readCompanyUpload,
  planImport,
  selectedChanges,
  type ExistingCompany,
  csvHeader,
} from "./company-import.ts";

const fixture = (name: string) => readFile(new URL("../../" + name, import.meta.url), "utf8");

test("Company actions keep list filters, require confirmation, and cannot redirect outside staff", () => {
  const filters = companyFilters({ q: " A & B ", page: "2", status: "active" });
  assert.equal(
    companyListUrl(filters, { notice: "dropped" }),
    "/staff/crm?q=A+%26+B&status=active&page=2&notice=dropped",
  );
  assert.deepEqual(companyFilters({ page: "-2", status: "invalid" }), { page: 1, status: "", q: "" });
  assert.equal(canDropMember("lapsed"), true);
  assert.equal(canDropMember("inactive"), false);
  assert.equal(canDropMember("non-member"), false);
  assert.throws(() => dropMemberUpdate(new FormData(), "actor"));
});

test("CSV reads Excel UTF-8, dates, leading zeros and quoted company names, rejecting ambiguous headers and bad rows", () => {
  const example = planImport(
    "\uFEFF" +
      csvHeader +
      '\r\n"Sample, Inc.",Member,0007,Carrier,987,2/29/2028,a@example.org,555,https://sample.example,1 Main,Quincy,IL,01001\r\n',
    [],
  );
  assert.deepEqual(example.batch[0].change, {
    name: "Sample, Inc.",
    member_status: "active",
    member_number: "0007",
    member_type: "Carrier",
    usdot: "987",
    renewal_date: "2028-02-29",
    email: "a@example.org",
    phone: "555",
    website: "https://sample.example/",
    street: "1 Main",
    city: "Quincy",
    region: "IL",
    postal_code: "01001",
  });
  assert.throws(() => planImport("Company,City\nLake,Normal", []), /Membership status/);
  assert.throws(() => planImport("Company,Name,Status\nLake,Normal,active", []), /Two columns/);
  assert.throws(() => planImport("Name,Status\n" + "Sample,Member\n".repeat(5001), []), /5,000/);
  const bad = planImport(
    `company,status,renewal_date,Email,usdot
,Active,,,
Blank status,,,,
Bad status,Unknown,,,
Bad date,Member,2/29/2027,,
Bad email,Active,,bad,
Bad dot,Prospect,,,0012
Short row,Active`,
    [],
  );
  assert.equal(planImport("Company,Status\r\n\r\nSample,Member", []).batch[0].review.line, 3);
  assert.equal(bad.batch.length, 7);
  assert.ok(bad.batch.every((row) => row.review.action === "Check" && !row.change));
  assert.throws(() => selectedChanges(bad, bad.digest, [2]));
});

test("CSV marks both sides of duplicate names, shortened names and shared identifiers for review", () => {
  const plan = planImport(
    `Name,Status,Member #,USDOT,Ignored
Acme Inc.,Member,,,
Acme LLC,Member,,,
Triple G,Member,,,
Triple G Enterprises,Member,,,
First Transport,Member,001,,
Second Transport,Member,001,,
Third Carrier,Member,,123,
Fourth Carrier,Member,,123,`,
    [],
  );
  assert.deepEqual(plan.ignored, ["Ignored"]);
  assert.ok(plan.batch.every((row) => row.review.action === "Check" && !row.change));
});

test("Excel accepts 5 MB while plain CSV uploads keep their 900 KB limit", async () => {
  assert.equal(uploadProblem({ name: "company.XLSX", size: 5 * 1024 * 1024 }), undefined);
  assert.match(uploadProblem({ name: "company.xlsx", size: 5 * 1024 * 1024 + 1 })!, /5 MB/);
  assert.equal(uploadProblem({ name: "company.csv", size: 900_000 }), undefined);
  assert.match(uploadProblem({ name: "company.csv", size: 900_001 })!, /900 KB/);
  assert.match(uploadProblem({ name: "company.xls", size: 1 })!, /xlsx/);
  assert.ok(uploadProblem({ name: "company.xlsx", size: 0 }));
  const small = await worksheetFile("Company,Status\nNorth,Prospect");
  assert.equal(small.name, "companies.csv");
  assert.equal(await readCompanyUpload(small), "Company,Status\nNorth,Prospect");
  await assert.rejects(readCompanyUpload(new File(["x".repeat(maxCsvBytes + 1)], "raw.csv")), /900 KB/);
});

test("Large Excel sheets round-trip intact with bounded decompression on the server", async () => {
  const prefix = "Company,Status,Notes\nGarcía,Prospect,";
  const text = prefix + "x".repeat(maxExcelBytes - Buffer.byteLength(prefix));
  const packed = await worksheetFile(text);
  assert.equal(packed.name, "worksheet.csv.gz");
  assert.equal((await readCompanyUpload(packed)) === text, true);
  await assert.rejects(worksheetFile(text + "x"), /5 MB/);
  await assert.rejects(readCompanyUpload(new File([gzipSync(text + "x")], packed.name)), /5 MB/);
  await assert.rejects(readCompanyUpload(new File(["invalid"], packed.name)), /worksheet/);
});

test("Excel template matches the importer and contact columns remain optional", async () => {
  const rows = await readSheet("public/ITA-company-contacts.xlsx");
  assert.equal(rows.length, 1);
  assert.equal(worksheetCsv(rows), combinedHeader);
  const csv = worksheetCsv([
    rows[0],
    [
      "Hills, LLC",
      "Member",
      "Pat",
      "Cruz",
      "p@example.org",
      null,
      "Chair",
      "Yes",
      "00012",
      null,
      null,
      new Date("2030-07-14T00:00:00Z"),
      null,
      null,
      null,
      null,
      null,
      null,
      "01001",
    ],
  ]);
  assert.equal(planImport(csv, []).batch[0].change?.contacts, undefined);
  assert.equal(planImport(csv, []).hasContactData, true);
  const plan = planImport(csv, [], true);
  assert.equal(plan.batch[0].change?.renewal_date, "2030-07-14");
  assert.equal(plan.batch[0].change?.postal_code, "01001");
  assert.equal(plan.batch[0].change?.contacts?.[0].email, "p@example.org");
  assert.equal(plan.batch[0].change?.email, "");
  assert.throws(() => selectedChanges(plan, planImport(csv, []).digest, [2]), /changed/);
});

test("Contact rows are held together for identity, name, primary and company conflicts", () => {
  const header = "Company,Status,First name,Last name,Contact email,Primary contact,USDOT\n";
  const first = "Riverway,Member,Ada,Brill,ada@example.org,Yes,1234\n";
  for (const invalid of [
    "Riverway,,Jo,Brill,ada@example.org,,",
    "Riverway,,Ada,Brill,other@example.org,,",
    "Riverway,,Jo,Brill,bad-email,,",
    "Riverway,,Jo,Brill,jo@example.org,Yes,",
    "Riverway,,Jo,Brill,jo@example.org,sometimes,",
    "Riverway,,Jo,,jo@example.org,,",
    "Riverway,Lapsed,Jo,Brill,jo@example.org,,",
    "Riverway,,Jo,Brill,jo@example.org,,222",
    "Riverway,,Jo,Brill,jo@example.org",
  ]) {
    const plan = planImport(header + first + invalid, [], true);
    assert.equal(plan.batch.length, 1);
    assert.equal(plan.batch[0].review.action, "Check", invalid);
    assert.match(plan.batch[0].review.detail, /Row 3/);
    assert.equal(plan.batch[0].change, undefined);
  }
  const duplicates = planImport(header + first + first, [], true);
  assert.equal(duplicates.batch[0].review.contactCount, 1);
  assert.equal(
    planImport(header + first + "Riverway Inc,Member,Jo,Brill,jo@example.org,,", [], true).batch.every(
      (r) => !r.change,
    ),
    true,
  );
});

test("Membership workflow in PostgreSQL", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  for (const name of [
    "001-events",
    "002-staff-workspace",
    "003-banner-media",
    "004-event-registration-url",
    "005-company-orders",
    "006-booth-spaces",
    "007-staff-email",
    "008-offer-details",
  ]) {
    await db.exec(await fixture("db/" + name + ".sql"));
  }
  await db.exec(await fixture("scripts/fixtures/demo.sql"));
  await db.exec("update ita_companies set follow_note='Earlier note' where name='Unlisted Trucking'");
  const migration = await fixture("db/009-membership.sql");
  await db.exec(migration);
  await db.exec(migration);
  const companies = async () => (await db.query<ExistingCompany>(existingCompaniesQuery)).rows;
  const opportunities = async () => (await db.query<Opportunity>(opportunityQuery)).rows;

  await t.test(
    "The default list matches CRM prospects, including private and closed records. Guests and check-ins remain separate.",
    async () => {
      await db.exec(`
      update ita_companies set follow_up='Closed' where name='Triple G Logistics';
      insert into ita_contacts(company_id,first_name,last_name,email,is_primary,updated_by)
      select c.id,s.name,'Stone',s.email,s.preferred,'staff' from ita_companies c
      cross join (values ('Ava','a@example.com',true),('Abby','b@example.com',false)) s(name,email,preferred)
      where c.name in ('Unlisted Trucking','Prairie Fleet LLC');
      insert into ita_attendees(request_id,registration_id,name,checked_in_at,updated_by)
      select gen_random_uuid(),r.id,'Visitor',now(),'staff' from ita_registrations r
      join ita_companies c on c.id=r.company_id cross join generate_series(1,2) where c.customer_id='702';
    `);
      const all = await opportunities();
      const list = filterOpportunities(all, "", "");
      assert.deepEqual(
        list.map((c) => c.id),
        (
          await db.query<{ id: string }>(
            "select id from ita_companies where member_status='prospect' order by lower(name),id",
          )
        ).rows.map((c) => c.id),
      );
      const [lead] = filterOpportunities(all, "", "ava stone");
      assert.equal(lead.name, "Unlisted Trucking");
      assert.equal(lead.events, 0);
      assert.equal(lead.value_cents, "0");
      assert.equal(lead.email, "a@example.com");
      assert.equal(filterOpportunities(all, "Guests", "").length, 3);
      assert.equal(filterOpportunities(all, "Lapsed", "")[0].name, "Lake Freight Co.");
      const [repeat] = filterOpportunities(all, "Attended", "");
      assert.equal(repeat.name, "Prairie Fleet LLC");
      assert.equal(repeat.events, 2);
      assert.equal(repeat.attended, 2);
      assert.equal(repeat.value_cents, "100000");
      await db.exec(
        "update ita_registrations set status='cancelled' where company_id=(select id from ita_companies where customer_id='704')",
      );
      assert.equal(filterOpportunities(await opportunities(), "", "Riverbend")[0].events, 0);
      assert.equal(filterOpportunities(await opportunities(), "Guests", "Riverbend").length, 0);
    },
  );

  await t.test(
    "History survives note edits, migration replay and stale writes. Due reminders work without bookings.",
    async () => {
      const [c] = filterOpportunities(await opportunities(), "", "Unlisted");
      const args = ["Contacted", "2020-01-01", "Spoke with Ava", "staff", c.id, c.revision, "Call", false];
      assert.equal((await db.query(logActivitySql, args)).rows.length, 1);
      assert.equal((await db.query(logActivitySql, args)).rows.length, 0);
      assert.equal(filterOpportunities(await opportunities(), "Due", "")[0].id, c.id);
      assert.equal(
        (await db.query(`select * from ita_companies c where ${eligibleOpportunity} and ${dueOpportunity}`)).rows
          .length,
        1,
      );
      await db.query(logActivitySql, ["Closed", null, "", "staff", c.id, c.revision + 1, "Note", false]);
      await db.exec(migration);
      assert.equal(filterOpportunities(await opportunities(), "Due", "").length, 0);
      assert.deepEqual(
        (await db.query("select note from ita_company_activity where company_id=$1 order by revision", [c.id]))
          .rows,
        [{ note: "Earlier note" }, { note: "Spoke with Ava" }, { note: "" }],
      );
    },
  );

  await t.test("The file is rechecked before import. A stale revision holds back the entire batch.", async () => {
    const csv =
      "Name,Status,Member number,Company email,Renewal date\nTriple G,Member,,,1/31/2030\nWest End,Non-member,0001,,\nBlue Horizon,Prospect,,info@example.com,";
    const plan = planImport(csv, await companies());
    assert.deepEqual(
      plan.batch.map((r) => r.review.action),
      ["Update", "New", "New"],
    );
    const changes = selectedChanges(plan, plan.digest, [2, 3, 4]);
    await db.exec("update ita_companies set revision=revision+1 where customer_id='701'");
    const revised = planImport(csv, await companies());
    assert.throws(() => selectedChanges(revised, plan.digest, [2, 3, 4]), /changed/);
    assert.deepEqual((await db.query(applyImportQuery, [JSON.stringify(changes), "actor"])).rows, [
      { created: 0, updated: 0, contacts: 0 },
    ]);
    assert.ok(!(await companies()).some((c) => c.name === "West End"));
    const current = selectedChanges(revised, revised.digest, [2, 3, 4]);
    assert.deepEqual((await db.query(applyImportQuery, [JSON.stringify(current), "actor"])).rows, [
      { created: 2, updated: 1, contacts: 0 },
    ]);
    const saved = await companies();
    assert.deepEqual(
      planImport(csv, saved).batch.map((r) => r.review.action),
      ["Unchanged", "Unchanged", "Unchanged"],
    );
    assert.deepEqual(
      (await db.query("select name,renewal_date::text,email,listed from ita_companies where customer_id='701'"))
        .rows,
      [
        {
          name: "Triple G Enterprises Inc.",
          renewal_date: "2030-01-31",
          email: "office@tripleg.example",
          listed: true,
        },
      ],
    );
    assert.equal(saved.find((c) => c.name === "West End")!.member_number, "0001");
    const all = await opportunities();
    assert.equal(filterOpportunities(all, "", "Blue Horizon").length, 1);
    assert.equal(filterOpportunities(all, "", "West End").length, 0);
    const [nonMember] = filterOpportunities(all, "Non-members", "West End");
    await db.query(logActivitySql, [
      "Interested",
      null,
      "Met in person",
      "actor",
      nonMember.id,
      nonMember.revision,
      "Meeting",
      true,
    ]);
    assert.equal(filterOpportunities(await opportunities(), "", "West End").length, 1);
    const conflicts = planImport(
      "Company,Status,USDOT\nTriple G Enterprises,Member,999\nTripple G Enterprises,Member,\nAnother Name,Member,1234567",
      saved,
    );
    assert.ok(conflicts.batch.every((row) => row.review.action === "Check"));
    const aliases = planImport("Company,Status\nTriple G Enterprises,Member\nTriple G,Prospect", saved);
    assert.ok(aliases.batch.every((row) => row.review.action === "Check"));
  });

  await t.test(
    "A dozen contacts join one prospect, repeat imports are safe and an existing primary is preserved",
    async () => {
      const current = async () => (await db.query<ExistingCompany>(existingContactsQuery)).rows;
      const header =
        "Company,Status,Contact first name,Contact last name,Contact email,Contact phone,Job title,Primary contact\n";
      const csv =
        header +
        Array.from({ length: 12 }, (_, i) =>
          [
            "Windy Hauling",
            i === 0 ? "Prospect" : "",
            "Alex",
            "Driver" + i,
            i + "@example.org",
            "217-555-0101",
            "Driver",
            i === 0 ? "Yes" : "",
          ].join(","),
        ).join("\n") +
        "\nOak Grove,Non-member,,,,,,";
      const save = async (plan: ReturnType<typeof planImport>, lines: number[]) =>
        (
          await db.query(applyImportQuery, [
            JSON.stringify(selectedChanges(plan, plan.digest, lines)),
            "import-editor",
          ])
        ).rows;
      const plan = planImport(csv, await current(), true);
      assert.equal(plan.batch.length, 2);
      assert.equal(plan.batch[0].review.contactCount, 12);
      assert.deepEqual(await save(plan, [2, 14]), [{ created: 2, updated: 0, contacts: 12 }]);
      const saved = (await current()).find((c) => c.name === "Windy Hauling")!;
      assert.equal(saved.contacts?.length, 12);
      assert.equal(saved.contacts?.filter((p) => p.is_primary).length, 1);
      assert.equal(saved.contacts?.[0].job_title, "Driver");
      assert.equal(
        planImport(csv, await current(), true).batch.every((r) => r.review.action === "Unchanged"),
        true,
      );
      const extra = header + "Windy Hauling,Prospect,Kai,Lane,kai@example.org,,Owner,";
      assert.equal(planImport(extra + "Yes", await current(), true).batch[0].review.action, "Check");
      const update = planImport(extra, await current(), true);
      assert.equal(update.batch[0].review.action, "Update");
      assert.deepEqual(await save(update, [2]), [{ created: 0, updated: 1, contacts: 1 }]);
      assert.deepEqual(await save(update, [2]), [{ created: 0, updated: 0, contacts: 0 }]);
      assert.equal((await current()).find((c) => c.id === saved.id)!.contacts?.length, 13);
      assert.equal(planImport(extra, await current(), true).batch[0].review.action, "Unchanged");
      assert.equal((await current()).find((c) => c.name === "Oak Grove")!.contacts?.length, 0);
    },
  );

  await t.test(
    "Drop requires an eligible current revision and preserves company links and registrations",
    async () => {
      const list = await companies();
      const c = list.find((c) => c.member_status === "lapsed")!;
      const form = new FormData();
      form.set("id", c.id);
      form.set("revision", String(c.revision));
      assert.throws(() => dropMemberUpdate(form, "actor"), /confirmation/);
      form.set("confirm", "drop");
      const statement = dropMemberUpdate(form, "actor");
      assert.equal((await db.query(statement.sql, statement.params)).rows.length, 1);
      assert.equal((await db.query(statement.sql, statement.params)).rows.length, 0);
      assert.deepEqual(
        (
          await db.query(
            "select c.member_status,c.customer_id,r.status from ita_companies c join ita_registrations r on r.company_id=c.id where c.id=$1",
            [c.id],
          )
        ).rows,
        [{ member_status: "inactive", customer_id: "703", status: "confirmed" }],
      );
      const prospect = list.find((c) => c.member_status === "prospect")!;
      form.set("id", prospect.id);
      form.set("revision", String(prospect.revision));
      const denied = dropMemberUpdate(form, "actor");
      assert.equal((await db.query(denied.sql, denied.params)).rows.length, 0);
    },
  );
});
