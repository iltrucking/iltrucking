import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { PGlite } from "@electric-sql/pglite";
import {
  allowsStaffSession,
  approvedEmail,
  emailSessionProof,
  staffProofName,
  claimEmailSql,
  completeMagicLink,
  emailAccess,
  mailboxKey,
  staffAddress,
  staffOrigin,
  supportsMagicLinks,
} from "./email-access.ts";

const openSession = async () => {};
const secret = "staff-email-test-secret".repeat(2);
const origin = () => "https://iltrucking.vercel.app";
const email = "staff@example.org";
const approved = (candidate: string) => approvedEmail(candidate, " STAFF@EXAMPLE.ORG , other@example.org, ");
const form = (fields: Record<string, string> = {}) => {
  const body = new FormData();
  for (const [name, value] of Object.entries({ email, intent: "send", method: "link", ...fields })) {
    body.set(name, value);
  }
  return body;
};

test("Staff access requires an exact approved email and a configured callback origin", () => {
  assert.equal(staffAddress("  Staff@Example.org "), email);
  for (const value of ["", "example.org", "other@", "a@b.c,staff@example.org", "staff@ex ample.org"]) {
    assert.equal(staffAddress(value), "");
  }
  assert.ok(approved(email));
  assert.ok(!approved("staff+sales@example.org"));
  assert.ok(!approved(""));
  assert.ok(!approvedEmail(email, undefined));
  assert.equal(staffOrigin({ VERCEL_ENV: "production", VERCEL_URL: "build.example.org" }), origin());
  assert.equal(staffOrigin({ VERCEL_URL: "preview.example.org" }), "https://preview.example.org");
  assert.equal(staffOrigin({ ITA_STAFF_ORIGIN: "https://staff.example.org/" }), "https://staff.example.org");
  assert.equal(staffOrigin({ ITA_STAFF_ORIGIN: "http://localhost:3001" }), "http://localhost:3001");
  for (const value of [
    "http://example.org",
    "https://name@example.org",
    "https://example.org/a",
    "https://example.org/?query",
  ]) {
    assert.throws(() => staffOrigin({ ITA_STAFF_ORIGIN: value }));
  }
  assert.throws(() => staffOrigin({ VERCEL: "1", ITA_STAFF_ORIGIN: "http://localhost:3001" }));
});

test("The login form only advertises links when the branch provides the sign-in endpoint", () => {
  assert.ok(supportsMagicLinks({ paths: { "/auth/sign-in/magic-link": { post: {} } } }));
  assert.ok(!supportsMagicLinks({ paths: { "/magic-link/verify": { get: {} } } }));
  assert.ok(!supportsMagicLinks({ paths: { "/sign-in/magic-link": { get: {} } } }));
  assert.ok(!supportsMagicLinks(null));
});

function fixture() {
  const calls: unknown[] = [];
  const record = async (input: unknown) => {
    calls.push(input);
    return { error: null };
  };
  const provider = () => ({
    signIn: { magicLink: record, emailOtp: record },
    emailOtp: { sendVerificationOtp: record },
  });
  return { calls, options: { origin, approved, provider, claimSend: async () => true } };
}

test("Link requests pin all return paths and disclose no staff list or throttling status", async () => {
  const { options, calls } = fixture();
  const callbackURL = origin() + "/staff/magic-link";
  const state = await emailAccess(
    form({ email: " Staff@example.org ", callbackURL: "https://other.example.org" }),
    options,
  );
  assert.deepEqual(state, { step: "sent", email, method: "link" });
  assert.deepEqual(calls, [
    { email, callbackURL, newUserCallbackURL: callbackURL, errorCallbackURL: callbackURL },
  ]);
  assert.deepEqual(await emailAccess(form(), { ...options, claimSend: async () => false }), state);
  let claims = 0;
  assert.deepEqual(
    await emailAccess(form(), {
      ...options,
      approved: () => false,
      claimSend: async () => {
        claims++;
        return true;
      },
    }),
    state,
  );
  assert.equal(claims, 0);
  assert.equal(calls.length, 1);
  const failed = await emailAccess(form(), {
    ...options,
    provider: () => {
      throw new Error("provider details");
    },
  });
  assert.deepEqual(failed, { step: "request", method: "link", email, error: "send" });
});

test("Only approved mailboxes can request or use sign-in codes", async () => {
  const { options, calls } = fixture();
  const method = "code";
  const verify = { intent: "verify", method, otp: "025391" };
  const denied = { ...options, approved: () => false };
  const invalid = { step: "sent", email, method, error: "verify" };
  assert.deepEqual(await emailAccess(form({ method }), denied), { step: "sent", email, method });
  assert.deepEqual(await emailAccess(form(verify), denied), invalid);
  assert.deepEqual(await emailAccess(form({ ...verify, otp: "1234" }), options), invalid);
  assert.deepEqual(await emailAccess(form({ ...verify, method: "link" }), options), invalid);
  assert.deepEqual(calls, []);
  await emailAccess(form({ method }), options);
  assert.equal(await emailAccess(form(verify), options), "authenticated");
  assert.deepEqual(calls, [
    { email, type: "sign-in" },
    { email, otp: verify.otp },
  ]);
  assert.deepEqual(
    await emailAccess(form(verify), {
      ...options,
      provider: () => ({
        ...options.provider(),
        signIn: { ...options.provider().signIn, emailOtp: async () => ({ error: "expired" }) },
      }),
    }),
    invalid,
  );
});

