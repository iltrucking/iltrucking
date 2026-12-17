import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  roleFor,
  permits,
  canSaveOffer,
  sessionParams,
  openSessionSql,
  checkSessionSql,
  touchSessionSql,
  closeSessionSql,
} from "./access.ts";

test("Higher roles always require the separate approved staff list", () => {
  const env = {
    ITA_STAFF_EMAILS: "staff@example.org, Manager@example.org,Finance@example.org",
    ITA_MANAGER_EMAILS: "manager@example.org,finance@example.org,outsider@example.org",
    ITA_FINANCIAL_ADMIN_EMAILS: "FINANCE@example.org,outsider@example.org",
  };
  assert.equal(roleFor("outsider@example.org", env), null);
  assert.equal(roleFor("Finance@example.org", {}), null);
  assert.equal(roleFor("Manager@example.org", { ITA_STAFF_EMAILS: env.ITA_STAFF_EMAILS }), "staff");
  assert.equal(roleFor("staff@example.org", env), "staff");
  assert.equal(roleFor("MANAGER@example.org", env), "manager");
  assert.equal(roleFor("finance@example.org", env), "finance");
  for (const capability of ["accounting", "audit", "checkoutLink", "financialExport"] as const) {
    assert.equal(permits("finance", capability), true);
    assert.equal(permits("manager", capability), false);
    assert.equal(permits("staff", capability), false);
  }
  const form = new FormData();
  form.set("role", "finance");
  assert.equal(canSaveOffer("staff", form), false);
  assert.equal(canSaveOffer("manager", form), true);
  for (const mapping of ["", "101"]) {
    form.set("item_id", mapping);
    assert.equal(canSaveOffer("manager", form), false);
    assert.equal(canSaveOffer("finance", form), true);
  }
});

test("Financial history and staff session boundaries in PostgreSQL", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  for (const file of (await readdir("db")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(await readFile("db/" + file, "utf8"));
  }
  await db.exec(await readFile("scripts/fixtures/demo.sql", "utf8"));
  const migration = await readFile("db/010-financial-controls.sql", "utf8");
  for (const statement of migration.split(/^-- statement\s*$/m)) await db.query(statement);
  const session = sessionParams("proof123", "Staff@Example.org", "long-test-cookie-secret".repeat(2));
  const actor = [session[0], "verified-id"];
  const query = async (sql: string, args: unknown[] = []) =>
    (await db.query<Record<string, unknown>>(sql, args)).rows;
  await t.test("Only a verified sign-in can bind a session, passive reads do not refresh it", async () => {
    assert.deepEqual(await query(checkSessionSql, actor), []);
    await query(openSessionSql, session);
    assert.equal((await query(checkSessionSql, actor)).length, 1);
    assert.deepEqual(await query(checkSessionSql, [actor[0], "different-id"]), []);
    assert.deepEqual(await query(touchSessionSql, [actor[0], "different-id"]), []);
    await db.exec("update ita_staff_sessions set last_active_at=now()-interval '28 minutes'");
    assert.equal((await query(checkSessionSql, actor)).length, 1);
    assert.equal(
      (await query("select 1 from ita_staff_sessions where last_active_at<now()-interval '27 minutes'")).length,
      1,
    );
    assert.equal((await query(touchSessionSql, actor)).length, 1);
    const saved = JSON.stringify(await query("select * from ita_staff_sessions"));
    assert.doesNotMatch(saved, /proof123|example.org/i);
  });
  await t.test(
    "Prices, customer IDs, checkout links, cancellations and exports are attributable and redacted",
    async () => {
      await db.exec(`
      update ita_event_offers set price_cents=15500,updated_by='verified-id' where item_id='101';
      update ita_companies set customer_id=null,updated_by='verified-id' where customer_id='701';
      update ita_events set external_registration_url='https://checkout.example.org/pay?token=private',updated_by='verified-id' where slug='practice';
      select public.ita_cancel_order((select id from ita_orders limit 1),'verified-id');
      insert into ita_financial_audit(actor,action,label,after_values) values ('verified-id','export','Orders CSV','{"rows":3}');
    `);
      const log = await query(
        "select action,mailbox_hash,before_values,after_values from ita_financial_audit where actor='verified-id' order by id",
      );
      assert.deepEqual(
        new Set(log.map((r) => r.action)),
        new Set(["pricing", "customer", "checkout", "order", "registration", "export"]),
      );
      assert.ok(log.every((r) => r.mailbox_hash === session[1]));
      assert.equal((log[0].before_values as { price_cents: number }).price_cents, 15000);
      assert.equal((log[0].after_values as { price_cents: number }).price_cents, 15500);
      assert.deepEqual(log[2].after_values, { destination: "https://checkout.example.org" });
      assert.doesNotMatch(JSON.stringify(log), /private|@|proof123/);
      for (const sql of [
        "delete from ita_financial_audit",
        "update ita_financial_audit set label='test'",
        "truncate ita_financial_audit",
      ])
        await assert.rejects(db.exec(sql), /append-only/);
      await db.exec(
        "begin; update ita_event_offers set price_cents=15600,updated_by='rollback' where item_id='101';rollback;",
      );
      assert.deepEqual(await query("select * from ita_financial_audit where actor='rollback'"), []);
    },
  );
  await t.test("Expired sessions cannot be revived. Sign-out revokes access immediately", async () => {
    await db.exec("update ita_staff_sessions set last_active_at=now()-interval '30 minutes'");
    assert.deepEqual(await query(touchSessionSql, actor), []);
    assert.deepEqual(await query(checkSessionSql, actor), []);
    const fresh = sessionParams("fresh-proof", "Staff@example.org", "long-test-cookie-secret".repeat(2));
    const login = [fresh[0], actor[1]];
    await query(openSessionSql, fresh);
    assert.equal((await query(checkSessionSql, login)).length, 1);
    assert.deepEqual(await query(checkSessionSql, actor), []);
    await query(closeSessionSql, [fresh[0]]);
    assert.deepEqual(await query(checkSessionSql, login), []);
  });
});