test("The shared database limits repeat sends across servers without storing addresses", async (t) => {
  const db = new PGlite();
  t.after(() => db.close());
  const migration = await readFile(new URL("../../db/007-staff-email.sql", import.meta.url), "utf8");
  const migrate = async () => {
    for (const statement of migration.split(/^-- statement\s*$/m)) await db.query(statement);
  };
  await migrate();
  const key = mailboxKey(email, "test");
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.notEqual(key, mailboxKey(email, "different"));
  const claim = async (address: string) =>
    (await db.query(claimEmailSql, [mailboxKey(address, "test")])).rows.length;
  assert.deepEqual((await Promise.all([claim(email), claim(email)])).sort(), [0, 1]);
  await migrate();
  assert.equal(await claim(email), 0);
  assert.equal(await claim("other@example.org"), 1);
  await db.query("update ita_staff_email_cooldowns set sent_at=now()-interval '61 seconds' where mailbox=$1", [
    key,
  ]);
  assert.equal(await claim(email), 1);
});

const verifier = "neon_auth_session_verifier";
const callback = origin() + "/staff/magic-link";
const token = "__Secure-neon-auth.session_token=test; Secure; HttpOnly; Path=/; SameSite=Lax";
const session = { id: "s", userId: "u" };
const user = { id: "u", email, emailVerified: true };
const validSession = () => Response.json({ session, user }, { headers: { "set-cookie": token } });
function assertDenied(response: Response) {
  assert.equal(response.status, 303);
  assert.equal(response.headers.get("location"), "/staff?notice=link-expired");
  assert.deepEqual(response.headers.getSetCookie(), []);
  assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
}

test("Neon link completion requires a fresh verified staff session and discards arbitrary redirects", async () => {
  const challenge = "__Secure-neon-auth.session_challenge=challenge";
  const request = new Request(callback + "?" + verifier + "=once&next=https://other.example.org", {
    headers: { cookie: challenge + "; __Secure-neon-auth.session_token=old; unrelated=other" },
  });
  const requests: Request[] = [];
  const exchange = async (input: Request) => {
    requests.push(input);
    if (requests.length > 1) return Response.json(null);
    const response = validSession();
    response.headers.append("set-cookie", "unrelated=other; Path=/");
    return response;
  };
  const result = await completeMagicLink(request, { origin, secret, openSession, approved, exchange });
  assert.equal(requests[0].headers.get("cookie"), challenge);
  assert.equal(requests[0].headers.get("origin"), origin());
  assert.equal(requests[0].url, callback + "?" + verifier + "=once&disableCookieCache=true");
  assert.equal(result.status, 303);
  assert.equal(result.headers.get("location"), "/staff/dashboard");
  assert.match(result.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(result.headers.get("referrer-policy"), "no-referrer");
  assert.deepEqual(
    result.headers.getSetCookie().filter((c) => !c.includes("Max-Age=0")),
    [
      token,
      staffProofName + "=" + emailSessionProof(email, "test", secret) + "; Path=/; HttpOnly; Secure; SameSite=Lax",
    ],
  );
  assertDenied(await completeMagicLink(request, { origin, secret, openSession, approved, exchange }));
});

test("The staff proof requires the same approved verified address and the same email session", () => {
  const proof = emailSessionProof(email, "current-token", secret);
  assert.ok(allowsStaffSession(user, "current-token", proof, secret, approved));
  assert.ok(!allowsStaffSession(user, "current-token", undefined, secret, approved));
  assert.ok(!allowsStaffSession(user, "current-token", "0".repeat(64), secret, approved));
  assert.ok(!allowsStaffSession(user, "older-token", proof, secret, approved));
  assert.ok(!allowsStaffSession(user, undefined, proof, secret, approved));
  assert.ok(!allowsStaffSession(user, "current-token", proof, secret, () => false));
  assert.ok(
    !allowsStaffSession({ ...user, email: "other@example.org" }, "current-token", proof, secret, approved),
  );
  assert.ok(!allowsStaffSession({ ...user, emailVerified: false }, "current-token", proof, secret, approved));
  assert.ok(!proof.includes(email));
  assert.ok(!proof.includes("current-token"));
});

test("Missing, expired, mismatched and unauthorized sign-ins never install a session", async () => {
  const query = "?" + verifier + "=once";
  let exchanges = 0;
  const exchange = async () => {
    exchanges++;
    return validSession();
  };
  for (const suffix of ["", query + "&error=expired", query + "&" + verifier + "=other"]) {
    assertDenied(
      await completeMagicLink(new Request(callback + suffix), { origin, secret, openSession, approved, exchange }),
    );
  }
  assertDenied(
    await completeMagicLink(new Request(callback + query, { method: "HEAD" }), {
      origin,
      secret,
      openSession,
      approved,
      exchange,
    }),
  );
  assert.equal(exchanges, 0);
  const request = new Request(callback + query);
  assertDenied(await completeMagicLink(request, { origin, secret, openSession, approved: () => false, exchange }));
  for (const response of [
    Response.json(null),
    Response.json({ session, user }),
    Response.json({ session, user }, { headers: { "set-cookie": token.replace("=test;", "=;") } }),
    Response.json(
      { session, user },
      {
        headers: [
          ["set-cookie", token],
          ["set-cookie", token],
        ],
      },
    ),
    new Response(null, { status: 401 }),
    ...[
      { ...user, email: "outsider@example.org" },
      { ...user, emailVerified: false },
      { ...user, id: "another" },
    ].map((user) => Response.json({ session, user }, { headers: { "set-cookie": token } })),
  ]) {
    assertDenied(
      await completeMagicLink(request, { origin, secret, openSession, approved, exchange: async () => response }),
    );
  }
});
